import assert from 'node:assert/strict'
import { test } from 'node:test'
import { maxSeconds } from '../src/config.ts'
import { pickRescuer } from '../worker/rescuers.ts'
import { network } from '../worker/device.ts'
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

test('rotating IPv6 addresses count as one network', () => {
  assert.equal(network('2001:db8:1:2:aaaa::1'), network('2001:db8:1:2::ffff'))
  assert.notEqual(network('2001:db8:1:3::1'), network('2001:db8:1:2::1'))
  assert.equal(network('203.0.113.7'), '203.0.113.7')
})

test('US and Germany are picked most, and a picked country gets more likely', () => {
  const share = (feeds: Record<string, number>, code: string) =>
    Array.from({ length: 10_000 }, (_, i) => pickRescuer(feeds, i / 10_000)).filter((c) => c === code).length
  const busy = { IN: 500 }
  assert.ok(share(busy, 'US') > share(busy, 'DE'))
  assert.ok(share(busy, 'DE') > share(busy, 'IN'))
  assert.ok(share(busy, 'IN') > share({}, 'IN'))
})
