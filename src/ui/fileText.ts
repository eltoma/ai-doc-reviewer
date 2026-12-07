export const TEXT_FILE = /\.(md|markdown|mdown|txt)$/i
export const MAX_LOCAL_FILE_BYTES = 8 * 1024 * 1024

/** Reads a browser-selected text file with the same constraints as the server. */
export async function readLocalTextFile(file: File): Promise<string> {
  if (!TEXT_FILE.test(file.name)) {
    throw new Error('仅支持 Markdown / 文本文件')
  }
  if (file.size > MAX_LOCAL_FILE_BYTES) {
    throw new Error('文件超过 8MB')
  }
  const buffer = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    throw new Error('文件不是合法 UTF-8')
  }
}
