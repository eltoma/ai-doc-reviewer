import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, DragEvent } from 'react'
import {
  contentHashOf,
  createId,
  draftKey,
  generateReviewMd,
  normalizeSource,
  parseDraft,
  serializeDraft,
} from './core'
import { isAnnotationComplete } from './core'
import type { Annotation, AnnotationType } from './core'
import { configuredKrokiEndpoint } from './md/diagrams'
import { renderMarkdown } from './md/render'
import { AnnotationBubble } from './ui/AnnotationBubble'
import { AnnotationRail } from './ui/AnnotationRail'
import { CopyDialog } from './ui/CopyDialog'
import { DocView } from './ui/DocView'
import { HistoryList } from './ui/HistoryList'
import { Navigator } from './ui/Navigator'
import { SourceView } from './ui/SourceView'
import { readLocalTextFile } from './ui/fileText'
import { findAnnotationCarrier } from './ui/marking'
import { scrollBehavior } from './ui/scroll'
import { PasteDialog } from './ui/PasteDialog'
import { Sidebar, type AnnotationPatch } from './ui/Sidebar'
import { Toolbar } from './ui/Toolbar'
import { FileTree } from './ui/FileTree'
import { MobileDrawer } from './ui/MobileDrawer'
import { Outline } from './ui/Outline'
import { StaticFileTree } from './ui/StaticFileTree'
import { useIsCompact, useIsMobile } from './ui/useIsMobile'
import {
  fetchServerFile,
  loadServerEntry,
  relativeToRoot,
} from './ui/bridge'
import {
  collectStaticFiles,
  resolveRelativeStatic,
} from './ui/staticDirectory'
import { copyTextToClipboard } from './ui/clipboard'
import {
  canReopenHistory,
  createHistoryEntry,
  loadHistory,
  removeHistoryEntry,
  saveHistory,
  upsertHistory,
  type HistoryEntry,
  type HistoryOrigin,
} from './ui/history'
import type { SelectionPending } from './ui/selection'
import {
  clampAnnotationWidth,
  effectiveAnnotationWidth,
  loadSettings,
  saveSettings,
  type AppSettings,
  type ViewMode,
} from './ui/settings'
import { parentPath, type Reveal } from './ui/treeReveal'
import { APP_VERSION } from './version'

interface LoadedDoc {
  source: string
  contentHash: string
  name: string
  annotations: Annotation[]
  sourcePath?: string
}

const KROKI_AVAILABLE = configuredKrokiEndpoint() !== null
const VIEW_TOP_OFFSET = 90

interface LineCarrier {
  element: HTMLElement
  start: number
  end: number
}

function lineCarriers(): LineCarrier[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.doc [data-line]'))
    .map((element) => {
      const start = Number(element.getAttribute('data-line'))
      const endValue = Number(element.getAttribute('data-line-end') ?? start)
      if (!Number.isInteger(start) || start < 1) return null
      const end = Number.isInteger(endValue) && endValue >= start ? endValue : start
      return { element, start, end }
    })
    .filter((carrier): carrier is LineCarrier => carrier !== null)
}

function elementDepth(element: Element): number {
  let value = 0
  let current: Element | null = element
  while (current?.parentElement) {
    value += 1
    current = current.parentElement
  }
  return value
}

function pickCarrier(candidates: readonly LineCarrier[]): LineCarrier | undefined {
  return [...candidates].sort((left, right) => {
    const span = (carrier: LineCarrier) => carrier.end - carrier.start
    return (
      span(left) - span(right) ||
      elementDepth(right.element) - elementDepth(left.element)
    )
  })[0]
}

/** The source line under the sticky toolbar, interpolated inside block carriers. */
function lineAtViewportTop(): number | null {
  const carriers = lineCarriers()
  const containing = carriers.filter(({ element }) => {
    const rect = element.getBoundingClientRect()
    return rect.top <= VIEW_TOP_OFFSET && rect.bottom > VIEW_TOP_OFFSET
  })
  const chosen = containing.length
    ? pickCarrier(containing)
    : carriers.find(
        ({ element }) => element.getBoundingClientRect().top > VIEW_TOP_OFFSET,
      )
  if (!chosen) return null

  const rect = chosen.element.getBoundingClientRect()
  const span = chosen.end - chosen.start
  if (
    rect.top <= VIEW_TOP_OFFSET &&
    rect.bottom > VIEW_TOP_OFFSET &&
    span > 0 &&
    rect.height > 0
  ) {
    const ratio = Math.min(
      1,
      Math.max(0, (VIEW_TOP_OFFSET - rect.top) / rect.height),
    )
    return Math.min(chosen.end, chosen.start + Math.round(ratio * span))
  }
  return chosen.start
}

