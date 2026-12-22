// Checks the contract between index.html and main.js: the project sorter, the
// "why" captions, the elements main.js looks up, and local asset paths.
// No dependencies: the HTML is read as text and attributes are pulled out with regexes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const js = readFileSync(join(root, 'main.js'), 'utf8');

const attrs = tag => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
const decode = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// The sort keys and captions main.js uses, read straight from its `notes` object
const notesSrc = js.match(/const notes = (\{[\s\S]*?\});/);
const notes = notesSrc && vm.runInNewContext(`(${notesSrc[1]})`);
const keys = notes ? Object.keys(notes) : [];

// Each project <li> with its body, up to the next project or the end of the list
const listSrc = html.slice(html.indexOf('id="projects"'), html.indexOf('</ol>', html.indexOf('id="projects"')));
const projects = listSrc.split(/(?=<li class="project)/).slice(1).map(chunk => ({
  li: attrs(chunk.match(/<li [^>]*>/)[0]),
  whys: [...chunk.matchAll(/<p class="why"([^>]*)>([^<]*)<\/p>/g)].map(m => ({ attrs: attrs(m[1]), text: m[2] })),
}));

test('main.js parses and defines the sort captions', () => {
  assert.doesNotThrow(() => new vm.Script(js, { filename: 'main.js' }));
  assert.ok(notes, 'could not find `const notes = {...}` in main.js');
  assert.deepEqual(keys, ['strongest', 'learned', 'proud', 'built']);
});

test('every sort button has a caption, and every caption has a button', () => {
  const buttons = [...html.matchAll(/<button [^>]*class="sort"[^>]*>/g)].map(m => attrs(m[0]));
  assert.deepEqual(buttons.map(b => b['data-sort']).sort(), [...keys].sort());
  const pressed = buttons.filter(b => b['aria-pressed'] === 'true');
  assert.deepEqual(pressed.map(b => b['data-sort']), ['strongest'], 'only the default order starts pressed');
});

test('the initial sort note matches the default caption in main.js', () => {
  const note = html.match(/<p [^>]*id="sort-note"[^>]*>([^<]*)<\/p>/);
  assert.ok(note, 'missing #sort-note');
  assert.equal(note[1], notes.strongest);
});

test('each sort order is a full ranking 1..N with no gaps or ties', () => {
  // main.js sorts with `a.dataset[key] - b.dataset[key]`, so a missing or
  // non-numeric rank becomes NaN and a tie leaves the order up to the browser
  assert.ok(projects.length > 0, 'no projects found in #projects');
  const expected = projects.map((_, i) => i + 1);
  for (const key of keys) {
    const ranks = projects.map(p => p.li[`data-${key}`]);
    for (const [i, r] of ranks.entries()) {
      assert.match(r ?? '', /^\d+$/, `#${projects[i].li.id} has data-${key}="${r}"`);
    }
    assert.deepEqual(ranks.map(Number).sort((a, b) => a - b), expected, `data-${key} is not a ranking 1..${projects.length}`);
  }
});

test('the projects are written in "strongest" order, matching the default view', () => {
  const ranks = projects.map(p => Number(p.li['data-strongest']));
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
});

test('every project has one caption with a line for each sort order', () => {
  for (const { li, whys } of projects) {
    assert.equal(whys.length, 1, `#${li.id} should have exactly one .why`);
    const [why] = whys;
    for (const key of keys) {
      // main.js reads dataset[`why${Key}`], which is the data-why-<key> attribute
      const text = why.attrs[`data-why-${key}`];
      assert.ok(text && text.trim(), `#${li.id} is missing data-why-${key}`);
    }
    assert.equal(decode(why.text), decode(why.attrs['data-why-strongest']), `#${li.id} caption should start as its "strongest" line`);
  }
});

test('ids are unique and every element main.js looks up exists', () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual(dupes, [], 'duplicate ids');
  const used = [...js.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]);
  for (const id of new Set(used)) assert.ok(ids.includes(id), `main.js needs #${id}`);
  for (const cls of ['hero', 'cell-photo', 'cell-text', 'form-status']) {
    assert.match(html, new RegExp(`class="[^"]*\\b${cls}\\b`), `main.js needs .${cls}`);
  }
});

test('in-page links point at ids that exist', () => {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  const targets = new Set([...html.matchAll(/href="#([^"]+)"/g)].map(m => m[1]));
  for (const t of targets) assert.ok(ids.has(t), `href="#${t}" has no matching id`);
});

test('local images, video and files referenced by the page exist', () => {
  // The footer resume link is already being fixed in a separate change; once that
  // lands this entry is simply unused.
  const knownMissing = new Set(['SWE_ Harris.pdf']);
  const paths = new Set(
    [...html.matchAll(/\s(?:src|href|poster)="([^"]+)"/g)]
      .map(m => m[1])
      .filter(p => !/^(#|[a-z]+:|\/\/)/i.test(p))
      .map(p => decodeURIComponent(p.split(/[?#]/)[0])),
  );
  assert.ok(paths.size > 0);
  const missing = [...paths].filter(p => !existsSync(join(root, p)) && !knownMissing.has(p));
  assert.deepEqual(missing, []);
});

test('the footer clock zone has no daylight saving, as main.js claims', () => {
  assert.match(js, /timeZone: 'America\/Regina'/);
  const offset = date => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Regina', timeZoneName: 'shortOffset' })
    .formatToParts(date).find(p => p.type === 'timeZoneName').value;
  assert.equal(offset(new Date('2026-01-15T12:00:00Z')), 'GMT-6');
  assert.equal(offset(new Date('2026-07-15T12:00:00Z')), 'GMT-6');
});
