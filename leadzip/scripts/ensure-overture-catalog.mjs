import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const catalog = fileURLToPath(new URL('../data/overture-pilot.json.gz', import.meta.url))
const prepare = fileURLToPath(new URL('./prepare-overture-pilot.mjs', import.meta.url))
const run = promisify(execFile)
const uvVersion = '0.11.6'
const linuxUv = {
  x64: {
    target: 'x86_64-unknown-linux-gnu',
    sha256: '0c6bab77a67a445dc849ed5e8ee8d3cb333b6e2eba863643ce1e228075f27943',
  },
  arm64: {
    target: 'aarch64-unknown-linux-gnu',
    sha256: 'd5be4bf7015ea000378cb3c3aba53ba81a8673458ace9c7fa25a0be005b74802',
  },
}

async function exists(path) {
  try {
    await access(path)
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

async function hasUvx() {
  try {
    await run('uvx', ['--version'], { timeout: 5_000 })
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

async function installUvx(directory) {
  const platform = process.platform === 'linux' ? linuxUv[process.arch] : undefined
  if (!platform) throw new Error('Install uv from https://docs.astral.sh/uv/ before preparing the LeadZipp catalog.')
  const asset = `uv-${platform.target}`
  const archive = join(directory, `${asset}.tar.gz`)
  const url = `https://github.com/astral-sh/uv/releases/download/${uvVersion}/${asset}.tar.gz`
  console.log(`Installing verified uv ${uvVersion} for the catalog build`)
  await run('curl', [
    '--fail', '--silent', '--show-error', '--location', '--proto', '=https', '--proto-redir', '=https',
    '--max-filesize', '30000000', '--max-time', '45', '--retry', '2', '--retry-max-time', '75',
    '--output', archive, url,
  ], { timeout: 125_000 })
  const checksum = createHash('sha256').update(await readFile(archive)).digest('hex')
  if (checksum !== platform.sha256) throw new Error('Downloaded uv archive did not match the pinned checksum.')
  await run('tar', [
    '-xzf', archive, '-C', directory, '--strip-components=1', `${asset}/uv`, `${asset}/uvx`,
  ], { timeout: 15_000 })
}

async function prepareCatalog(env) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [prepare, '--download'], { env, stdio: 'inherit' })
    child.once('error', reject)
    child.once('close', (code) => code === 0 ? resolve() : reject(new Error('Overture catalog preparation failed.')))
  })
}

if (process.env.LEADZIPP_DATA_MODE !== 'legacy' && !await exists(catalog)) {
  const tools = await hasUvx() ? undefined : await mkdtemp(join(tmpdir(), 'leadzipp-build-uv-'))
  try {
    if (tools) await installUvx(tools)
    const env = tools ? { ...process.env, PATH: [tools, process.env.PATH].filter(Boolean).join(delimiter) } : process.env
    await prepareCatalog(env)
  } finally {
    if (tools) await rm(tools, { recursive: true, force: true })
  }
}
