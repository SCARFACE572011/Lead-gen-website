import test from 'node:test'
import assert from 'node:assert/strict'
import { getAllPosts, getRelatedPosts } from '../src/lib/blog.ts'

const posts = getAllPosts()
const zip = 'prospect-local-clients-by-zip-code'
const radius = 'zip-code-vs-radius-business-leads'

test('each article has three distinct recommendations, with no self-links or missing destinations', () => {
  const slugs = new Set(posts.map(p => p.slug))
  const linked = new Set()
  for (const post of posts) {
    const related = getRelatedPosts(post.slug, posts).map(p => p.slug)
    assert.equal(new Set(related).size, 3, post.slug)
    assert.equal(related.length, 3)
    for (const slug of related) {
      assert.ok(slugs.has(slug) && slug !== post.slug)
      linked.add(slug)
    }
  }
  assert.ok(linked.has(zip) && linked.has(radius))
  assert.ok(getRelatedPosts(zip, posts).some(p => p.slug === radius))
  assert.ok(getRelatedPosts('web-design-proposal-for-small-business', posts)
    .some(p => p.slug === 'web-design-proposal-follow-up'))
})

test('unmapped or retired posts fall back to available articles in input order', () => {
  const few = [{slug:zip}, {slug:'new'}, {slug:'other'}]
  assert.deepEqual(getRelatedPosts(zip, few), [few[1], few[2]])
  assert.deepEqual(getRelatedPosts('new', few), [few[0], few[2]])
  assert.deepEqual(getRelatedPosts('new', []), [])
})

test('ZIP readers can preview before signup and still open the exact saved example', () => {
  for (const slug of [zip, radius]) {
    const post = posts.find(p => p.slug === slug)
    assert.match(post.html, /<a href="\/">Preview [^<]+<\/a>/)
    assert.equal(post.exampleSearch, '/search?zip=18901&category=Roofing&exactZip=true')
  }
})
