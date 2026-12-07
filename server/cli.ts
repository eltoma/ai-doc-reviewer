import { execFile, spawn } from 'node:child_process'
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
import { promisify } from 'node:util'
import { DEFAULT_PORT, PORT_ATTEMPTS } from './config.js'
import { HttpError } from './errors.js'
import { readTextFile, statTarget } from './fsSafe.js'
import { createReviewServer } from './httpServer.js'
import {
  addInstance,
  ensureRegistryDirectory,
  isProcessAlive,
  pruneDeadInstances,
  readInstances,
  registryDirectory,
  registryPath,
  removeInstance,
  type Instance,
} from './instances.js'
import { LockTimeoutError, withLock } from './lock.js'

const cliPath = fileURLToPath(import.meta.url)
const packageRoot = path.resolve(path.dirname(cliPath), '..')
const execFileAsync = promisify(execFile)
const startLockPath = () => path.join(registryDirectory(), 'start.lock')
const VERSION = (
  JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8')) as {
    version: string
  }
).version

class CliError extends Error {
  readonly code: string
  readonly retryable: boolean

  constructor(code: string, message: string, retryable = false) {
    super(message)
    this.name = 'CliError'
    this.code = code
    this.retryable = retryable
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
  exited?: () => boolean,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (exited?.()) return false
    if (await isHealthy(port, expectedPid)) return true
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  return false
}

async function waitForRegistration(
  pid: number,
  timeoutMs: number,
  exited?: () => boolean,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (exited?.()) return false
    if ((await readInstances()).some((instance) => instance.pid === pid)) {
      return true
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return false
}

async function processStartTime(pid: number): Promise<string | null> {
  if (process.platform === 'win32') return null
  try {
    const { stdout } = await execFileAsync('ps', ['-p', String(pid), '-o', 'lstart='])
    const value = stdout.trim()
    return value || null
  } catch {
    return null
  }
}

/** True only when the registered PID provably belongs to our review server. */
async function canSignalInstance(instance: Instance): Promise<boolean> {
  if (await isHealthy(instance.port, instance.pid)) return true
  if (!isProcessAlive(instance.pid)) return false
  if (!instance.procStart) return false
  const current = await processStartTime(instance.pid)
  return current !== null && current === instance.procStart
}

async function stopProcess(pid: number): Promise<boolean> {
  try {
    process.kill(pid, 'SIGTERM')
  } catch {
    return !isProcessAlive(pid)
  }
  try {
    // Deliver a pending SIGTERM to a process stopped with SIGSTOP.
    process.kill(pid, 'SIGCONT')
  } catch {
    // SIGCONT is not available on every platform.
  }
  const deadline = Date.now() + 2000
  while (Date.now() < deadline) {
    if (!isProcessAlive(pid)) return true
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return !isProcessAlive(pid)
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
  let childExited = false
  child.once('exit', () => {
    childExited = true
  })
  closeSync(logFd)
  child.unref()

  const instance: Instance = {
    pid: child.pid ?? 0,
    port,
    startedAt: Date.now(),
    root: process.cwd(),
    version: VERSION,
  }

  const failed = async (retryable: boolean): Promise<never> => {
    try {
      process.kill(instance.pid, 'SIGTERM')
      process.kill(instance.pid, 'SIGCONT')
    } catch {
      // already gone
    }
    throw new CliError('SERVER_START_FAILED', '本地服务启动失败', retryable)
  }

  if (!(await waitForHealth(port, 8000, instance.pid, () => childExited))) {
    // A port race is retryable; the caller will try once more.
    return failed(true)
  }
  // The child registers itself after it starts listening. Do not report
  // success until that registration is visible, otherwise stop cannot find
  // the instance and a concurrent open could start a second one.
  if (
    !(await waitForRegistration(instance.pid, 12_000, () => childExited))
  ) {
    return failed(false)
  }
  return { instance, reused: false }
}

async function ensureServer(): Promise<{ instance: Instance; reused: boolean }> {
  return withLock(startLockPath(), startServerUnlocked)
}

async function ensureServerWithRetry(): Promise<{
  instance: Instance
  reused: boolean
}> {
  try {
    return await ensureServer()
  } catch (error) {
    // A foreign process can grab the port between findPort() and bind().
    if (error instanceof CliError && error.retryable) {
      return await ensureServer()
    }
    throw error
  }
}

async function commandOpen({ args, flags }: ParsedArgs): Promise<void> {
  if (args.length !== 1) {
    throw new CliError('INVALID_ARGS', 'open 需要且只需要一个路径')
  }
  const target = await statTarget(args[0]!)
  if (target.kind === 'file') await readTextFile(target.absolutePath)
  await ensureRegistryDirectory()
  const { instance, reused } = await ensureServerWithRetry()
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
      server.on('error', (error) => {
        console.error(`[ai-doc-reviewer] server error: ${error.message}`)
      })
      resolve()
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, '127.0.0.1')
  })
}

