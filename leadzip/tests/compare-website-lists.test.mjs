import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { compareWebsiteLists } = await loadTypeScriptModule(modulePath('src/lib/compareWebsiteLists.ts'))

test('keeps paste order and counts repeats only within the same list', () => {
  const first = [
    '  HTTPS://WWW.Example.org.:8080/team?ref=1#top  ',
    'studio.example.org',
    'Example.net:443/pricing',
    'http://example.org',
    'www.example.org.',
    'example.com',
  ].join('\r\n')
  const second = [
    'www.example.net',
    'shop.example.com',
    '//example.org/about',
    'example.net#again',
    'blog.example.org',
  ].join('\n')
  assert.deepEqual(compareWebsiteLists(first, second), {
    firstOnly: ['studio.example.org', 'example.com'],
    shared: ['example.org', 'example.net'],
    secondOnly: ['shop.example.com', 'blog.example.org'],
    skipped: 0,
    duplicates: 3,
  })
})

test('normalizes international names and strips only the leading www label', () => {
  assert.deepEqual(compareWebsiteLists(
    'www.bücher.example.org\rwww.www.example.com\rwww2.example.net\r例子.中国',
    'xn--bcher-kva.example.org.\nexample.com\nhttps://xn--fsqu00a.xn--fiqs8s/',
  ), {
    firstOnly: ['www.example.com', 'www2.example.net'],
    shared: ['xn--bcher-kva.example.org', 'xn--fsqu00a.xn--fiqs8s'],
    secondOnly: ['example.com'],
    skipped: 0,
    duplicates: 0,
  })
})

test('skips local names, IPs, credentials, emails, non-web schemes and malformed lines', () => {
  const invalid = [
    'localhost:3000', 'dev.localhost', 'office.local', 'service.internal.',
    'router.home.arpa', 'https://example.test', 'intranet',
    '192.0.2.12', '127.1', 'https://[::1]/', 'https://[2001:db8::1]:443',
    'person@example.org', 'https://user:secret@example.net', 'http://@example.org',
    'mailto:person@example.org', 'ftp://example.org', 'file:///example.org', 'javascript:alert(1)',
    'https:///example.net', 'example.org:65536', 'https://example.com:', 'example.net:abc',
    'example.com example.org', 'example.org,example.net', 'not a domain', 'bad..example.net',
    'bad_label.example.org', '-bad.example.net', 'bad-.example.com', 'x'.repeat(64) + '.example.org',
  ]
  assert.deepEqual(compareWebsiteLists(invalid.join('\n'), 'bad..example.net\nexample.org'), {
    firstOnly: [], shared: [], secondOnly: ['example.org'], skipped: invalid.length + 1, duplicates: 0,
  })
})

test('ignores blank lines and accepts an empty list on either side', () => {
  assert.deepEqual(compareWebsiteLists('\n \r\t', ''), {
    firstOnly: [], shared: [], secondOnly: [], skipped: 0, duplicates: 0,
  })
  assert.deepEqual(compareWebsiteLists('example.org\n', '').firstOnly, ['example.org'])
  assert.deepEqual(compareWebsiteLists('', '\n example.net \n').secondOnly, ['example.net'])
})
