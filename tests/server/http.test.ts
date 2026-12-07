import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createReviewServer } from '../../server/httpServer'

let directory: string
let dist: string
let docPath: string
let imagePath: string
let server: http.Server
let port: number

beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'adr-http-'))
  dist = path.join(directory, 'dist')
  await mkdir(dist)
  await writeFile(path.join(dist, 'index.html'), '<html><body>app</body></html>')
  await writeFile(path.join(dist, 'app.js'), 'console.log(1)')
  docPath = path.join(directory, 'doc.md')
  imagePath = path.join(directory, 'image.png')
  await writeFile(docPath, '# Hello\n')
  await writeFile(imagePath, Buffer.from([0x89, 0x50, 0x4e, 0x47]))

  server = createReviewServer({ version: 'test', distDir: dist })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  port = (server.address() as { port: number }).port
})

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
  await rm(directory, { recursive: true, force: true })
})

function base(): string {
  return `http://127.0.0.1:${port}`
}

describe('review server', () => {
  it('reports health', async () => {
    const response = await fetch(`${base()}/api/health`)
    expect(response.status).toBe(200)
    const payload = (await response.json()) as { ok: boolean; data: { version: string } }
    expect(payload.ok).toBe(true)
    expect(payload.data.version).toBe('test')
  })

  it('returns a markdown file', async () => {
    const response = await fetch(`${base()}/api/file?path=${encodeURIComponent(docPath)}`)
    const payload = (await response.json()) as {
      ok: boolean
      data: { text: string; displayPath: string }
    }
    expect(payload.ok).toBe(true)
    expect(payload.data.text).toBe('# Hello\n')
    expect(payload.data.displayPath).toBe('doc.md')
  })

  it('serves image bytes with the right type', async () => {
    const response = await fetch(`${base()}/api/asset?path=${encodeURIComponent(imagePath)}`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect((await response.arrayBuffer()).byteLength).toBe(4)
  })

  it('rejects unknown API routes as JSON', async () => {
    const response = await fetch(`${base()}/api/nope`)
    expect(response.status).toBe(404)
    const payload = (await response.json()) as { ok: boolean; error: { code: string } }
    expect(payload.ok).toBe(false)
    expect(payload.error.code).toBe('NOT_FOUND')
  })

  it('serves static assets and SPA fallback with a page CSP', async () => {
    const index = await fetch(`${base()}/`)
    expect(await index.text()).toContain('app')
    expect(index.headers.get('content-security-policy')).toContain(
      "script-src 'self' 'wasm-unsafe-eval'",
    )
    expect(index.headers.get('content-security-policy')).toContain(
      "frame-ancestors 'none'",
    )
    expect(index.headers.get('content-security-policy')).toContain(
      "img-src 'self' data: blob:",
    )
    const asset = await fetch(`${base()}/app.js`)
    expect(await asset.text()).toBe('console.log(1)')
    expect(asset.headers.get('content-security-policy')).toBeNull()
    const fallback = await fetch(`${base()}/some/route`)
    expect(await fallback.text()).toContain('app')
  })

  it('rejects a non-local Host header', async () => {
    const status = await new Promise<number>((resolve, reject) => {
      const request = http.request(
        {
          host: '127.0.0.1',
          port,
          path: '/api/health',
          headers: { host: 'evil.example' },
        },
        (response) => {
          response.resume()
          resolve(response.statusCode ?? 0)
        },
      )
      request.on('error', reject)
      request.end()
    })
    expect(status).toBe(403)
  })

  it('rejects a non-local Origin header', async () => {
    const status = await new Promise<number>((resolve, reject) => {
      const request = http.request(
        {
          host: '127.0.0.1',
          port,
          path: '/api/health',
          headers: { origin: 'https://evil.example' },
        },
        (response) => {
          response.resume()
          resolve(response.statusCode ?? 0)
        },
      )
      request.on('error', reject)
      request.end()
    })
    expect(status).toBe(403)

    const allowed = await new Promise<number>((resolve, reject) => {
      const request = http.request(
        {
          host: '127.0.0.1',
          port,
          path: '/api/health',
          headers: { origin: 'http://127.0.0.1:5173' },
        },
        (response) => {
          response.resume()
          resolve(response.statusCode ?? 0)
        },
      )
      request.on('error', reject)
      request.end()
    })
    expect(allowed).toBe(200)
  })
})
