import { promises as fs } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MIME_TYPES } from './config.js'
import { HttpError } from './errors.js'
import { listDirectory, readAsset, readTextFile } from './fsSafe.js'

export interface ServerOptions {
  version: string
  distDir?: string
  startedAt?: number
}

function sendJson(
  response: http.ServerResponse,
  status: number,
  payload: unknown,
): void {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  response.end(JSON.stringify(payload))
}

function isAllowedHost(hostHeader: string | undefined): boolean {
  const host = (hostHeader ?? '').replace(/:\d+$/, '')
  return host === '' || host === '127.0.0.1' || host === 'localhost' || host === '[::1]'
}

async function serveStatic(
  distDir: string,
  pathname: string,
  response: http.ServerResponse,
): Promise<void> {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    throw new HttpError(400, 'INVALID_ARGS', '非法路径')
  }
  if (decoded.includes('..') || decoded.includes('\0')) {
    throw new HttpError(400, 'INVALID_ARGS', '非法路径')
  }

  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '')
  const target = path.resolve(distDir, relative)
  if (!target.startsWith(distDir + path.sep)) {
    throw new HttpError(403, 'FORBIDDEN', '非法路径')
  }

  let filePath = target
  let exists = true
  try {
    const stat = await fs.stat(filePath)
    if (!stat.isFile()) exists = false
  } catch {
    exists = false
  }

  if (!exists) {
    if (path.extname(relative) !== '') {
      throw new HttpError(404, 'NOT_FOUND', '资源不存在')
    }
    filePath = path.join(distDir, 'index.html')
  }

  let buffer: Buffer
  try {
    buffer = await fs.readFile(filePath)
  } catch {
    throw new HttpError(500, 'SERVER_START_FAILED', '前端构建产物缺失，请先运行 npm run build')
  }

  const extension = path.extname(filePath).toLowerCase()
  response.writeHead(200, {
    'content-type': MIME_TYPES[extension] ?? 'application/octet-stream',
    'cache-control': extension === '.html' ? 'no-store' : 'public, max-age=3600',
    'x-content-type-options': 'nosniff',
  })
  response.end(buffer)
}

export function createReviewServer(options: ServerOptions): http.Server {
  const distDir =
    options.distDir ??
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
  const startedAt = options.startedAt ?? Date.now()

  return http.createServer(async (request, response) => {
    try {
      if (!isAllowedHost(request.headers.host)) {
        throw new HttpError(403, 'FORBIDDEN', '仅允许本机访问')
      }
      if (request.method !== 'GET') {
        throw new HttpError(405, 'METHOD_NOT_ALLOWED', '仅支持 GET')
      }

      const url = new URL(request.url ?? '/', 'http://127.0.0.1')

      if (url.pathname === '/api/health') {
        sendJson(response, 200, {
          ok: true,
          data: {
            version: options.version,
            pid: process.pid,
            startedAt,
          },
        })
        return
      }

      if (url.pathname === '/api/file') {
        const file = await readTextFile(url.searchParams.get('path') ?? '')
        sendJson(response, 200, { ok: true, data: file })
        return
      }

      if (url.pathname === '/api/asset') {
        const asset = await readAsset(url.searchParams.get('path') ?? '')
        response.writeHead(200, {
          'content-type': asset.contentType,
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          ...(asset.contentType === 'image/svg+xml'
            ? { 'content-security-policy': "script-src 'none'" }
            : {}),
        })
        response.end(asset.buffer)
        return
      }

      if (url.pathname === '/api/dir') {
        const listing = await listDirectory(url.searchParams.get('path') ?? '')
        sendJson(response, 200, { ok: true, data: listing })
        return
      }

      if (url.pathname.startsWith('/api/')) {
        throw new HttpError(404, 'NOT_FOUND', '未知接口')
      }

      await serveStatic(distDir, url.pathname, response)
    } catch (error) {
      if (error instanceof HttpError) {
        sendJson(response, error.status, {
          ok: false,
          error: { code: error.code, message: error.message },
        })
        return
      }
      sendJson(response, 500, {
        ok: false,
        error: { code: 'INTERNAL_ERROR', message: '服务内部错误' },
      })
    }
  })
}