async function commandServe({ flags }: ParsedArgs): Promise<void> {
  await ensureRegistryDirectory()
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
  const procStart = await processStartTime(process.pid)
  if (procStart) instance.procStart = procStart

  try {
    await addInstance(instance)
  } catch (error) {
    server.close()
    throw error instanceof LockTimeoutError
      ? new CliError('INSTANCE_CONFLICT', error.message)
      : new CliError(
          'SERVER_START_FAILED',
          `实例注册失败: ${error instanceof Error ? error.message : String(error)}`,
        )
  }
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
  await ensureRegistryDirectory()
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
  await ensureRegistryDirectory()
  await withLock(startLockPath(), async () => {
    const targets = await moveInstancesToStop(args)
    const stopped: number[] = []
    const unhealthy: number[] = []
    for (const instance of targets) {
      // PIDs can be reused: only signal a process with matching health or a
      // matching OS start time. A live but unverifiable process keeps its
      // registry entry instead of being silently forgotten.
      if (await canSignalInstance(instance)) {
        if (await stopProcess(instance.pid)) {
          stopped.push(instance.pid)
          await removeInstance(instance.pid)
        } else {
          unhealthy.push(instance.pid)
        }
      } else if (isProcessAlive(instance.pid)) {
        unhealthy.push(instance.pid)
      } else {
        await removeInstance(instance.pid)
      }
    }
    const pids = stopped
    const human =
      pids.length > 0
        ? `已停止 ${pids.join(', ')}`
        : targets.length > 0 && unhealthy.length === 0
          ? '已清理失效实例'
          : '没有匹配的实例'
    await pruneDeadInstances()
    const payload = unhealthy.length > 0 ? { stopped: pids, unhealthy } : { stopped: pids }
    const message =
      unhealthy.length > 0
        ? `${human}\n无法验证实例 ${unhealthy.join(', ')} 的进程身份，已保留注册；请手动检查或终止。`
        : human
    printResult(payload, message, flags, unhealthy.length > 0 ? 1 : 0)
  })
}

async function commandRestart({ flags }: ParsedArgs): Promise<void> {
  await ensureRegistryDirectory()
  await withLock(startLockPath(), async () => {
    const instances = await readInstances()
    const blocked: number[] = []
    for (const instance of instances) {
      if (await canSignalInstance(instance)) {
        if (!(await stopProcess(instance.pid))) {
          blocked.push(instance.pid)
          continue
        }
        await removeInstance(instance.pid)
      } else if (isProcessAlive(instance.pid)) {
        blocked.push(instance.pid)
      } else {
        await removeInstance(instance.pid)
      }
    }
    if (blocked.length > 0) {
      throw new CliError(
        'INSTANCE_CONFLICT',
        `无法验证实例 ${blocked.join(', ')} 的进程身份，重启已取消`,
      )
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
    await ensureRegistryDirectory()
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
