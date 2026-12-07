import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export interface Instance {
  pid: number
  port: number
  startedAt: number
  root: string
  version: string
}

function registryDirectory(): string {
  if (process.env.AI_DOC_REVIEWER_REGISTRY_DIR) {
    return path.resolve(process.env.AI_DOC_REVIEWER_REGISTRY_DIR)
  }
  const uid = typeof process.getuid === 'function' ? process.getuid() : 'user'
  return path.join(os.tmpdir(), `ai-doc-reviewer-${uid}`)
}

export function registryPath(): string {
  return path.join(registryDirectory(), 'instances.json')
}

async function ensureRegistryDirectory(): Promise<void> {
  await fs.mkdir(registryDirectory(), { recursive: true, mode: 0o700 })
  await fs.chmod(registryDirectory(), 0o700).catch(() => undefined)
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
    typeof item.version === 'string'
  )
}

export async function readInstances(): Promise<Instance[]> {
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

  const all = parsed.filter(isInstance)
  const live = all.filter((instance) => isProcessAlive(instance.pid))
  if (live.length !== all.length) await writeInstances(live)
  return live
}

export async function writeInstances(instances: Instance[]): Promise<void> {
  await ensureRegistryDirectory()
  const target = registryPath()
  const temp = `${target}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(temp, JSON.stringify(instances, null, 2), { mode: 0o600 })
  await fs.rename(temp, target)
  await fs.chmod(target, 0o600).catch(() => undefined)
}

export async function addInstance(instance: Instance): Promise<void> {
  const current = await readInstances()
  await writeInstances([
    ...current.filter((item) => item.pid !== instance.pid),
    instance,
  ])
}

export async function removeInstance(pid: number): Promise<void> {
  const current = await readInstances()
  await writeInstances(current.filter((item) => item.pid !== pid))
}
