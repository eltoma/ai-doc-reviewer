import { promises as fs } from 'node:fs'
import path from 'node:path'

const LOCK_TIMEOUT_MS = 10_000
const LOCK_STALE_MS = 120_000

export class LockTimeoutError extends Error {
  readonly code = 'INSTANCE_CONFLICT'

  constructor(message: string) {
    super(message)
    this.name = 'LockTimeoutError'
  }
}

async function holderIsAlive(lockFile: string): Promise<boolean> {
  let raw: string
  try {
    raw = await fs.readFile(lockFile, 'utf8')
  } catch {
    return false
  }
  const pid = Number(raw.trim())
  if (!Number.isInteger(pid) || pid <= 0) {
    // An empty/partially written lock is likely being created right now.
    return true
  }
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function acquire(lockFile: string): Promise<() => Promise<void>> {
  const startedAt = Date.now()

  while (true) {
    try {
      const handle = await fs.open(lockFile, 'wx', 0o600)
      await handle.writeFile(String(process.pid))
      await handle.close()
      return async () => {
        // Only remove the lock if it is still ours; a stale steal may have
        // installed a new holder.
        try {
          const raw = await fs.readFile(lockFile, 'utf8')
          if (Number(raw.trim()) === process.pid) await fs.unlink(lockFile)
        } catch {
          // best effort
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      const alive = await holderIsAlive(lockFile)
      try {
        const stat = await fs.stat(lockFile)
        if (!alive || Date.now() - stat.mtimeMs > LOCK_STALE_MS) {
          await fs.unlink(lockFile).catch(() => undefined)
          continue
        }
      } catch {
        // lock disappeared; retry immediately
      }
    }

    if (Date.now() - startedAt > LOCK_TIMEOUT_MS) {
      throw new LockTimeoutError('另一个实例正在启动，请稍后重试')
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

export async function withLock<T>(
  lockFile: string,
  task: () => Promise<T>,
): Promise<T> {
  await fs.mkdir(path.dirname(lockFile), { recursive: true, mode: 0o700 })
  const release = await acquire(lockFile)
  try {
    return await task()
  } finally {
    await release()
  }
}
