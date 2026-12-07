import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  IMAGE_TYPES,
  MAX_DIRECTORY_ENTRIES,
  MAX_FILE_BYTES,
  TEXT_EXTENSIONS,
} from './config.js'
import { HttpError } from './errors.js'

export interface TextFile {
  absolutePath: string
  displayPath: string
  name: string
  text: string
}

export interface AssetFile {
  absolutePath: string
  name: string
  contentType: string
  buffer: Buffer
}

export interface DirectoryEntry {
  name: string
  path: string
  kind: 'file' | 'directory'
}

export interface DirectoryListing {
  absolutePath: string
  displayPath: string
  entries: DirectoryEntry[]
}

export interface TargetInfo {
  absolutePath: string
  displayPath: string
  kind: 'file' | 'directory'
}

function displayPath(absolutePath: string, cwd: string): string {
  const relative = path.relative(cwd, absolutePath)
  if (relative === '') return '.'
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return path.basename(absolutePath)
  }
  return relative
}

async function resolveReal(input: string): Promise<string> {
  if (!input) throw new HttpError(400, 'INVALID_ARGS', '缺少路径')
  try {
    return await fs.realpath(path.resolve(input))
  } catch {
    throw new HttpError(404, 'FILE_NOT_FOUND', '文件不存在')
  }
}

async function resolveRealCwd(cwd: string): Promise<string> {
  try {
    return await fs.realpath(cwd)
  } catch {
    return path.resolve(cwd)
  }
}

async function assertFileSize(absolutePath: string): Promise<number> {
  const stat = await fs.stat(absolutePath)
  if (!stat.isFile()) throw new HttpError(400, 'INVALID_ARGS', '不是文件')
  if (stat.size > MAX_FILE_BYTES) {
    throw new HttpError(413, 'TOO_LARGE', '文件超过 8MB')
  }
  return stat.size
}

export async function statTarget(input: string, cwd = process.cwd()): Promise<TargetInfo> {
  const absolutePath = await resolveReal(input)
  const realCwd = await resolveRealCwd(cwd)
  const stat = await fs.stat(absolutePath)
  return {
    absolutePath,
    displayPath: displayPath(absolutePath, realCwd),
    kind: stat.isDirectory() ? 'directory' : 'file',
  }
}

export async function readTextFile(input: string, cwd = process.cwd()): Promise<TextFile> {
  const absolutePath = await resolveReal(input)
  const realCwd = await resolveRealCwd(cwd)
  const extension = path.extname(absolutePath).toLowerCase()
  if (!TEXT_EXTENSIONS.has(extension)) {
    throw new HttpError(400, 'NOT_MARKDOWN', '仅支持 Markdown / 文本文件')
  }
  await assertFileSize(absolutePath)
  const buffer = await fs.readFile(absolutePath)

  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    throw new HttpError(400, 'NOT_UTF8', '文件不是合法 UTF-8')
  }

  return {
    absolutePath,
    displayPath: displayPath(absolutePath, realCwd),
    name: path.basename(absolutePath),
    text,
  }
}

export async function readAsset(input: string): Promise<AssetFile> {
  const absolutePath = await resolveReal(input)
  const extension = path.extname(absolutePath).toLowerCase()
  const contentType = IMAGE_TYPES[extension]
  if (!contentType) throw new HttpError(400, 'NOT_IMAGE', '不支持的图片类型')
  await assertFileSize(absolutePath)
  return {
    absolutePath,
    name: path.basename(absolutePath),
    contentType,
    buffer: await fs.readFile(absolutePath),
  }
}

export async function listDirectory(
  input: string,
  cwd = process.cwd(),
): Promise<DirectoryListing> {
  const absolutePath = await resolveReal(input)
  const realCwd = await resolveRealCwd(cwd)
  const stat = await fs.stat(absolutePath)
  if (!stat.isDirectory()) throw new HttpError(400, 'INVALID_ARGS', '不是目录')

  const dirents = await fs.readdir(absolutePath, { withFileTypes: true })
  const entries: DirectoryEntry[] = []
  for (const dirent of dirents) {
    if (entries.length >= MAX_DIRECTORY_ENTRIES) {
      throw new HttpError(413, 'TOO_LARGE', '目录文件数超过 2000')
    }
    const fullPath = path.join(absolutePath, dirent.name)
    if (dirent.isSymbolicLink()) {
      try {
        const real = await fs.realpath(fullPath)
        const realStat = await fs.stat(real)
        entries.push({
          name: dirent.name,
          path: real,
          kind: realStat.isDirectory() ? 'directory' : 'file',
        })
      } catch {
        // skip broken links
      }
      continue
    }
    if (dirent.isDirectory()) {
      entries.push({ name: dirent.name, path: fullPath, kind: 'directory' })
    } else if (dirent.isFile()) {
      entries.push({ name: dirent.name, path: fullPath, kind: 'file' })
    }
  }
  entries.sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'directory' ? -1 : 1
    return left.name.localeCompare(right.name)
  })

  return {
    absolutePath,
    displayPath: displayPath(absolutePath, realCwd),
    entries,
  }
}
