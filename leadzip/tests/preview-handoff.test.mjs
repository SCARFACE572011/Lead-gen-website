import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { rememberPreview, takePreviewIds, previewFirst } =
  await loadTypeScriptModule(modulePath('src/lib/previewHandoff.ts'))

const query = 'zip=90026&category=Hair+%26+Beauty+Salons'
const rows = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'].map((businessName, index) => ({
  businessName, id: 'test-id-' + index, category: 'Salon', website: index % 3 ? 'https://example.org' : '',
}))
const preview = rows.slice(0, 3).map(({ businessName, category, website }) =>
  ({ businessName, category, websiteListed: Boolean(website) }))

function storage(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  let raw
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    setItem(key, value) { raw = value },
    getItem() { return raw },
    removeItem() { raw = undefined },
  } })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous)
    else delete globalThis.sessionStorage
  })
  return () => raw
}

test('same-tab handoff is one-use and keeps the preview in order without storing query or listing data', async t => {
  const read = storage(t)
  await rememberPreview(query, preview)
  assert.ok(read())
  assert.doesNotMatch(read(), /Alpha|Beta|90026|test-id|Salon/)
  const ids = await takePreviewIds(query, rows)
  assert.deepEqual(ids, rows.slice(0, 3).map(row => row.id))
  const ranked = [rows[0], rows[4], rows[3], rows[1], rows[2]]
  const result = previewFirst(ranked, ids)
  assert.deepEqual(result, [rows[0], rows[1], rows[2], rows[4], rows[3]])
  assert.equal(ranked[1], rows[4])
  assert.deepEqual(await takePreviewIds(query, rows), [])
})

test('short previews work and missing, duplicate or refreshed rows stay safe', async t => {
  storage(t)
  await rememberPreview(query, preview.slice(0, 1))
  assert.deepEqual(await takePreviewIds(query, rows), [rows[0].id])
  const updated = { ...rows[1], website: 'https://updated.example.org' }
  assert.deepEqual(previewFirst([rows[4], updated], [rows[1].id, rows[1].id, rows[0].id]), [updated, rows[4]])
  assert.equal(previewFirst(rows, []), rows)
})

test('a new query, changed directory results, blocked storage or expired data never reorder results', async t => {
  const read = storage(t)
  for (const [url, returned] of [[query + '&websiteUnlisted=true', rows], [query, rows.slice(1)],
    [query, rows.slice(0, 2)], [query, [{ ...rows[0], website: 'changed' }, ...rows.slice(1)]]]) {
    await rememberPreview(query, preview)
    assert.deepEqual(await takePreviewIds(url, returned), [])
  }
  await rememberPreview(query, preview)
  sessionStorage.setItem('', JSON.stringify({ ...JSON.parse(read()), at: Date.now() - 31 * 60 * 1000 }))
  assert.deepEqual(await takePreviewIds(query, rows), [])
  sessionStorage.setItem('', 'oops')
  assert.deepEqual(await takePreviewIds(query, rows), [])
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get() { throw Error('unavailable') } })
  await rememberPreview(query, preview)
  assert.deepEqual(await takePreviewIds(query, rows), [])
})
