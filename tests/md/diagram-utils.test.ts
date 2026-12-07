import { describe, expect, it } from 'vitest'
import {
  ensurePlantUmlPragma,
  injectDotIds,
  isDiagramLanguage,
  plantUmlAbsoluteLine,
  preparePlantUml,
  validateKrokiEndpoint,
} from '../../src/md/diagrams'

describe('validateKrokiEndpoint', () => {
  it('accepts http(s) endpoints without credentials', () => {
    expect(validateKrokiEndpoint('https://kroki.internal/')).toBe('https://kroki.internal')
    expect(validateKrokiEndpoint('http://127.0.0.1:8000')).toBe('http://127.0.0.1:8000')
  })

  it('rejects unsafe or malformed endpoints', () => {
    expect(validateKrokiEndpoint(undefined)).toBeNull()
    expect(validateKrokiEndpoint('file:///etc/passwd')).toBeNull()
    expect(validateKrokiEndpoint('https://user:pass@kroki.internal')).toBeNull()
    expect(validateKrokiEndpoint('https://kroki.internal/?redirect=x')).toBeNull()
    expect(validateKrokiEndpoint('https://kroki.internal/#fragment')).toBeNull()
    expect(validateKrokiEndpoint('not a url')).toBeNull()
  })

  it('enforces a configured origin allowlist', () => {
    expect(
      validateKrokiEndpoint('https://kroki.internal', ['https://kroki.internal']),
    ).toBe('https://kroki.internal')
    expect(
      validateKrokiEndpoint('https://elsewhere.example', ['https://kroki.internal']),
    ).toBeNull()
    expect(validateKrokiEndpoint('https://kroki.internal', [])).toBeNull()
  })
})

describe('ensurePlantUmlPragma', () => {
  it('inserts svginteractive after @startuml', () => {
    expect(ensurePlantUmlPragma(['@startuml', 'A -> B', '@enduml'])).toEqual([
      '@startuml',
      '!pragma svginteractive true',
      'A -> B',
      '@enduml',
    ])
  })

  it('keeps an existing pragma', () => {
    const source = ['@startuml', '!pragma svginteractive true', 'A -> B', '@enduml']
    expect(ensurePlantUmlPragma(source)).toBe(source)
  })

  it('tracks inserted leading lines for line mapping', () => {
    expect(preparePlantUml(['@startuml', 'A -> B', '@enduml']).leadingInserted).toBe(1)
    expect(
      preparePlantUml([
        '@startuml',
        '!pragma svginteractive true',
        'A -> B',
        '@enduml',
      ]).leadingInserted,
    ).toBe(0)
    expect(preparePlantUml(['A -> B']).leadingInserted).toBe(2)
  })
})

describe('plantUmlAbsoluteLine', () => {
  it('converts zero-based PlantUML indexes to document lines', () => {
    expect(plantUmlAbsoluteLine(2, 8, 1)).toBe(10)
    expect(plantUmlAbsoluteLine(2, 8, 0)).toBe(11)
    expect(plantUmlAbsoluteLine(2, 8, 2)).toBe(9)
  })
})

describe('injectDotIds', () => {
  const source = ['digraph G {', '  a [label="A"];', '  a -> b;', '}'].join('\n')

  it('adds line ids to node and edge statements', () => {
    const injected = injectDotIds(source, 10)
    expect(injected).toContain('id="adr-line-12"')
    expect(injected).toContain('id="adr-line-13"')
  })

  it('leaves graph headers untouched', () => {
    expect(injectDotIds(source, 0).split('\n')[0]).toBe('digraph G {')
  })
})

describe('isDiagramLanguage', () => {
  it('recognizes supported diagram languages', () => {
    expect(isDiagramLanguage('mermaid')).toBe(true)
    expect(isDiagramLanguage('PlantUML')).toBe(true)
    expect(isDiagramLanguage('dot')).toBe(true)
    expect(isDiagramLanguage('typescript')).toBe(false)
  })
})
