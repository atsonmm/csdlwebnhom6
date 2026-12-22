import { expect, test } from 'vitest'
import { missingAnswers } from './buyerFields'

const Q = [
  { id: 'terms', kind: 'consent', required: true },
  { id: 'mix', kind: 'multi', required: true },
  { id: 'note', kind: 'text', required: false },
]

test('missingAnswers: a required multi question needs at least one pick, blank strings do not count', () => {
  expect(missingAnswers(Q, { terms: 'true', mix: [] }).map((q) => q.id)).toEqual(['mix'])
  expect(missingAnswers(Q, { terms: '  ', mix: ['A'] }).map((q) => q.id)).toEqual(['terms'])
  expect(missingAnswers(Q, { terms: 'true', mix: ['A'] })).toEqual([])
  expect(missingAnswers(Q, {}).map((q) => q.id)).toEqual(['terms', 'mix'])
})
