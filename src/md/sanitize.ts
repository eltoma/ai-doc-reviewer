import DOMPurify from 'dompurify'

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
  const clean = DOMPurify.sanitize(svg, {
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
