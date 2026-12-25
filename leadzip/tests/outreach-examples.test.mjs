import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { examples, exampleCsv } from '../src/lib/outreachExamples.ts'

test('worked examples match the public CSV with a question and an unsent next step', () => {
  const header = readFileSync('public/resources/web-design-prospect-tracker.csv', 'utf8').split(/\r?\n/)[0]
  assert.equal(new Set(examples.map(r => r.id)).size, examples.length)
  for (const row of examples) {
    const [columns, values, end] = exampleCsv(row).split('\r\n')
    assert.equal(columns, header)
    assert.equal(end, '')
    const fields = Array.from(values.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g), m => m[1].replaceAll('""', '"'))
    assert.equal(fields.length, header.split(',').length)
    assert.ok(fields.every(value => !/^[=+@-]/.test(value)))
    assert.match(fields[0], /\(example\)$/)
    assert.equal(fields[7], row.observation)
    assert.equal(fields[12], 'Research')
    assert.equal(fields[13], row.next)
    assert.equal(fields[15], row.question)
  }
})
