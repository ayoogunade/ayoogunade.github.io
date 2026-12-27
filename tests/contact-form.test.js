const test = require('node:test');
const assert = require('node:assert/strict');
const { runMain, html } = require('./helpers/run-main');

const okResponse = () => Promise.resolve({ ok: true, status: 200, json: async () => ({ success: 'true' }) });

test('the AJAX submit goes to the same inbox as the plain form action', async () => {
  const action = html.match(/<form[^>]*id="contact-form"[^>]*action="([^"]+)"/)[1];
  const page = runMain({ fetch: okResponse });
  await page.submit();
  assert.equal(page.fetchCalls.length, 1);
  assert.equal(page.fetchCalls[0].url, action.replace('formsubmit.co/', 'formsubmit.co/ajax/'));
  assert.equal(page.fetchCalls[0].init.method, 'POST');
  assert.equal(page.fetchCalls[0].init.headers.Accept, 'application/json');
  assert.equal(page.fetchCalls[0].init.body.form, page.form, 'posts the form fields');
});

test('submitting stays on the page and locks the button while sending', async () => {
  let release;
  const page = runMain({ fetch: () => new Promise(r => { release = r; }) });
  const pending = page.submit();
  assert.equal(page.button.disabled, true);
  assert.equal(page.button.textContent, 'Sending…');
  release({ ok: true, status: 200, json: async () => ({ success: 'true' }) });
  const event = await pending;
  assert.equal(event.prevented, true);
});

test('a successful send clears the form, confirms, and restores the button', async () => {
  const page = runMain({ fetch: okResponse });
  await page.submit();
  assert.equal(page.form.resetCalls, 1);
  assert.match(page.status.textContent, /^Sent\./);
  assert.equal(page.button.disabled, false);
  assert.equal(page.button.textContent, 'Send message');
});

test('the restored button label matches the label in the HTML', () => {
  const label = html.match(/<form[^>]*id="contact-form"[\s\S]*?<button[^>]*>([^<]+)<\/button>/)[1];
  assert.equal(label, 'Send message');
});

for (const [name, fetch] of [
  ['an HTTP error', () => Promise.resolve({ ok: false, status: 500, json: async () => ({}) })],
  ['a network failure', () => Promise.reject(new TypeError('Failed to fetch'))],
]) {
  test(`${name} keeps what was typed and points to email instead`, async () => {
    const page = runMain({ fetch });
    await page.submit();
    assert.equal(page.form.resetCalls, 0, 'the message is not wiped');
    assert.doesNotMatch(page.status.textContent, /^Sent/);
    assert.match(page.status.textContent, /ayotundeogunade13@gmail\.com/);
    assert.equal(page.button.disabled, false);
    assert.equal(page.button.textContent, 'Send message');
  });
}

test('a second send clears the old status message first', async () => {
  let calls = 0;
  let release;
  const page = runMain({
    fetch: () => (++calls === 1 ? Promise.reject(new Error('down')) : new Promise(r => { release = r; })),
  });
  await page.submit();
  assert.notEqual(page.status.textContent, '');
  const pending = page.submit();
  assert.equal(page.status.textContent, '');
  release({ ok: true, status: 200, json: async () => ({ success: 'true' }) });
  await pending;
});
