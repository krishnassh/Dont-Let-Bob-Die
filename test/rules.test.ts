import assert from 'node:assert/strict'
import { test } from 'node:test'
import { maxSeconds } from '../src/config.ts'
import { viewersShown } from '../worker/viewers.ts'
import { clock, span } from '../src/format.ts'

test('max time halves every 5000 feeds and never drops under 3s', () => {
  assert.equal(maxSeconds(0), 600)
  assert.equal(maxSeconds(5000), 300)
  assert.equal(maxSeconds(1e9), 3)
})

test('countdown text', () => {
  assert.equal(clock(3_600_000), '1:00:00')
  assert.equal(clock(61_000), '1:01')
  assert.equal(clock(10_000), '0:10')
  assert.equal(clock(9_999), '9.9')
  assert.equal(clock(-5), '0.0')
  assert.equal(span(4_270), '4.2 seconds')
  assert.equal(span(151_000), '2m 31s')
})

test('watching stays between 9 and 40 until the real count is higher', () => {
  for (let now = 0; now < 5_000_000; now += 3_137) {
    const n = viewersShown(2, now)
    assert.ok(n >= 9 && n <= 40)
    assert.equal(viewersShown(500, now), 500)
  }
})
