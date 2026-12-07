import { promises as fs } from 'node:fs'
import path from 'node:path'

const LOCK_TIMEOUT_MS = 10_000
const STALE_LOCK_MS = 15_000

export class LockTimeoutError extends Error {
  readonly code = 'INSTANCE_CONFLICT'

  constructor(message: string) {
    super(message)
    this.name = 'LockTimeoutError'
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
        await fs.unlink(lockFile).catch(() => undefined)
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      try {
        const stat = await fs.stat(lockFile)
        if (Date.now() - stat.mtimeMs > STALE_LOCK_MS) {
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
