import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const skill = readFileSync('skills/ai-doc-reviewer/SKILL.md', 'utf8')

describe('ai-doc-reviewer skill', () => {
  it('has the required frontmatter', () => {
    expect(skill).toMatch(/^---\nname: ai-doc-reviewer\ndescription: .+\n---/)
  })

  it('uses the CLI JSON contract and forbids URL construction', () => {
    expect(skill).toContain('ai-doc-reviewer open "<path>" --json')
    expect(skill).toContain('data.url')
    expect(skill).toContain('Never construct')
  })

  it('documents the error codes surfaced by the CLI', () => {
    for (const code of [
      'FILE_NOT_FOUND',
      'NOT_MARKDOWN',
      'TOO_LARGE',
      'SERVER_START_FAILED',
      'INVALID_ARGS',
    ]) {
      expect(skill).toContain(code)
    }
  })
})
