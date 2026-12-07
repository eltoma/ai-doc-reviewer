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

console.log(`ai-doc-reviewer ${pkg.version}`)
console.log('CLI commands (open/serve/status/stop/restart/doctor) arrive in M6.')
