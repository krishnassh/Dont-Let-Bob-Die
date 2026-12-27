import assert from 'node:assert/strict'
import { test } from 'node:test'
import { levelFor } from '../src/levels.ts'

test('levels change exactly at their feed counts', () => {
  assert.deepEqual([0, 9, 10, 49, 50, 249, 250, 999, 1000, 1e6].map(levelFor), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4])
})
