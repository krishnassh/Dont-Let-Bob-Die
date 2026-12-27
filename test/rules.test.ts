import assert from 'node:assert/strict'
import { test } from 'node:test'
import { maxSeconds } from '../src/config.ts'
import { clock, msToNextUtcDay, span } from '../src/format.ts'

test('max time halves every 5000 feeds and never drops under 3s', () => {
  assert.equal(maxSeconds(0), 3600)
  assert.equal(maxSeconds(5000), 1800)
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
  assert.equal(msToNextUtcDay(86_400_000 * 3 + 1000), 86_399_000)
})
