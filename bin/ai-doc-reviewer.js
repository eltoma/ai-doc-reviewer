#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'))
const argv = process.argv.slice(2)

if (argv.includes('--version') || argv.includes('-v')) {
  console.log(pkg.version)
  process.exit(0)
}

try {
  const { run } = await import('../dist-server/cli.js')
  await run(argv)
} catch (error) {
  if (error && error.code === 'ERR_MODULE_NOT_FOUND') {
    console.error('缺少构建产物，请先运行 npm run build')
  } else {
    console.error(error)
  }
  process.exitCode = 1
}
