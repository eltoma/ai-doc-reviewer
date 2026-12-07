import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export interface RunningServer {
  url: string
  stop: () => Promise<void>
}

export async function startServer(): Promise<RunningServer> {
  const registry = await mkdtemp(path.join(os.tmpdir(), 'adr-server-e2e-'))
  const child = spawn(
    process.execPath,
    [path.resolve('bin/ai-doc-reviewer.js'), 'serve', '--json'],
    {
      cwd: process.cwd(),
      env: { ...process.env, AI_DOC_REVIEWER_REGISTRY_DIR: registry },
    },
  )

  try {
    const payload = await new Promise<{ ok: boolean; data: { url: string } }>(
      (resolve, reject) => {
        let buffer = ''
        const timeout = setTimeout(
          () => reject(new Error('server start timeout')),
          15000,
        )
        child.stdout.on('data', (chunk: Buffer) => {
          buffer += chunk.toString()
          const line = buffer.split('\n')[0]
          if (!line) return
          try {
            const parsed = JSON.parse(line) as {
              ok: boolean
              data: { url: string }
            }
            clearTimeout(timeout)
            resolve(parsed)
          } catch {
            // wait for the complete line
          }
        })
        child.stderr.on('data', (chunk: Buffer) => {
          clearTimeout(timeout)
          reject(new Error(chunk.toString()))
        })
        child.once('exit', (code) => {
          clearTimeout(timeout)
          reject(new Error(`server exited with code ${code}`))
        })
      },
    )

    if (!payload.ok) throw new Error('server failed to start')

    return {
      url: payload.data.url,
      stop: async () => {
        child.kill('SIGTERM')
        await new Promise((resolve) => setTimeout(resolve, 300))
        await rm(registry, { recursive: true, force: true })
      },
    }
  } catch (error) {
    child.kill('SIGTERM')
    await rm(registry, { recursive: true, force: true })
    throw error
  }
}
