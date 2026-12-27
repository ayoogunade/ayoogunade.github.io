const test = require('node:test');
const assert = require('node:assert/strict');
const { runMain } = require('./helpers/run-main');

const click = btn => btn.listeners.click.forEach(fn => fn());
const button = (page, sort) => page.sortButtons.find(b => b.dataset.sort === sort);

test('choosing an order writes it to ?sort so the link can be shared', () => {
  const page = runMain();
  click(button(page, 'built'));
  assert.equal(new URL(page.replaced.at(-1)).searchParams.get('sort'), 'built');
});

test('the default order keeps the URL clean', () => {
  const page = runMain({ search: '?sort=proud' });
  click(button(page, 'strongest'));
  const url = new URL(page.replaced.at(-1));
  assert.equal(url.searchParams.has('sort'), false);
  assert.equal(url.search, '');
});

test('switching orders replaces history instead of adding entries per click', () => {
  const page = runMain();
  click(button(page, 'learned'));
  click(button(page, 'proud'));
  assert.equal(page.replaced.length, 2);
  assert.equal(new URL(page.replaced.at(-1)).searchParams.get('sort'), 'proud');
});

test('a shared ?sort link opens in that order', () => {
  const page = runMain({ search: '?sort=learned' });
  assert.equal(page.sortNote.textContent, 'Ordered by how much each one taught me.');
  assert.equal(button(page, 'learned').attrs['aria-pressed'], 'true');
  assert.equal(button(page, 'strongest').attrs['aria-pressed'], 'false');
});

test('an unknown ?sort value is ignored', () => {
  const page = runMain({ search: '?sort=newest' });
  assert.equal(page.sortNote.textContent, '', 'the HTML default note is left alone');
  assert.ok(page.sortButtons.every(b => !('aria-pressed' in b.attrs)), 'button states are left as the HTML set them');
});
