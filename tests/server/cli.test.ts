import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const execFileAsync = promisify(execFile)
const cli = path.resolve('bin/ai-doc-reviewer.js')

let directory: string
let documentPath: string
let registryDirectory: string

function env(): NodeJS.ProcessEnv {
  return { ...process.env, AI_DOC_REVIEWER_REGISTRY_DIR: registryDirectory }
}

async function runCli(
  args: string[],
  overrides: NodeJS.ProcessEnv = {},
): Promise<{
  exitCode: number
  payload: {
    ok?: boolean
    data?: Record<string, unknown> & {
      stopped?: number[]
      unhealthy?: number[]
    }
    error?: { code?: string }
  }
}> {
  try {
    const { stdout } = await execFileAsync(process.execPath, [cli, ...args], {
      cwd: process.cwd(),
      env: { ...env(), ...overrides },
    })
    return { exitCode: 0, payload: JSON.parse(stdout) }
  } catch (error) {
    const failure = error as { stdout?: string; code?: number }
    return {
      exitCode: failure.code ?? 1,
      payload: JSON.parse(failure.stdout ?? '{}'),
    }
  }
}

beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'adr-cli-'))
  documentPath = path.join(directory, 'doc.md')
  registryDirectory = path.join(directory, 'registry')
  await writeFile(documentPath, '# CLI Doc\n')
})

afterAll(async () => {
  try {
    await execFileAsync(process.execPath, [cli, 'stop', 'all', '--json'], {
      cwd: process.cwd(),
      env: env(),
    })
  } catch {
    // best effort
  }
  await rm(directory, { recursive: true, force: true })
})

