import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { withLock } from './lock.js'

export interface Instance {
  pid: number
  port: number
  startedAt: number
  root: string
  version: string
  /** OS start time, used to prove a PID still belongs to our process. */
  procStart?: string
}

export function registryDirectory(): string {
  if (process.env.AI_DOC_REVIEWER_REGISTRY_DIR) {
    return path.resolve(process.env.AI_DOC_REVIEWER_REGISTRY_DIR)
  }
  const uid = typeof process.getuid === 'function' ? process.getuid() : 'user'
  return path.join(os.tmpdir(), `ai-doc-reviewer-${uid}`)
}

export function registryPath(): string {
  return path.join(registryDirectory(), 'instances.json')
}

export async function ensureRegistryDirectory(): Promise<void> {
  const directory = registryDirectory()
  await fs.mkdir(directory, { recursive: true, mode: 0o700 })
  const stat = await fs.lstat(directory)
  if (!stat.isDirectory()) {
    throw new Error('实例注册目录不是目录')
  }
  if (
    typeof process.getuid === 'function' &&
    stat.uid !== process.getuid()
  ) {
    throw new Error('实例注册目录不属于当前用户')
  }
  if ((stat.mode & 0o077) !== 0) {
    await fs.chmod(directory, 0o700)
    const updated = await fs.stat(directory)
    if ((updated.mode & 0o077) !== 0) {
      throw new Error('实例注册目录权限不安全')
    }
  }
}

export function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function isInstance(value: unknown): value is Instance {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.pid === 'number' &&
    typeof item.port === 'number' &&
    typeof item.startedAt === 'number' &&
    typeof item.root === 'string' &&
    typeof item.version === 'string' &&
    (item.procStart === undefined || typeof item.procStart === 'string')
  )
}

async function readAllInstances(): Promise<Instance[]> {
  let raw: string
  try {
    raw = await fs.readFile(registryPath(), 'utf8')
  } catch {
    return []
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  return parsed.filter(isInstance)
}

export async function readInstances(): Promise<Instance[]> {
  // Pure read: pruning here would race with add/remove, which do their
  // read-modify-write under the registry lock.
  return (await readAllInstances()).filter((instance) => isProcessAlive(instance.pid))
}

export async function pruneDeadInstances(): Promise<void> {
  await ensureRegistryDirectory()
  await withLock(path.join(registryDirectory(), 'registry.lock'), async () => {
    const all = await readAllInstances()
    const live = all.filter((instance) => isProcessAlive(instance.pid))
    if (live.length !== all.length) await writeInstances(live)
  })
}

export async function writeInstances(instances: Instance[]): Promise<void> {
  await ensureRegistryDirectory()
  const target = registryPath()
  const temp = `${target}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(temp, JSON.stringify(instances, null, 2), { mode: 0o600 })
  try {
    await fs.rename(temp, target)
  } catch (error) {
    await fs.unlink(temp).catch(() => undefined)
    throw error
  }
  await fs.chmod(target, 0o600).catch(() => undefined)
}

export async function addInstance(instance: Instance): Promise<void> {
  await ensureRegistryDirectory()
  await withLock(path.join(registryDirectory(), 'registry.lock'), async () => {
    const current = await readInstances()
    await writeInstances([
      ...current.filter((item) => item.pid !== instance.pid),
      instance,
    ])
  })
}

export async function removeInstance(pid: number): Promise<void> {
  await ensureRegistryDirectory()
  await withLock(path.join(registryDirectory(), 'registry.lock'), async () => {
    const current = await readInstances()
    await writeInstances(current.filter((item) => item.pid !== pid))
  })
}
