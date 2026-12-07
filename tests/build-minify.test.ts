import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const configPath = fileURLToPath(new URL('../vite.config.ts', import.meta.url))

describe('build configuration', () => {
  it('disables JS minification for TeaVM output', () => {
    const source = readFileSync(configPath, 'utf8')
    expect(source).toMatch(/minify:\s*false/)
  })
})
