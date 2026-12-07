import { describe, expect, it } from 'vitest'
import { parseFlowchartSource } from '../../src/md/mermaidMap'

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
