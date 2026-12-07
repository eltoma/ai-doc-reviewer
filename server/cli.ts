import { spawn } from 'node:child_process'
import {
  closeSync,
  constants as fsConstants,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
} from 'node:fs'
import { promises as fs } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_PORT, PORT_ATTEMPTS } from './config.js'
import { HttpError } from './errors.js'
import { readTextFile, statTarget } from './fsSafe.js'
import { createReviewServer } from './httpServer.js'
import {
  addInstance,
  readInstances,
  registryDirectory,
  registryPath,
  removeInstance,
  type Instance,
} from './instances.js'
import { withLock } from './lock.js'

const cliPath = fileURLToPath(import.meta.url)
const packageRoot = path.resolve(path.dirname(cliPath), '..')
const startLockPath = () => path.join(registryDirectory(), 'start.lock')
const VERSION = (
  JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8')) as {
    version: string
  }
).version

class CliError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'CliError'
    this.code = code
  }
}

interface ParsedArgs {
  command: string
  args: string[]
  flags: Map<string, string | boolean>
}

function parseArgs(argv: string[]): ParsedArgs {
  const command = argv[0] ?? 'help'
  const args: string[] = []
  const flags = new Map<string, string | boolean>()

  for (let index = 1; index < argv.length; index += 1) {
    const argument = argv[index]!
    if (argument === '--json' || argument === '--no-open') {
      flags.set(argument.slice(2), true)
    } else if (argument === '--port') {
      const value = argv[index + 1]
      if (!value) throw new CliError('INVALID_ARGS', '--port 缺少值')
      flags.set('port', value)
      index += 1
    } else if (argument.startsWith('--')) {
      throw new CliError('INVALID_ARGS', `未知参数 ${argument}`)
    } else {
      args.push(argument)
    }
  }

  return { command, args, flags }
}

function parsePort(value: string): number {
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new CliError('INVALID_ARGS', '端口必须在 1–65535 之间')
  }
  return port
}

function printResult(
  data: unknown,
  human: string,
  flags: Map<string, string | boolean>,
  exitCode = 0,
): void {
  if (flags.get('json')) console.log(JSON.stringify({ ok: true, data }))
  else console.log(human)
  process.exitCode = exitCode
}

function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => {
      server.close(() => resolve(true))
    })
    server.listen(port, '127.0.0.1')
  })
}

async function findPort(start: number): Promise<number> {
  for (let attempt = 0; attempt < PORT_ATTEMPTS; attempt += 1) {
    const port = start + attempt
    if (await isPortFree(port)) return port
  }
  throw new CliError('SERVER_START_FAILED', '没有可用端口')
}

async function isHealthy(port: number, expectedPid?: number): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
      signal: AbortSignal.timeout(500),
    })
    if (!response.ok) return false
    const payload = (await response.json()) as {
      ok?: boolean
      data?: { pid?: number }
    }
    if (payload.ok !== true) return false
    return expectedPid === undefined || payload.data?.pid === expectedPid
  } catch {
    return false
  }
}

async function waitForHealth(
  port: number,
  timeoutMs: number,
  expectedPid?: number,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await isHealthy(port, expectedPid)) return true
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  return false
}

function openBrowser(url: string): void {
  const platform = process.platform
  const command = platform === 'darwin' ? 'open' : platform === 'win32' ? 'cmd' : 'xdg-open'
  const args = platform === 'win32' ? ['/c', 'start', '', url] : [url]
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' })
    child.on('error', () => undefined)
    child.unref()
  } catch {
    // browser opening is best-effort
  }
}

async function startServerUnlocked(): Promise<{
  instance: Instance
  reused: boolean
}> {
  for (const instance of await readInstances()) {
    if (await isHealthy(instance.port, instance.pid)) {
      return { instance, reused: true }
    }
  }

  const port = await findPort(DEFAULT_PORT)
  mkdirSync(path.dirname(registryPath()), { recursive: true, mode: 0o700 })
  const logFd = openSync(path.join(path.dirname(registryPath()), 'server.log'), 'a', 0o600)
  const child = spawn(
    process.execPath,
    [cliPath, 'serve', '--port', String(port)],
    {
      detached: true,
      stdio: ['ignore', logFd, logFd],
      cwd: process.cwd(),
      env: process.env,
    },
  )
  child.on('error', () => undefined)
  closeSync(logFd)
  child.unref()

  const instance: Instance = {
    pid: child.pid ?? 0,
    port,
    startedAt: Date.now(),
    root: process.cwd(),
    version: VERSION,
  }
  if (!(await waitForHealth(port, 8000, instance.pid))) {
    throw new CliError('SERVER_START_FAILED', '本地服务启动失败')
  }
  return { instance, reused: false }
}

