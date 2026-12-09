import { useCallback, useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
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
import { CopyDialog } from './ui/CopyDialog'
import { DocView } from './ui/DocView'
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
import type { SelectionPending } from './ui/selection'
import { APP_VERSION } from './version'

interface LoadedDoc {
  source: string
  contentHash: string
  name: string
  annotations: Annotation[]
  sourcePath?: string
}

const KROKI_AVAILABLE = configuredKrokiEndpoint() !== null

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
  const staticUrlsRef = useRef(new Map<File, string>())
  const emptyFileRef = useRef<HTMLInputElement>(null)
  const emptyDirectoryRef = useRef<HTMLInputElement>(null)
  const [remoteEnabled, setRemoteEnabled] = useState(
    () =>
      KROKI_AVAILABLE &&
      typeof localStorage !== 'undefined' &&
      localStorage.getItem('adr:remote-diagrams') === '1',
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

  const inDirectory = Boolean(directory || staticFiles)
  const drawerMode = isMobile || (inDirectory && isCompact)

  useEffect(() => {
    if (drawerMode && (directory || staticFiles) && !doc) setDrawer('files')
  }, [drawerMode, directory, staticFiles, doc])

  useEffect(() => {
    if (drawerMode && doc) setDrawer(null)
  }, [doc?.contentHash, drawerMode])

  const toggleRemote = useCallback(() => {
    setRemoteEnabled((previous) => {
      const next = !previous
      localStorage.setItem('adr:remote-diagrams', next ? '1' : '0')
      return next
    })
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

  const loadText = useCallback(async (text: string, name: string, sourcePath?: string) => {
    const loadId = loadIdRef.current + 1
    loadIdRef.current = loadId
    setBusy(true)
    setLoadError(null)
    try {
      const source = normalizeSource(text)
      const contentHash = await contentHashOf(source)
      if (loadId !== loadIdRef.current) return
      const annotations = parseDraft(localStorage.getItem(draftKey(contentHash)))
      const loaded: LoadedDoc = { source, contentHash, name, annotations }
      if (sourcePath !== undefined) loaded.sourcePath = sourcePath
      setDoc(loaded)
      setPending(null)
    } finally {
      if (loadId === loadIdRef.current) setBusy(false)
    }
  }, [])

  useEffect(() => {
    const actionId = ++actionIdRef.current
    let cancelled = false
    loadServerEntry()
      .then((entry) => {
        if (!entry || cancelled || actionId !== actionIdRef.current) return
        setStaticFiles(null)
        setStaticPaths([])
        setStaticRootLabel('')
        if (entry.kind === 'file') {
          setDirectory(null)
          setActiveFile('')
          void loadText(entry.source, entry.name, entry.absolutePath)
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
    if (doc.annotations.length === 0) localStorage.removeItem(key)
    else localStorage.setItem(key, serializeDraft(doc.annotations))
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
    setLoadError(null)
    // The invalidated in-flight load will no longer clear busy itself.
    setBusy(false)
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
        setDrawer(null)
      } catch (error) {
        if (actionId === actionIdRef.current) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      } finally {
        if (actionId === actionIdRef.current) setBusy(false)
      }
    },
    [staticFiles, loadText],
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
        await loadText(payload.text, name, payload.absolutePath)
        if (actionId !== actionIdRef.current) return
        setActiveFile(filePath)
        setDrawer(null)
      } catch (error) {
        if (actionId === actionIdRef.current) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      } finally {
        if (actionId === actionIdRef.current) setBusy(false)
      }
    },
    [directory, loadText],
  )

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
  }, [doc])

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
  const fileTreePane = directory ? (
    <FileTree
      root={directory.root}
      label={directory.label}
      activePath={activeFile}
      onOpenFile={(path) => void openDirectoryFile(path)}
    />
  ) : staticFiles ? (
    <StaticFileTree
      label={staticRootLabel}
      paths={staticPaths}
      activePath={activeFile}
      onOpenFile={(path) => void openStaticFile(path)}
    />
  ) : null

  const docPane = doc ? (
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
  const outlineNode = doc ? (
    <Outline source={doc.source} onNavigate={() => setDrawer(null)} />
  ) : null
  const railContent = doc ? (
    <>
      {outlineNode}
      {sidebarNode}
    </>
  ) : (
    <p className="rail__hint">
      {inDirectory ? '选择文件后显示批注。' : '打开文档后显示批注。'}
    </p>
  )
  const drawerContent =
    drawer === 'files'
      ? fileTreePane
      : doc
        ? (
            <>
              {sidebarNode}
              {outlineNode}
            </>
          )
        : railContent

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
        docName={doc?.name ?? directory?.label ?? staticRootLabel}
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
      />

      {directory || staticFiles ? (
        <div
          className={`app__body app__body--directory${
            drawerMode ? ' app__body--compact' : ''
          }`}
        >
          {!drawerMode ? fileTreePane : null}
          {docPane}
          {!drawerMode ? <div className="rail">{railContent}</div> : null}
        </div>
      ) : doc ? (
        <div className="app__body">
          {docPane}
          {!drawerMode ? <div className="rail">{railContent}</div> : null}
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
            <p className="empty__hint">文件只在本机读取，工具不会修改原文。</p>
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
          {inDirectory ? (
            <button
              type="button"
              aria-label="文件"
              className={drawer === 'files' ? 'is-active' : ''}
              onClick={() => toggleDrawer('files')}
            >
              文件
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
          title={drawer === 'files' ? '文件' : '批注与大纲'}
          onClose={() => setDrawer(null)}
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
            void loadText(text, '粘贴的文档.md')
          }}
        />
      ) : null}

      {manualCopy !== null ? (
        <CopyDialog text={manualCopy} onClose={() => setManualCopy(null)} />
      ) : null}

      {connector ? (
        <svg className="adr-connector" aria-hidden="true">
          <line
            x1={connector.x1}
            y1={connector.y1}
            x2={connector.x2}
            y2={connector.y2}
          />
        </svg>
      ) : null}
    </div>
  )
}