describe('cli', { timeout: 20_000 }, () => {
  it('opens a document and returns a JSON envelope', async () => {
    const { stdout } = await execFileAsync(
      process.execPath,
      [cli, 'open', documentPath, '--json', '--no-open'],
      { cwd: process.cwd(), env: env() },
    )
    const payload = JSON.parse(stdout) as {
      ok: boolean
      data: { url: string; pid: number; reused: boolean }
    }
    expect(payload.ok).toBe(true)
    expect(payload.data.url).toContain('http://127.0.0.1:')
    expect(payload.data.reused).toBe(false)

    const health = await fetch(`${payload.data.url.replace(/\?.*$/, '')}api/health`)
    expect(health.status).toBe(200)

    const fileUrl = `${payload.data.url.replace(/\?.*$/, '')}api/file?path=${encodeURIComponent(documentPath)}`
    const filePayload = (await (await fetch(fileUrl)).json()) as {
      ok: boolean
      data: { text: string }
    }
    expect(filePayload.ok).toBe(true)
    expect(filePayload.data.text).toBe('# CLI Doc\n')

    const stopped = await execFileAsync(
      process.execPath,
      [cli, 'stop', String(payload.data.pid), '--json'],
      { cwd: process.cwd(), env: env() },
    )
    const stopPayload = JSON.parse(stopped.stdout) as { ok: boolean; data: { stopped: number[] } }
    expect(stopPayload.ok).toBe(true)
    expect(stopPayload.data.stopped).toContain(payload.data.pid)
  })

  it('returns stable file error codes', async () => {
    const missing = path.join(directory, 'missing.md')
    const notMarkdown = path.join(directory, 'script.sh')
    const tooLarge = path.join(directory, 'big.md')
    const notUtf8 = path.join(directory, 'bad.md')
    await writeFile(notMarkdown, '#!/bin/sh\necho hi\n')
    await writeFile(tooLarge, Buffer.alloc(8 * 1024 * 1024 + 1))
    await writeFile(notUtf8, Buffer.from([0xff, 0xfe, 0x00]))

    const cases: Array<[string, string]> = [
      [missing, 'FILE_NOT_FOUND'],
      [notMarkdown, 'NOT_MARKDOWN'],
      [tooLarge, 'TOO_LARGE'],
      [notUtf8, 'NOT_UTF8'],
    ]
    for (const [target, expected] of cases) {
      const result = await runCli(['open', target, '--json', '--no-open'])
      expect(result.exitCode).toBe(1)
      expect(result.payload.ok).toBe(false)
      expect(result.payload.error?.code).toBe(expected)
    }
  })

  it('serializes concurrent open calls onto one instance', async () => {
    const [first, second] = await Promise.all([
      runCli(['open', documentPath, '--json', '--no-open']),
      runCli(['open', documentPath, '--json', '--no-open']),
    ])
    expect(first.payload.ok).toBe(true)
    expect(second.payload.ok).toBe(true)
    expect(first.payload.data?.pid).toBe(second.payload.data?.pid)
    expect(first.payload.data?.url).toBe(second.payload.data?.url)

    const stopped = await runCli(['stop', 'all', '--json'])
    expect(stopped.payload.ok).toBe(true)
  })

  it('reports status and restarts a live instance', async () => {
    const opened = JSON.parse(
      (
        await execFileAsync(
          process.execPath,
          [cli, 'open', documentPath, '--json', '--no-open'],
          { cwd: process.cwd(), env: env() },
        )
      ).stdout,
    ) as { ok: boolean; data: { pid: number; url: string } }
    expect(opened.ok).toBe(true)

    const status = JSON.parse(
      (
        await execFileAsync(process.execPath, [cli, 'status', '--json'], {
          cwd: process.cwd(),
          env: env(),
        })
      ).stdout,
    ) as {
      ok: boolean
      data: Array<{ pid: number; port: number; startedAt: number; root: string }>
    }
    expect(status.ok).toBe(true)
    expect(Array.isArray(status.data)).toBe(true)
    expect(
      status.data.some(
        (instance) =>
          instance.pid === opened.data.pid &&
          instance.port === Number(new URL(opened.data.url).port),
      ),
    ).toBe(true)

    const restarted = JSON.parse(
      (
        await execFileAsync(process.execPath, [cli, 'restart', '--json'], {
          cwd: process.cwd(),
          env: env(),
        })
      ).stdout,
    ) as { ok: boolean; data: { pid: number; url: string } }
    expect(restarted.ok).toBe(true)
    expect(restarted.data.pid).not.toBe(opened.data.pid)

    await execFileAsync(process.execPath, [cli, 'stop', 'all', '--json'], {
      cwd: process.cwd(),
      env: env(),
    })
  })

  it('opens a directory and lists its entries', async () => {
    const notes = path.join(directory, 'notes')
    await mkdir(notes)
    await writeFile(path.join(notes, 'a.md'), '# A\n')

    const { stdout } = await execFileAsync(
      process.execPath,
      [cli, 'open', notes, '--json', '--no-open'],
      { cwd: process.cwd(), env: env() },
    )
    const payload = JSON.parse(stdout) as {
      ok: boolean
      data: { url: string; pid: number }
    }
    expect(payload.ok).toBe(true)
    expect(payload.data.url).toContain('?dir=')

    const listing = (await (
      await fetch(
        `${payload.data.url.replace(/\?.*$/, '')}api/dir?path=${encodeURIComponent(notes)}`,
      )
    ).json()) as {
      ok: boolean
      data: { entries: Array<{ name: string }> }
    }
    expect(listing.ok).toBe(true)
    expect(listing.data.entries.some((entry) => entry.name === 'a.md')).toBe(true)

    await execFileAsync(
      process.execPath,
      [cli, 'stop', String(payload.data.pid), '--json'],
      { cwd: process.cwd(), env: env() },
    )
  })

  it('runs doctor checks', async () => {
    const { stdout } = await execFileAsync(
      process.execPath,
      [cli, 'doctor', '--json'],
      { cwd: process.cwd(), env: env() },
    )
    const payload = JSON.parse(stdout) as {
      ok: boolean
      data: Array<{ name: string; ok: boolean }>
    }
    expect(payload.ok).toBe(true)
    expect(payload.data.map((check) => check.name)).toEqual([
      'node',
      'dist',
      'registry',
      'port',
    ])
  })

  it('never signals an unrelated live PID from a stale registry', async () => {
    await writeFile(
      path.join(registryDirectory, 'instances.json'),
      JSON.stringify([
        {
          pid: process.pid,
          port: 1,
          startedAt: Date.now(),
          root: process.cwd(),
          version: 'stale',
        },
      ]),
    )

    const result = await runCli(['stop', String(process.pid), '--json'])
    expect(result.payload.ok).toBe(true)
    expect(result.payload.data?.stopped).toEqual([])
    expect(result.payload.data?.unhealthy).toEqual([process.pid])
    expect(result.exitCode).toBe(1)

    // The live-but-unverifiable entry is kept rather than silently forgotten.
    const registry = JSON.parse(
      await readFile(path.join(registryDirectory, 'instances.json'), 'utf8'),
    ) as Array<{ pid: number }>
    expect(registry.map((entry) => entry.pid)).toEqual([process.pid])
    await writeFile(path.join(registryDirectory, 'instances.json'), '[]')
  })

  it('fails open instead of orphaning a server when registration fails', async () => {
    const brokenRegistry = path.join(directory, 'broken-registry')
    await mkdir(path.join(brokenRegistry, 'instances.json'), { recursive: true })

    const result = await runCli(['open', documentPath, '--json', '--no-open'], {
      AI_DOC_REVIEWER_REGISTRY_DIR: brokenRegistry,
    })
    expect(result.exitCode).toBe(1)
    expect(result.payload.ok).toBe(false)
    expect(result.payload.error?.code).toBe('SERVER_START_FAILED')

    const status = await runCli(['status', '--json'], {
      AI_DOC_REVIEWER_REGISTRY_DIR: brokenRegistry,
    })
    expect(status.payload.data).toEqual([])
  })

  it('reports invalid arguments as a stable error code', async () => {
    await expect(
      execFileAsync(process.execPath, [cli, 'open', '--json'], {
        cwd: process.cwd(),
        env: env(),
      }),
    ).rejects.toMatchObject({
      stdout: expect.stringContaining('"code":"INVALID_ARGS"'),
    })
  })
})