async function ensureServer(): Promise<{ instance: Instance; reused: boolean }> {
  return withLock(startLockPath(), startServerUnlocked)
}

async function commandOpen({ args, flags }: ParsedArgs): Promise<void> {
  if (args.length !== 1) {
    throw new CliError('INVALID_ARGS', 'open 需要且只需要一个路径')
  }
  const target = await statTarget(args[0]!)
  if (target.kind === 'file') await readTextFile(target.absolutePath)
  const { instance, reused } = await ensureServer()
  const key = target.kind === 'directory' ? 'dir' : 'path'
  const url = `http://127.0.0.1:${instance.port}/?${key}=${encodeURIComponent(target.absolutePath)}`
  if (!flags.get('no-open')) openBrowser(url)
  printResult(
    { url, reused, pid: instance.pid },
    `已打开 ${url}`,
    flags,
  )
}

function listenServer(
  server: ReturnType<typeof createReviewServer>,
  port: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => {
      server.off('listening', onListening)
      reject(error)
    }
    const onListening = () => {
      server.off('error', onError)
      resolve()
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, '127.0.0.1')
  })
}

async function commandServe({ flags }: ParsedArgs): Promise<void> {
  const explicitPort = flags.has('port')
    ? parsePort(String(flags.get('port')))
    : null
  const attempts = explicitPort !== null ? 1 : PORT_ATTEMPTS
  let server: ReturnType<typeof createReviewServer> | null = null
  let port = explicitPort ?? DEFAULT_PORT

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const candidate = explicitPort ?? DEFAULT_PORT + attempt
    const candidateServer = createReviewServer({ version: VERSION })
    try {
      await listenServer(candidateServer, candidate)
      server = candidateServer
      port = candidate
      break
    } catch (error) {
      candidateServer.close()
      if (
        explicitPort !== null ||
        (error as NodeJS.ErrnoException).code !== 'EADDRINUSE'
      ) {
        break
      }
    }
  }

  if (!server) {
    throw new CliError('SERVER_START_FAILED', `端口 ${port} 不可用`)
  }

  const instance: Instance = {
    pid: process.pid,
    port,
    startedAt: Date.now(),
    root: process.cwd(),
    version: VERSION,
  }
  await addInstance(instance)
  const url = `http://127.0.0.1:${port}/`
  printResult(
    { url, pid: process.pid, port },
    `服务已启动: ${url}`,
    flags,
  )

  const shutdown = async () => {
    await removeInstance(process.pid).catch(() => undefined)
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 1000).unref()
  }
  process.on('SIGINT', () => void shutdown())
  process.on('SIGTERM', () => void shutdown())
}

async function commandStatus({ flags }: ParsedArgs): Promise<void> {
  const instances = await readInstances()
  const rows = []
  for (const instance of instances) {
    rows.push({
      data: {
        pid: instance.pid,
        port: instance.port,
        startedAt: instance.startedAt,
        root: instance.root,
      },
      healthy: await isHealthy(instance.port, instance.pid),
    })
  }
  const human =
    rows.length === 0
      ? '没有运行中的实例'
      : rows
          .map(
            (row) =>
              `${row.data.pid}  http://127.0.0.1:${row.data.port}/  ${row.healthy ? 'ok' : 'unhealthy'}`,
          )
          .join('\n')
  printResult(rows.map((row) => row.data), human, flags)
}

async function moveInstancesToStop(args: string[]): Promise<Instance[]> {
  const instances = await readInstances()
  if (args.length === 0 || args[0] === 'all') return instances
  const pid = Number(args[0])
  if (!Number.isInteger(pid)) throw new CliError('INVALID_ARGS', 'stop 需要 pid 或 all')
  return instances.filter((instance) => instance.pid === pid)
}

