import assert from 'node:assert/strict'
import { test } from 'node:test'
import { maxSeconds, rescueAt } from '../src/config.ts'
import { clock, msToNextUtcDay, span } from '../src/format.ts'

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
  assert.equal(msToNextUtcDay(86_400_000 * 3 + 1000), 86_399_000)
})

test('the rescue comes with 5 to 30 seconds left', () => {
  assert.equal(rescueAt(1_000_000, 600_000, 0), 995_000)
  assert.equal(rescueAt(1_000_000, 600_000, 1), 970_000)
  assert.equal(rescueAt(1_000_000, 3000, 1), 998_500)
})
