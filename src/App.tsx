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
import type { Annotation, AnnotationType } from './core'
import { renderMarkdown } from './md/render'
import { AnnotationBubble } from './ui/AnnotationBubble'
import { CopyDialog } from './ui/CopyDialog'
import { DocView } from './ui/DocView'
import { PasteDialog } from './ui/PasteDialog'
import { Sidebar, type AnnotationPatch } from './ui/Sidebar'
import { Toolbar } from './ui/Toolbar'
import { loadServerEntry } from './ui/bridge'
import { copyTextToClipboard } from './ui/clipboard'
import type { SelectionPending } from './ui/selection'
import { APP_VERSION } from './version'

interface LoadedDoc {
  source: string
  contentHash: string
  name: string
  annotations: Annotation[]
}

export default function App() {
  const [doc, setDoc] = useState<LoadedDoc | null>(null)
  const [html, setHtml] = useState('')
  const [pending, setPending] = useState<SelectionPending | null>(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [manualCopy, setManualCopy] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const loadIdRef = useRef(0)

  const loadText = useCallback(async (text: string, name: string) => {
    const loadId = loadIdRef.current + 1
    loadIdRef.current = loadId
    setBusy(true)
    setLoadError(null)
    try {
      const source = normalizeSource(text)
      const contentHash = await contentHashOf(source)
      if (loadId !== loadIdRef.current) return
      const annotations = parseDraft(localStorage.getItem(draftKey(contentHash)))
      setDoc({ source, contentHash, name, annotations })
      setPending(null)
    } finally {
      if (loadId === loadIdRef.current) setBusy(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    loadServerEntry()
      .then((entry) => {
        if (entry && !cancelled) void loadText(entry.source, entry.name)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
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
      const text = await file.text()
      await loadText(text, file.name)
    },
    [loadText],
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

  const handleSelectAnnotation = useCallback((id: string) => {
    const element = document.querySelector<HTMLElement>(`[data-annotation-ids~="${id}"]`)
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      element.classList.add('adr-flash')
      window.setTimeout(() => element.classList.remove('adr-flash'), 900)
    }
    const card = document.querySelector<HTMLElement>(`[data-card-id="${id}"]`)
    card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [])

  const handleCopyReview = useCallback(async () => {
    if (!doc) return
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

  return (
    <div className="app" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
      {loadError ? (
        <div className="app__error" role="alert">
          {loadError}
        </div>
      ) : null}

      <Toolbar
        docName={doc?.name ?? ''}
        count={doc?.annotations.length ?? 0}
        busy={busy}
        canCopy={Boolean(doc)}
        onFile={(file) => void handleFile(file)}
        onPaste={() => setPasteOpen(true)}
        onCopyReview={() => void handleCopyReview()}
      />

      {doc ? (
        <div className="app__body">
          <DocView
            source={doc.source}
            html={html}
            annotations={doc.annotations}
            onSelection={setPending}
            onAnnotationClick={handleSelectAnnotation}
          />
          <Sidebar
            annotations={doc.annotations}
            onSelect={handleSelectAnnotation}
            onUpdate={handleUpdateAnnotation}
            onDelete={handleDeleteAnnotation}
            onClear={handleClearAnnotations}
          />
        </div>
      ) : (
        <section className="empty">
          <h1>ai-doc-reviewer</h1>
          <p>打开或拖入 Markdown，划词批注，复制 REVIEW.md。</p>
          <div className="empty__actions">
            <button type="button" onClick={() => setPasteOpen(true)}>
              粘贴文本
            </button>
            <label className="button">
              选择文件
              <input
                type="file"
                accept=".md,.markdown,.mdown,.txt"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void handleFile(file)
                  event.target.value = ''
                }}
              />
            </label>
          </div>
          <p className="empty__hint">文件不会离开本机；工具只读，不修改原文件。</p>
        </section>
      )}

      {pending ? (
        <AnnotationBubble
          pending={pending}
          onSubmit={handleSubmit}
          onCancel={cancelPending}
        />
      ) : null}

      {pasteOpen ? (
        <PasteDialog
          onClose={() => setPasteOpen(false)}
          onSubmit={(text) => {
            setPasteOpen(false)
            void loadText(text, '粘贴的文档.md')
          }}
        />
      ) : null}

      {manualCopy !== null ? (
        <CopyDialog text={manualCopy} onClose={() => setManualCopy(null)} />
      ) : null}
    </div>
  )
}
