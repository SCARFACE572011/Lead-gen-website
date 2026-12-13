// After a production build, run: node --test tests/build/public-indexes.test.mjs
// Inspect the generated HTML before hydration. No server, network or account required.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import parser from 'next/dist/compiled/node-html-parser/index.js'

const build = new URL('../../.next/server/app/', import.meta.url)
const read = file => readFileSync(new URL(file, build), 'utf8')
const paths = parser.parse(read('sitemap.xml.body')).querySelectorAll('loc')
  .map(location => new URL(location.textContent).pathname)

for (const index of ['blog', 'compare', 'leads']) {
  test('/' + index + ' exposes its sitemap entries before JavaScript runs', () => {
    const doc = parser.parse(read(index + '.html'))
    const main = doc.querySelector('main')
    const prefix = '/' + index + '/'
    const entries = paths.filter(path => path.startsWith(prefix))
    assert.ok(entries.length, 'No sitemap entries for ' + prefix)
    const links = main.querySelectorAll('a')
      .filter(link => link.getAttribute('href')?.startsWith(prefix))
    const destinations = new Set(links.map(link => link.getAttribute('href')))
    assert.deepEqual(destinations, new Set(entries))
    for (const link of links) {
      const href = link.getAttribute('href')
      assert.ok(link.textContent.trim(), 'Missing link text for ' + href)
      for (let el = link; el && el !== main; el = el.parentNode) {
        const style = el.getAttribute('style') ?? ''
        assert.doesNotMatch(style, /(?:^|;)\s*(?:opacity:\s*0|display:\s*none|visibility:\s*hidden)\s*(?:;|$)/i,
          href + ' starts hidden until client-side code runs')
      }
    }
  })
}