/** Scrolls so the requested line sits at the top, including inside long blocks. */
function scrollToSourceLine(line: number): void {
  const carriers = lineCarriers()
  const containing = carriers.filter(
    (carrier) => carrier.start <= line && carrier.end >= line,
  )
  const chosen = containing.length
    ? pickCarrier(containing)
    : carriers
        .filter((carrier) => carrier.start <= line)
        .sort((left, right) => right.start - left.start)[0] ?? carriers[0]
  if (!chosen) return

  const rect = chosen.element.getBoundingClientRect()
  const span = chosen.end - chosen.start
  const ratio =
    span > 0
      ? Math.min(1, Math.max(0, (line - chosen.start) / (span + 1)))
      : 0
  const top =
    window.scrollY + rect.top - VIEW_TOP_OFFSET + rect.height * ratio
  window.scrollTo({ top: Math.max(0, top), behavior: 'auto' })
}

export default function App() {
  const isMobile = useIsMobile()
  const isCompact = useIsCompact()
  const [doc, setDoc] = useState<LoadedDoc | null>(null)
  const [html, setHtml] = useState('')
  const [pending, setPending] = useState<SelectionPending | null>(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [manualCopy, setManualCopy] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [directory, setDirectory] = useState<{ root: string; label: string } | null>(null)
  const [activeFile, setActiveFile] = useState('')
  const [staticFiles, setStaticFiles] = useState<Map<string, File> | null>(null)
  const [staticPaths, setStaticPaths] = useState<string[]>([])
  const [staticRootLabel, setStaticRootLabel] = useState('')
  const [drawer, setDrawer] = useState<'files' | 'notes' | null>(null)
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [copyFeedback, setCopyFeedback] = useState(false)
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const [previewWidth, setPreviewWidth] = useState<number | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory())
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === 'undefined' ? 1440 : window.innerWidth,
  )
  const copyFeedbackTimerRef = useRef<number | undefined>(undefined)
  const pendingScrollLineRef = useRef<number | null>(null)
  const staticUrlsRef = useRef(new Map<File, string>())
  const emptyFileRef = useRef<HTMLInputElement>(null)
  const emptyDirectoryRef = useRef<HTMLInputElement>(null)
  const remoteEnabled = KROKI_AVAILABLE && settings.remoteDiagrams
  const annotationWidth = effectiveAnnotationWidth(
    previewWidth ?? settings.annotationWidth,
    viewportWidth,
  )
  const loadIdRef = useRef(0)
  const actionIdRef = useRef(0)
  const hoverIdRef = useRef<string | null>(null)
  const [connector, setConnector] = useState<{
    x1: number
    y1: number
    x2: number
    y2: number
  } | null>(null)

  useEffect(() => {
    const urls = staticUrlsRef.current
    return () => {
      for (const url of urls.values()) URL.revokeObjectURL(url)
      urls.clear()
    }
  }, [staticFiles])

  useEffect(() => {
    return () => {
      if (copyFeedbackTimerRef.current !== undefined) {
        window.clearTimeout(copyFeedbackTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const inDirectory = Boolean(directory || staticFiles)
  const drawerMode = isMobile || isCompact

  useEffect(() => {
    // Drop an interrupted drag preview when the document or layout changes.
    setPreviewWidth(null)
  }, [doc?.contentHash, drawerMode])

  useEffect(() => {
    if (drawerMode && (directory || staticFiles) && !doc) setDrawer('files')
  }, [drawerMode, directory, staticFiles, doc])

  useEffect(() => {
    if (drawerMode && doc) setDrawer(null)
  }, [doc?.contentHash, drawerMode])

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>, persist = true) => {
      setSettings((previous) => {
        const next = { ...previous, ...patch }
        if (persist) saveSettings(next)
        return next
      })
    },
    [],
  )

  const toggleRemote = useCallback(() => {
    updateSettings({ remoteDiagrams: !settings.remoteDiagrams })
  }, [settings.remoteDiagrams, updateSettings])

  const handleRailPreview = useCallback((width: number) => {
    setPreviewWidth(clampAnnotationWidth(width))
  }, [])

  const handleRailCommit = useCallback(
    (width: number, startWidth: number) => {
      const finalEffective = effectiveAnnotationWidth(width, viewportWidth)
      const startEffective = effectiveAnnotationWidth(startWidth, viewportWidth)
      setPreviewWidth(null)
      // Clamped or round-trip gestures do not change the rendered width and
      // must keep the stored preference intact.
      if (finalEffective === startEffective) return
      updateSettings(
        { annotationWidth: clampAnnotationWidth(finalEffective) },
        true,
      )
    },
    [updateSettings, viewportWidth],
  )

  const handlePresetWidth = useCallback(
    (width: number) => {
      setPreviewWidth(null)
      updateSettings({ annotationWidth: clampAnnotationWidth(width) }, true)
    },
    [updateSettings],
  )

  const handleRemoveHistory = useCallback((entry: HistoryEntry) => {
    setHistory((previous) => {
      const next = removeHistoryEntry(previous, entry)
      saveHistory(next)
      return next
    })
  }, [])

  const handleClearHistory = useCallback(() => {
    saveHistory([])
    setHistory([])
  }, [])

  const toggleDrawer = useCallback(
    (mode: 'files' | 'notes') => {
      if (drawer === mode) {
        setDrawer(null)
        return
      }
      // A pending selection bubble would float above the drawer/backdrop.
      setPending(null)
      setDrawer(mode)
    },
    [drawer],
  )

  const revealDirectory = useCallback((path: string | null) => {
    setReveal((previous) =>
      path === null ? null : { path, token: (previous?.token ?? 0) + 1 },
    )
  }, [])

  const loadText = useCallback(
    async (
      text: string,
      name: string,
      sourcePath?: string,
      origin: HistoryOrigin = 'browser',
    ) => {
      const loadId = loadIdRef.current + 1
      loadIdRef.current = loadId
      setBusy(true)
      setLoadError(null)
      setCopyFeedback(false)
      try {
        const source = normalizeSource(text)
        const contentHash = await contentHashOf(source)
        if (loadId !== loadIdRef.current) return
        let annotations: Annotation[] = []
        try {
          annotations = parseDraft(
            localStorage.getItem(draftKey(contentHash)),
          )
        } catch {
          // Storage can be denied; the document still opens without a draft.
        }
        const loaded: LoadedDoc = { source, contentHash, name, annotations }
        if (sourcePath !== undefined) loaded.sourcePath = sourcePath
        setDoc(loaded)
        setPending(null)
        const record = createHistoryEntry({
          contentHash,
          name,
          origin,
          source,
          sourcePath,
        })
        setHistory((previous) => {
          const next = upsertHistory(previous, record)
          saveHistory(next)
          return next
        })
      } finally {
        if (loadId === loadIdRef.current) setBusy(false)
      }
    },
    [],
  )

  useEffect(() => {
    const actionId = ++actionIdRef.current
    let cancelled = false
    loadServerEntry()
      .then((entry) => {
        if (!entry || cancelled || actionId !== actionIdRef.current) return
        setStaticFiles(null)
        setStaticPaths([])
        setStaticRootLabel('')
        setReveal(null)
        if (entry.kind === 'file') {
          setDirectory(null)
          setActiveFile('')
          void loadText(entry.source, entry.name, entry.absolutePath, 'server')
        } else {
          setDirectory({ root: entry.root, label: entry.displayPath })
          setDoc(null)
          setActiveFile('')
        }
      })
      .catch((error: unknown) => {
        if (!cancelled && actionId === actionIdRef.current) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      })
    return () => {
      cancelled = true
    }
  }, [loadText])

  useEffect(() => {
    if (!doc) {
      setHtml('')
      return
    }
    let cancelled = false
    setHtml('')
    renderMarkdown(doc.source).then((result) => {
      if (!cancelled) setHtml(result)
    })
    return () => {
      cancelled = true
    }
  }, [doc?.source])

  useEffect(() => {
    if (!doc) return
    const key = draftKey(doc.contentHash)
    try {
      if (doc.annotations.length === 0) localStorage.removeItem(key)
      else localStorage.setItem(key, serializeDraft(doc.annotations))
    } catch {
      // Draft persistence is best effort; reviewing must not be blocked.
    }
  }, [doc])

  const updateAnnotations = useCallback(
    (updater: (previous: Annotation[]) => Annotation[]) => {
      setDoc((previous) =>
        previous ? { ...previous, annotations: updater(previous.annotations) } : previous,
      )
    },
    [],
  )

  const handleFile = useCallback(
    async (file: File) => {
      const actionId = ++actionIdRef.current
      setDirectory(null)
      setStaticFiles(null)
      setStaticPaths([])
      setStaticRootLabel('')
      setActiveFile('')
      setReveal(null)
      try {
        const text = await readLocalTextFile(file)
        if (actionId !== actionIdRef.current) return
        await loadText(text, file.name)
      } catch (error) {
        if (actionId === actionIdRef.current) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      }
    },
    [loadText],
  )

  const handleStaticDirectory = useCallback((files: FileList) => {
    actionIdRef.current += 1
    // Invalidate an in-flight loadText hash before replacing the source.
    loadIdRef.current += 1
    const collected = collectStaticFiles(files)
    setStaticFiles(collected.files)
    setStaticPaths(collected.markdownPaths)
    setStaticRootLabel(collected.rootLabel)
    setDirectory(null)
    setDoc(null)
    setActiveFile('')
    setPending(null)
    setReveal(null)
    setLoadError(null)
    // The invalidated in-flight load will no longer clear busy itself.
    setBusy(false)
  }, [])

  const handleHome = useCallback(() => {
    // Invalidate any in-flight load so it cannot restore the document.
    actionIdRef.current += 1
    loadIdRef.current += 1
    setBusy(false)
    setDoc(null)
    setDirectory(null)
    setStaticFiles(null)
    setStaticPaths([])
    setStaticRootLabel('')
    setActiveFile('')
    setPending(null)
    setDrawer(null)
    setReveal(null)
    setCopyFeedback(false)
    setLoadError(null)
    // Drop ?path=/?dir= so a refresh stays on the home screen.
    if (window.location.search) {
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [])

  const openStaticFile = useCallback(
    async (path: string) => {
      const file = staticFiles?.get(path)
      if (!file) return
      const actionId = ++actionIdRef.current
      setBusy(true)
      setLoadError(null)
      try {
        const text = await readLocalTextFile(file)
        if (actionId !== actionIdRef.current) return
        await loadText(text, path)
        if (actionId !== actionIdRef.current) return
        setActiveFile(path)
        revealDirectory(parentPath(path) || null)
        setDrawer(null)
      } catch (error) {
        if (actionId === actionIdRef.current) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      } finally {
        if (actionId === actionIdRef.current) setBusy(false)
      }
    },
    [staticFiles, loadText, revealDirectory],
  )

  const docName = doc?.name
  const assetResolver = useCallback(
    (src: string) => {
      if (!staticFiles || !docName) return null
      const resolved = resolveRelativeStatic(docName, src)
      if (!resolved) return null
      const file = staticFiles.get(resolved)
      if (!file) return null
      const cached = staticUrlsRef.current.get(file)
      if (cached) return cached
      const url = URL.createObjectURL(file)
      staticUrlsRef.current.set(file, url)
      return url
    },
    [staticFiles, docName],
  )

  const openDirectoryFile = useCallback(
    async (filePath: string) => {
      if (!directory) return
      const actionId = ++actionIdRef.current
      setBusy(true)
      setLoadError(null)
      try {
        const payload = await fetchServerFile(filePath)
        if (actionId !== actionIdRef.current) return
        const name = relativeToRoot(directory.root, payload.absolutePath)
        await loadText(payload.text, name, payload.absolutePath, 'server')
        if (actionId !== actionIdRef.current) return
        setActiveFile(filePath)
        const parent = parentPath(payload.absolutePath)
        const root = directory.root.replace(/[\\/]+$/, '')
        revealDirectory(parent && parent !== root ? parent : null)
        setDrawer(null)
      } catch (error) {
        if (actionId === actionIdRef.current) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      } finally {
        if (actionId === actionIdRef.current) setBusy(false)
      }
    },
    [directory, loadText, revealDirectory],
  )

  const openHistoryEntry = useCallback(
    async (entry: HistoryEntry) => {
      if (!canReopenHistory(entry)) return
      const actionId = ++actionIdRef.current
      setBusy(true)
      setLoadError(null)
      try {
        let text = entry.sourceSnapshot
        let sourcePath = entry.sourcePath
        if (entry.origin === 'server' && entry.sourcePath) {
          try {
            const payload = await fetchServerFile(entry.sourcePath)
            if (actionId !== actionIdRef.current) return
            text = payload.text
            sourcePath = payload.absolutePath
          } catch {
            // Fall back to the local snapshot below.
          }
        }
        if (text === undefined) {
          throw new Error('这条历史记录缺少可用内容，无法重新打开')
        }
        setDirectory(null)
        setStaticFiles(null)
        setStaticPaths([])
        setStaticRootLabel('')
        setActiveFile('')
        setReveal(null)
        setDrawer(null)
        await loadText(text, entry.name, sourcePath, entry.origin)
      } catch (error) {
        if (actionId === actionIdRef.current) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      } finally {
        if (actionId === actionIdRef.current) setBusy(false)
      }
    },
    [loadText],
  )

  const changeViewMode = useCallback(
    (mode: ViewMode) => {
      if (mode === settings.viewMode) return
      pendingScrollLineRef.current = lineAtViewportTop()
      setPending(null)
      window.getSelection()?.removeAllRanges()
      updateSettings({ viewMode: mode })
    },
    [settings.viewMode, updateSettings],
  )

  useEffect(() => {
    const line = pendingScrollLineRef.current
    if (line === null) return
    pendingScrollLineRef.current = null
    scrollToSourceLine(line)
  }, [settings.viewMode, doc?.contentHash])

  const handleSubmit = useCallback(
    (input: { type: AnnotationType; comment: string; replacement?: string }) => {
      if (!pending) return
      const annotation: Annotation = {
        id: createId(),
        type: input.type,
        ...pending.anchor,
        selectedText: pending.selectedText,
        comment: input.comment,
      }
      if (input.replacement !== undefined) annotation.replacement = input.replacement
      updateAnnotations((previous) => [...previous, annotation])
      setPending(null)
      window.getSelection()?.removeAllRanges()
    },
    [pending, updateAnnotations],
  )

  const handleSelectAnnotation = useCallback(
    (id: string) => {
      const element = findAnnotationCarrier(document, id)
      if (element) {
        element.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
        element.classList.add('adr-flash')
        window.setTimeout(() => element.classList.remove('adr-flash'), 900)
      }
      const card = document.querySelector<HTMLElement>(`[data-card-id="${id}"]`)
      card?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' })
      // On compact layouts the card lives in a drawer; close it so the
      // highlighted source is visible.
      if (drawerMode) setDrawer(null)
    },
    [drawerMode],
  )

  const handleHoverAnnotation = useCallback(
    (id: string | null) => {
      hoverIdRef.current = id
      if (!id || drawerMode) {
        setConnector(null)
        return
      }
      window.requestAnimationFrame(() => {
        if (hoverIdRef.current !== id) return
        const card = Array.from(
          document.querySelectorAll<HTMLElement>('[data-card-id]'),
        ).find((element) => element.dataset.cardId === id)
        const source = findAnnotationCarrier(document, id)
        if (!card || !source) {
          setConnector(null)
          return
        }
        const cardRect = card.getBoundingClientRect()
        const sourceRect = source.getBoundingClientRect()
        setConnector({
          x1: cardRect.left,
          y1: cardRect.top + cardRect.height / 2,
          x2: sourceRect.right,
          y2: sourceRect.top + sourceRect.height / 2,
        })
      })
    },
    [drawerMode],
  )

  const connectorActive = connector !== null
  useEffect(() => {
    if (!connectorActive) return
    const update = () => {
      const id = hoverIdRef.current
      if (!id) return
      const card = Array.from(
        document.querySelectorAll<HTMLElement>('[data-card-id]'),
      ).find((element) => element.dataset.cardId === id)
      const source = findAnnotationCarrier(document, id)
      if (!card || !source) return
      const cardRect = card.getBoundingClientRect()
      const sourceRect = source.getBoundingClientRect()
      setConnector({
        x1: cardRect.left,
        y1: cardRect.top + cardRect.height / 2,
        x2: sourceRect.right,
        y2: sourceRect.top + sourceRect.height / 2,
      })
    }
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [connectorActive])

  const flashCopyFeedback = useCallback(() => {
    setCopyFeedback(true)
    if (copyFeedbackTimerRef.current !== undefined) {
      window.clearTimeout(copyFeedbackTimerRef.current)
    }
    copyFeedbackTimerRef.current = window.setTimeout(() => {
      setCopyFeedback(false)
      copyFeedbackTimerRef.current = undefined
    }, 2000)
  }, [])

  const handleCopyReview = useCallback(async () => {
    if (!doc) return
    if (doc.annotations.some((annotation) => !isAnnotationComplete(annotation))) {
      setLoadError('必改/疑问/建议类型的批注正文不能为空，补齐后才能复制 REVIEW.md')
      return
    }
    const markdown = generateReviewMd({
      contentHash: doc.contentHash,
      targetPath: doc.name,
      generator: `ai-doc-reviewer@${APP_VERSION}`,
      annotations: doc.annotations,
    })
    const result = await copyTextToClipboard(markdown)
    if (result === 'manual') setManualCopy(markdown)
    else flashCopyFeedback()
  }, [doc, flashCopyFeedback])

  const handleUpdateAnnotation = useCallback(
    (id: string, patch: AnnotationPatch) => {
      updateAnnotations((previous) =>
        previous.map((annotation) => {
          if (annotation.id !== id) return annotation
          const next: Annotation = { ...annotation, ...patch }
          if (next.type !== 'suggestion') delete next.replacement
          else if (patch.replacement === undefined) {
            // keep existing replacement
          } else if (patch.replacement === '') {
            delete next.replacement
          }
          return next
        }),
      )
    },
    [updateAnnotations],
  )

  const handleDeleteAnnotation = useCallback(
    (id: string) => {
      updateAnnotations((previous) => previous.filter((annotation) => annotation.id !== id))
    },
    [updateAnnotations],
  )

  const handleClearAnnotations = useCallback(() => {
    updateAnnotations(() => [])
  }, [updateAnnotations])

  const cancelPending = useCallback(() => {
    setPending(null)
    window.getSelection()?.removeAllRanges()
  }, [])

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file) void handleFile(file)
  }

  const incompleteCount = doc
    ? doc.annotations.filter((annotation) => !isAnnotationComplete(annotation)).length
    : 0
  const activeDirectory = doc && inDirectory ? parentPath(doc.name) : ''
  const fileTreePane = directory ? (
    <FileTree
      root={directory.root}
      label={directory.label}
      activePath={activeFile}
      activeDirectory={activeDirectory}
      reveal={reveal}
      onOpenFile={(path) => void openDirectoryFile(path)}
    />
  ) : staticFiles ? (
    <StaticFileTree
      label={staticRootLabel}
      paths={staticPaths}
      activePath={activeFile}
      activeDirectory={activeDirectory}
      reveal={reveal}
      onOpenFile={(path) => void openStaticFile(path)}
    />
  ) : null

  const docPane = doc ? (
    settings.viewMode === 'source' ? (
      <SourceView
        key={`source-${doc.contentHash}`}
        source={doc.source}
        annotations={doc.annotations}
      />
    ) : (
      <DocView
        key={doc.contentHash}
        source={doc.source}
        html={html}
        annotations={doc.annotations}
        sourcePath={doc.sourcePath}
        remoteEnabled={remoteEnabled}
        assetResolver={staticFiles ? assetResolver : undefined}
        onSelection={setPending}
        onBlockSelection={setPending}
        onAnnotationClick={handleSelectAnnotation}
      />
    )
  ) : (
    <section className="doc doc--empty">
      <p>{inDirectory ? '从左侧选择 Markdown 文件开始评审。' : '打开或拖入 Markdown 开始。'}</p>
    </section>
  )

  const sidebarNode = doc ? (
    <Sidebar
      annotations={doc.annotations}
      onSelect={handleSelectAnnotation}
      onUpdate={handleUpdateAnnotation}
      onDelete={handleDeleteAnnotation}
      onClear={handleClearAnnotations}
      onHover={handleHoverAnnotation}
    />
  ) : null
  const railSidebarNode = doc ? (
    <Sidebar
      annotations={doc.annotations}
      onSelect={handleSelectAnnotation}
      onUpdate={handleUpdateAnnotation}
      onDelete={handleDeleteAnnotation}
      onClear={handleClearAnnotations}
      onHover={handleHoverAnnotation}
      width={annotationWidth}
      onWidthChange={handlePresetWidth}
    />
  ) : null
  const outlineNode = doc ? (
    <Outline source={doc.source} onNavigate={() => setDrawer(null)} />
  ) : null
  const navigatorNode = (
    <Navigator
      hasFiles={inDirectory}
      tab={settings.navigatorTab}
      onTabChange={(tab) => updateSettings({ navigatorTab: tab })}
      fileTree={fileTreePane}
      outline={outlineNode}
      hasDoc={Boolean(doc)}
    />
  )
  const drawerNavigator = (
    <Navigator
      hasFiles={inDirectory}
      tab={settings.navigatorTab}
      onTabChange={(tab) => updateSettings({ navigatorTab: tab })}
      fileTree={fileTreePane}
      outline={outlineNode}
      hasDoc={Boolean(doc)}
      embedded
    />
  )
  const railHint = (
    <p className="rail__hint">
      {inDirectory ? '选择文件后显示批注。' : '打开文档后显示批注。'}
    </p>
  )
  const drawerContent =
    drawer === 'files'
      ? drawerNavigator
      : doc
        ? sidebarNode
        : railHint

  return (
    <div className="app" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
      {loadError ? (
        <div className="app__error" role="alert">
          {loadError}
        </div>
      ) : null}
      {incompleteCount > 0 ? (
        <div className="app__error" role="alert">
          有 {incompleteCount} 条批注正文为空：必改/疑问/建议类型需要填写内容后才能复制
          REVIEW.md。
        </div>
      ) : null}

      <Toolbar
        count={doc?.annotations.length ?? 0}
        busy={busy}
        canCopy={Boolean(doc) && incompleteCount === 0}
        remoteAvailable={KROKI_AVAILABLE}
        remoteEnabled={remoteEnabled}
        onFile={(file) => void handleFile(file)}
        onPaste={() => setPasteOpen(true)}
        onDirectory={handleStaticDirectory}
        onCopyReview={() => void handleCopyReview()}
        onToggleRemote={toggleRemote}
        onHome={handleHome}
        copyFeedback={copyFeedback}
        hasDoc={Boolean(doc)}
        viewMode={settings.viewMode}
        onViewMode={changeViewMode}
        showPanelToggles={!drawerMode && (Boolean(doc) || inDirectory)}
        navigatorCollapsed={settings.navigatorCollapsed}
        annotationsCollapsed={settings.annotationsCollapsed}
        onToggleNavigator={() =>
          updateSettings({ navigatorCollapsed: !settings.navigatorCollapsed })
        }
        onToggleAnnotations={() =>
          updateSettings({
            annotationsCollapsed: !settings.annotationsCollapsed,
          })
        }
      />

      {doc || inDirectory ? (
        <div
          className={`app__body${inDirectory ? ' app__body--directory' : ''}${
            drawerMode ? ' app__body--compact' : ''
          }${
            !drawerMode && settings.navigatorCollapsed
              ? ' app__body--nav-collapsed'
              : ''
          }${
            !drawerMode && settings.annotationsCollapsed
              ? ' app__body--rail-collapsed'
              : ''
          }`}
          style={
            {
              '--annotation-width': `${annotationWidth}px`,
            } as CSSProperties
          }
        >
          {!drawerMode && !settings.navigatorCollapsed ? navigatorNode : null}
          {docPane}
          {!drawerMode && !settings.annotationsCollapsed ? (
            <AnnotationRail
              width={annotationWidth}
              onPreview={handleRailPreview}
              onCommit={handleRailCommit}
            >
              {doc ? railSidebarNode : railHint}
            </AnnotationRail>
          ) : null}
        </div>
      ) : (
        <section className="empty">
          <div className="empty__copy">
            <h1>
              把评审意见，
              <br />
              钉回原文。
            </h1>
            <p className="empty__lede">
              打开 Markdown，在渲染后的文档上划词批注。每条意见都带着行号、原文引用与上下文，生成可直接交给消费方 AI 的
              REVIEW.md。
            </p>
            <div className="empty__actions">
              <button
                type="button"
                className="button button--primary"
                onClick={() => emptyFileRef.current?.click()}
              >
                选择文件
              </button>
              <button
                type="button"
                className="button"
                onClick={() => emptyDirectoryRef.current?.click()}
              >
                选择目录
              </button>
              <button
                type="button"
                className="button"
                onClick={() => setPasteOpen(true)}
              >
                粘贴文本
              </button>
              <input
                ref={emptyFileRef}
                type="file"
                accept=".md,.markdown,.mdown,.txt"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void handleFile(file)
                  event.target.value = ''
                }}
              />
              <input
                ref={(element) => {
                  emptyDirectoryRef.current = element
                  if (element) element.setAttribute('webkitdirectory', '')
                }}
                type="file"
                multiple
                hidden
                onChange={(event) => {
                  const files = event.target.files
                  if (files && files.length > 0) handleStaticDirectory(files)
                  event.target.value = ''
                }}
              />
            </div>
            <HistoryList
              entries={history}
              onOpen={(entry) => void openHistoryEntry(entry)}
              onRemove={handleRemoveHistory}
              onClear={handleClearHistory}
            />
            <p className="empty__hint">
              文件只在本机读取，工具不会修改原文。最近打开的文档会以本地快照保存在此浏览器中，可在历史记录里随时移除。
            </p>
          </div>

          <div className="empty__proof" aria-hidden="true">
            <div className="proof-sheet">
              <div className="proof-sheet__meta">
                <span>评审样例</span>
                <span className="proof-mark">R1</span>
              </div>
              <p className="proof-sheet__text">
                好的评审意见，应该落回 <mark>它真正指向的那一句话</mark>
                ，而不是停留在聊天记录里。
              </p>
              <svg className="proof-connector" viewBox="0 0 90 70" fill="none">
                <path
                  d="M3 4C22 4 34 58 86 64"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
              </svg>
              <aside className="proof-note">
                <div className="proof-note__meta">R1 · 必改</div>
                <p>这里可以补一句可验证的验收标准。</p>
              </aside>
            </div>
          </div>
        </section>
      )}

      {drawerMode && (doc || inDirectory) ? (
        <nav className="mobile-tabs" aria-label="移动端导航">
          {inDirectory || doc ? (
            <button
              type="button"
              aria-label={inDirectory ? '文件' : '大纲'}
              className={drawer === 'files' ? 'is-active' : ''}
              onClick={() => toggleDrawer('files')}
            >
              {inDirectory ? '文件' : '大纲'}
            </button>
          ) : null}
          <button
            type="button"
            aria-label="批注"
            aria-describedby={
              doc && doc.annotations.length > 0 ? 'mobile-notes-count' : undefined
            }
            className={drawer === 'notes' ? 'is-active' : ''}
            onClick={() => toggleDrawer('notes')}
          >
            批注
            {doc && doc.annotations.length > 0 ? (
              <span className="mobile-tabs__count" aria-hidden="true">
                {doc.annotations.length}
              </span>
            ) : null}
          </button>
          {doc && doc.annotations.length > 0 ? (
            <span id="mobile-notes-count" className="sr-only">
              当前 {doc.annotations.length} 条批注
            </span>
          ) : null}
        </nav>
      ) : null}

      {drawerMode && drawer ? (
        <MobileDrawer
          title={
            drawer === 'files' ? (inDirectory ? '目录' : '大纲') : '批注'
          }
          onClose={() => setDrawer(null)}
          bodyClassName={
            drawer === 'files' ? 'mobile-drawer__body--navigator' : undefined
          }
        >
          {drawerContent}
        </MobileDrawer>
      ) : null}

      {pending ? (
        <AnnotationBubble
          pending={pending}
          autoFocus={!isMobile}
          onSubmit={handleSubmit}
          onCancel={cancelPending}
        />
      ) : null}

      {pasteOpen ? (
        <PasteDialog
          onClose={() => setPasteOpen(false)}
          onSubmit={(text) => {
            actionIdRef.current += 1
            setPasteOpen(false)
            setDirectory(null)
            setStaticFiles(null)
            setStaticPaths([])
            setStaticRootLabel('')
            setActiveFile('')
            setReveal(null)
            void loadText(text, '粘贴的文档.md', undefined, 'paste')
          }}
        />
      ) : null}

      {manualCopy !== null ? (
        <CopyDialog text={manualCopy} onClose={() => setManualCopy(null)} />
      ) : null}

      {connector ? (
        <svg className="adr-connector" aria-hidden="true">
          <path
            d={`M ${connector.x1} ${connector.y1} C ${
              connector.x1 + (connector.x2 - connector.x1) / 2
            } ${connector.y1}, ${
              connector.x2 - (connector.x2 - connector.x1) / 2
            } ${connector.y2}, ${connector.x2} ${connector.y2}`}
          />
        </svg>
      ) : null}
    </div>
  )
}
