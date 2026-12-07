// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  annotateMermaidSvg,
  parseFlowchartSource,
} from '../../src/md/mermaidMap'

const source = [
  'flowchart TD',
  '  A[Start] --> B{Is it?}',
  '  B -->|yes| C[OK]',
  '  B -->|no| D[End]',
].join('\n')

describe('parseFlowchartSource', () => {
  it('maps node ids to their first source line', () => {
    const map = parseFlowchartSource(source)
    expect(map.nodes.get('A')).toBe(2)
    expect(map.nodes.get('B')).toBe(2)
    expect(map.nodes.get('C')).toBe(3)
    expect(map.nodes.get('D')).toBe(4)
  })

  it('maps directed edges to their source lines', () => {
    const map = parseFlowchartSource(source)
    expect(map.edges).toEqual([
      { from: 'A', to: 'B', line: 2 },
      { from: 'B', to: 'C', line: 3 },
      { from: 'B', to: 'D', line: 4 },
    ])
  })

  it('ignores diagram keywords', () => {
    const map = parseFlowchartSource('flowchart TD\n  A --> B')
    expect([...map.nodes.keys()]).toEqual(['A', 'B'])
  })
})

function svg(markup: string): SVGSVGElement {
  const holder = document.createElement('div')
  holder.innerHTML = markup
  return holder.querySelector('svg')!
}

describe('annotateMermaidSvg', () => {
  const parallel = [
    'flowchart TD',
    '  A -->|first| B',
    '  A -->|second| B',
    '  A -->|third| B',
  ].join('\n')

  it('assigns parallel edges by DOM order instead of the data-id suffix', () => {
    const map = parseFlowchartSource(parallel)
    const element = svg(`
      <svg xmlns="http://www.w3.org/2000/svg">
        <g class="node" id="flowchart-A-0"></g>
        <g class="node" id="flowchart-B-1"></g>
        <path class="flowchart-link" data-id="L_A_B_0"></path>
        <path class="flowchart-link" data-id="L_A_B_2"></path>
        <path class="flowchart-link" data-id="L_A_B_3"></path>
      </svg>
    `)
    const count = annotateMermaidSvg(element, map, 5)
    const lines = Array.from(
      element.querySelectorAll('path.flowchart-link'),
      (path) => path.getAttribute('data-line'),
    )
    expect(lines).toEqual(['7', '8', '9'])
    expect(count).toBe(5)
  })

  it('leaves ambiguous edge groups unmapped', () => {
    const map = parseFlowchartSource(parallel)
    const element = svg(`
      <svg xmlns="http://www.w3.org/2000/svg">
        <g class="node" id="flowchart-A-0"></g>
        <g class="node" id="flowchart-B-1"></g>
        <path class="flowchart-link" data-id="L_A_B_0"></path>
        <path class="flowchart-link" data-id="L_A_B_2"></path>
      </svg>
    `)
    const count = annotateMermaidSvg(element, map, 5)
    expect(
      Array.from(
        element.querySelectorAll('path.flowchart-link'),
        (path) => path.getAttribute('data-line'),
      ),
    ).toEqual([null, null])
    expect(count).toBe(2)
  })
})
