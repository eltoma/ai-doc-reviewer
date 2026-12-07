import DOMPurify from 'dompurify'

function restrictExternalReferences(node: Element): void {
  const tag = node.tagName?.toLowerCase()
  if (tag !== 'image' && tag !== 'use' && tag !== 'feimage') return
  for (const attribute of ['href', 'xlink:href']) {
    const value = node.getAttribute(attribute)
    if (value === null) continue
    if (!value.startsWith('#') && !/^data:/i.test(value)) {
      node.removeAttribute(attribute)
    }
  }
}

let hookRegistered = false

function ensureHook(): void {
  if (hookRegistered || typeof DOMPurify.addHook !== 'function') return
  DOMPurify.addHook('afterSanitizeAttributes', restrictExternalReferences)
  hookRegistered = true
}

/**
 * Sanitizes diagram SVG before it enters the document. Diagrams can embed
 * user-controlled labels, URLs and remote markup, so treat every SVG as
 * untrusted: DOMPurify removes scripts, event handlers and unsafe URLs while
 * preserving the attributes line anchoring depends on.
 *
 * DOMPurify drops foreignObject HTML entirely, so Mermaid is configured with
 * `htmlLabels: false` and emits SVG `<text>` labels instead.
 */
export function sanitizeSvg(svg: string): string {
  ensureHook()
  const clean = DOMPurify.sanitize(svg, {
    ADD_TAGS: ['use'],
    ADD_ATTR: ['data-line', 'data-line-end', 'data-source-line'],
    FORBID_TAGS: [
      'script',
      'iframe',
      'object',
      'embed',
      'link',
      'meta',
      'base',
      'form',
      'input',
      'button',
      'textarea',
      'select',
    ],
  })
  return String(clean)
}
