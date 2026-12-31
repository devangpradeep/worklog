import assert from 'node:assert/strict'
import test from 'node:test'
import { suggestCategory } from '../src/activityCategory.ts'

const planning = { id: 12, name: 'Planning', isActive: true }
const quality = { id: 34, name: 'Quality', isActive: true }
const categories = [planning, quality]
const meeting = { categoryId: planning.id, pattern: 'meeting', matchType: 'endsWith', enabled: true }
const testing = { categoryId: quality.id, pattern: 'TESTING', matchType: 'contains', enabled: true }

test('the first eligible matching rule wins', () => {
  const description = 'Project testing meeting'
  assert.equal(suggestCategory(description, categories, [meeting, testing]), planning)
  assert.equal(suggestCategory(description, categories, [testing, meeting]), quality)
  assert.equal(suggestCategory(description, categories, [{ ...meeting, enabled: false }, testing]), quality)
  assert.equal(suggestCategory(description, [{ ...planning, isActive: false }, quality], [meeting, testing]), quality)
  assert.equal(suggestCategory(description, [quality], [meeting, testing]), quality)
})

test('patterns match case-insensitive literal text by position', () => {
  const starts = { ...meeting, pattern: '[Ops]', matchType: 'startsWith' }
  assert.equal(suggestCategory('  [OPS] Check builds ', categories, [starts]), planning)
  assert.equal(suggestCategory('Check [Ops] builds', categories, [starts]), null)
  assert.equal(suggestCategory('Meeting notes', categories, [meeting]), null)
  assert.equal(suggestCategory('Planning', categories, []), null)
})
