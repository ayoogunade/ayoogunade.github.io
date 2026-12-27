const test = require('node:test');
const assert = require('node:assert/strict');
const { runMain } = require('./helpers/run-main');

// Saskatoon stays on UTC-6 all year, so 18:00 UTC is always noon there.
test('the footer clock shows Saskatoon time on load', () => {
  const page = runMain({ now: Date.UTC(2026, 0, 15, 18, 0) });
  assert.equal(page.clock.textContent, '12:00 PM');
});

test('the clock does not shift for daylight saving', () => {
  // 12 July is inside daylight saving for the rest of Canada and the US; Saskatoon stays put.
  const summer = runMain({ now: Date.UTC(2026, 6, 12, 18, 0) });
  assert.equal(summer.clock.textContent, '12:00 PM');
  // Around the US spring-forward instant (08:00 UTC, 8 March 2026): no hour jumps.
  const before = runMain({ now: Date.UTC(2026, 2, 8, 7, 59) });
  const after = runMain({ now: Date.UTC(2026, 2, 8, 8, 1) });
  assert.equal(before.clock.textContent, '1:59 AM');
  assert.equal(after.clock.textContent, '2:01 AM');
});

test('the clock handles midnight and pads minutes', () => {
  const page = runMain({ now: Date.UTC(2026, 11, 27, 6, 5) });
  assert.equal(page.clock.textContent, '12:05 AM');
});

test('the clock keeps ticking often enough to stay on the right minute', () => {
  const page = runMain({ now: Date.UTC(2026, 0, 15, 18, 0) });
  assert.equal(page.intervals.length, 1);
  assert.ok(page.intervals[0].ms <= 30000, 'updates at least twice a minute');
  page.setNow(Date.UTC(2026, 0, 15, 18, 1));
  page.intervals[0].fn();
  assert.equal(page.clock.textContent, '12:01 PM');
});