async function commandStop({ args, flags }: ParsedArgs): Promise<void> {
  await withLock(startLockPath(), async () => {
    const targets = await moveInstancesToStop(args)
    const stopped: number[] = []
    for (const instance of targets) {
      // PIDs can be reused: only signal a process that still serves our health
      // endpoint with the registered PID.
      if (await isHealthy(instance.port, instance.pid)) {
        try {
          process.kill(instance.pid, 'SIGTERM')
          stopped.push(instance.pid)
        } catch {
          // already gone
        }
      }
      await removeInstance(instance.pid)
    }
    const pids = stopped
    const human =
      pids.length > 0
        ? `已停止 ${pids.join(', ')}`
        : targets.length > 0
          ? '已清理失效实例'
          : '没有匹配的实例'
    printResult({ stopped: pids }, human, flags)
  })
}

async function commandRestart({ flags }: ParsedArgs): Promise<void> {
  await withLock(startLockPath(), async () => {
    const instances = await readInstances()
    for (const instance of instances) {
      if (await isHealthy(instance.port, instance.pid)) {
        try {
          process.kill(instance.pid, 'SIGTERM')
        } catch {
          // already gone
        }
      }
      await removeInstance(instance.pid)
    }
    const { instance } = await startServerUnlocked()
    const url = `http://127.0.0.1:${instance.port}/`
    printResult({ url, pid: instance.pid }, `服务已重启: ${url}`, flags)
  })
}

async function commandDoctor({ flags }: ParsedArgs): Promise<void> {
  const [major, minor] = process.versions.node.split('.').map(Number)
  const nodeOk = (major ?? 0) > 22 || ((major ?? 0) === 22 && (minor ?? 0) >= 13)
  const distOk = existsSync(path.join(packageRoot, 'dist', 'index.html'))

  let registryOk = true
  try {
    await fs.mkdir(path.dirname(registryPath()), { recursive: true, mode: 0o700 })
    await fs.access(path.dirname(registryPath()), fsConstants.W_OK)
  } catch {
    registryOk = false
  }

  const freePort = await findPort(DEFAULT_PORT).catch(() => null)
  const checks = [
    {
      name: 'node',
      ok: nodeOk,
      detail: `${process.version} (需要 >= 22.13)`,
    },
    { name: 'dist', ok: distOk, detail: 'dist/index.html' },
    { name: 'registry', ok: registryOk, detail: registryPath() },
    {
      name: 'port',
      ok: freePort !== null,
      detail: freePort === null ? `${DEFAULT_PORT} 起 10 个端口均不可用` : `将使用 ${freePort}`,
    },
  ]
  const ok = checks.every((check) => check.ok)
  const human = checks
    .map((check) => `${check.ok ? '✓' : '✗'} ${check.name}: ${check.detail}`)
    .join('\n')
  printResult(checks, human, flags, ok ? 0 : 1)
}

function printHelp(): void {
  console.log(`ai-doc-reviewer ${VERSION}

用法:
  ai-doc-reviewer open <path> [--json] [--no-open]
  ai-doc-reviewer serve [--port <n>] [--json]
  ai-doc-reviewer status [--json]
  ai-doc-reviewer stop [pid|all] [--json]
  ai-doc-reviewer restart [--json]
  ai-doc-reviewer doctor [--json]
  ai-doc-reviewer --version
`)
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]!) === path.resolve(cliPath)

if (isDirectRun) {
  void run(process.argv.slice(2))
}

export async function run(argv: string[]): Promise<void> {
  const wantsJson = argv.includes('--json')
  try {
    const parsed = parseArgs(argv)
    switch (parsed.command) {
      case 'open':
        await commandOpen(parsed)
        break
      case 'serve':
        await commandServe(parsed)
        break
      case 'status':
        await commandStatus(parsed)
        break
      case 'stop':
        await commandStop(parsed)
        break
      case 'restart':
        await commandRestart(parsed)
        break
      case 'doctor':
        await commandDoctor(parsed)
        break
      case '--version':
      case 'version':
        console.log(VERSION)
        break
      case 'help':
      case '--help':
        printHelp()
        break
      default:
        throw new CliError('INVALID_ARGS', `未知命令 ${parsed.command}`)
    }
  } catch (error) {
    const code =
      error instanceof CliError
        ? error.code
        : error instanceof HttpError
          ? error.code
          : (error as { code?: unknown })?.code === 'INSTANCE_CONFLICT'
            ? 'INSTANCE_CONFLICT'
            : 'INTERNAL_ERROR'
    const message = error instanceof Error ? error.message : String(error)
    if (wantsJson) {
      console.log(JSON.stringify({ ok: false, error: { code, message } }))
    } else {
      console.error(`错误: ${message}`)
    }
    process.exitCode = 1
  }
}
