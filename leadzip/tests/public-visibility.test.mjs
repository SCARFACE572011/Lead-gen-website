import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const lib = name => modulePath('src/lib/' + name + '.ts')
const deps = { './planPolicy': lib('planPolicy') }
const { getAllLocationPages } = await loadTypeScriptModule(lib('seoPages'), deps)
const { getAllComparisonPaths } = await loadTypeScriptModule(lib('comparePages'), deps)
const retiredClaims = /(?:scored? (?:from )?0\s*(?:to|[-–])\s*100|0[-–]100 opportunity score|every field included|live (?:from )?Google Places|scored list of real local businesses)/i

test('public product summaries link to real public routes and describe the directory limits', () => {
  for (const file of ['llms.txt', 'llms-full.txt']) {
    const text = readFileSync(modulePath('public/' + file), 'utf8')
    assert.match(text, /Overture Maps Places/)
    assert.match(text, /Website unlisted/)
    assert.doesNotMatch(text, retiredClaims)
    const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map(([, href]) => new URL(href))
    for (const path of ['/pricing', '/lead-scoring-methodology', '/web-design-leads']) {
      assert.ok(links.some(link => link.pathname === path), file + ' missing ' + path)
    }
    for (const { origin, pathname } of links) {
      assert.equal(origin, 'https://leadzipp.com')
      assert.doesNotMatch(pathname, /^\/(?:api|admin|dashboard|search|saved|signup|login)(?:\/|$)/)
      const valid = existsSync(modulePath('src/app' + pathname + '/page.tsx')) ||
        (pathname.startsWith('/blog/') && existsSync(modulePath('src/content' + pathname + '.md'))) ||
        getAllComparisonPaths().includes(pathname) || pathname === '/llms-full.txt'
      assert.ok(valid, file + ' links to an unknown destination ' + pathname)
    }
  }
})

test('location guides provide distinct page titles, real guide links and current catalog claims', () => {
  const pages = getAllLocationPages()
  for (const key of ['path', 'metaTitle', 'metaDescription', 'h1']) {
    assert.equal(new Set(pages.map(page => page[key])).size, pages.length, key)
  }
  for (const page of pages) {
    assert.doesNotMatch(JSON.stringify(page), retiredClaims, page.slug)
    for (const slug of page.relatedPosts) {
      assert.ok(existsSync(modulePath('src/content/blog/' + slug + '.md')), page.slug + ' links to ' + slug)
    }
  }
})

test('the assistant and its offline fallback agree about previews, website status and data sources', async () => {
  const before = process.env.NEXT_PUBLIC_LEADZIPP_PILOT
  try {
    process.env.NEXT_PUBLIC_LEADZIPP_PILOT = '1'
    const { answerFromFaq, PRODUCT_FACTS } = await loadTypeScriptModule(modulePath('src/app/api/chat/knowledge.ts'),
      Object.fromEntries(['providers/overturePilotCoverage', 'leadOpportunity', 'planPricing', 'planPolicy']
        .map(name => ['@/lib/' + name, lib(name)])))
    assert.doesNotMatch(PRODUCT_FACTS, retiredClaims)
    for (const [question, fact] of [
      ['Where does the data come from?', /Overture Maps Places/],
      ['What does Website unlisted mean?', /standalone website|status is unknown/i],
      ['What is Outreach priority?', /recent verified website/i],
      ['Can I search without an account?', /one (?:free )?search preview/i],
      ['CSV export', /available data|can be blank/i],
    ]) {
      assert.match(answerFromFaq(question), fact, question)
      assert.match(PRODUCT_FACTS, fact)
    }
  } finally {
    if (before === undefined) delete process.env.NEXT_PUBLIC_LEADZIPP_PILOT
    else process.env.NEXT_PUBLIC_LEADZIPP_PILOT = before
  }
})
