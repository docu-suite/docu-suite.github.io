import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { defang, excerpt, sha256 } from '../.agents/skills/demo-case/scripts/excerpt.mjs';

const read = relative => readFileSync(new URL(relative, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const cases = JSON.parse(read('../src/data/demo-cases.json'));
const provenance = JSON.parse(read('../src/data/demo-provenance.json'));

test('every displayed artifact has matching capture provenance and a stable unique identity', () => {
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length);
  assert.equal(new Set(cases.map(c => c.name)).size, cases.length);
  assert.deepEqual(Object.keys(provenance.cases).sort(), cases.map(c => c.id).sort());
  assert.equal(provenance.excerptHelperSha256, sha256(read('../.agents/skills/demo-case/scripts/excerpt.mjs')));
  for (const c of cases) {
    assert.match(c.name, /^[a-f0-9]{64}$/);
    assert.match(c.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.match(c.extension, /^[a-z0-9]+$/);
    assert(c.artifacts.some(a => a.kind === c.initial), c.id);
    assert.equal(new Set(c.artifacts.map(a => a.kind)).size, c.artifacts.length);
    const saved = provenance.cases[c.id];
    assert.equal(saved.sha256, c.name);
    assert(provenance.runs[saved.runId]);
    assert.deepEqual(readdirSync(new URL(`../src/data/cases/${c.id}/`, import.meta.url)).sort(), c.artifacts.map(a => a.file).sort());
    for (const a of c.artifacts) {
      const evidence = saved.artifacts[a.file];
      const text = read(`../src/data/cases/${c.id}/${a.file}`);
      assert(text.trim(), `${c.id}/${a.file}`);
      assert.deepEqual(evidence.run, a.run, `${c.id}/${a.file}: stale invocation`);
      assert.equal(sha256(text), evidence.publishedSha256, `${c.id}/${a.file}: unrecorded edit`);
      assert.equal(a.run.args.filter(arg => arg === '{sample}').length, 1);
      assert(!/Article demo/.test(a.caption));
      assert(!/sample_base64|https?:\/\/|file:\/\/|C:\\Users\\Admin\\/i.test(text), `${c.id}/${a.file}: unsafe or local-only content`);
      assert(!/[A-Za-z0-9+/]{120,}={0,2}/.test(text), `${c.id}/${a.file}: unmasked encoded content`);
      assert(!a.run.args.includes('--strict') && !a.run.args.includes('--strict-semantics'), `${c.id}/${a.file}: demo should use ordinary CLI defaults`);
      for (const match of text.matchAll(/\[\.\.\. (\d+) lines? omitted \.\.\.\]/g)) assert(Number(match[1]) >= 20, `${c.id}/${a.file}: short omission`);
      if (a.kind === 'trace') {
        assert.equal(a.run.tool, 'docu-emul');
      }
    }
  }
});

test('case conditions are visible in the actual invocation', () => {
  const trace = id => cases.find(c => c.id === id).artifacts.find(a => a.kind === 'trace').run.args;
  for (const [id, flag, value] of [['date-gate', '--env', 'day=25'], ['string-builder', '--max-emulation-steps', '250000'], ['document-context', '--vba-entry', 'Lopt_OnDisconnected'], ['encrypted', '--password', 'encrypted']]) {
    const args = trace(id);
    assert.equal(args[args.indexOf(flag) + 1], value, id);
  }
});

test('excerpting restores short gaps and rejects invalid selections', () => {
  const raw = 'one\r\ntwo\r\nthree\r\nfour\r\n';
  const selected = [[2, 2], [4, 4]];
  const result = excerpt(raw, selected, { kind: 'trace' });
  assert.equal(result.text, 'one\ntwo\nthree\nfour\n');
  assert.deepEqual(result.ranges, [[1, 4]]);
  assert.deepEqual(selected, [[2, 2], [4, 4]]);
  assert.equal(excerpt(raw, [[1, 1]], { kind: 'structure' }).text, result.text);
  assert.throws(() => excerpt(raw, [[2, 3], [3, 4]]));
  assert.throws(() => excerpt(raw, [[1, 5]]));
  assert.throws(() => excerpt(raw, []));
  assert.match(excerpt('x'.repeat(900), [[1, 1]]).text, /omitted|shortened/);
});

test('only gaps of at least 20 lines are omitted, including leading and trailing gaps', () => {
  const raw = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
  assert.deepEqual(excerpt(raw, [[20, 41]]).ranges, [[1, 60]]);
  const edges = excerpt(raw, [[21, 40]], { kind: 'structure' });
  assert.deepEqual(edges.ranges, [[21, 40]]);
  assert(edges.text.startsWith('# [... 20 lines omitted ...]\nline 21\n'));
  assert(edges.text.endsWith('line 40\n# [... 20 lines omitted ...]\n'));
  assert.deepEqual(excerpt(raw, [[1, 1], [21, 60]]).ranges, [[1, 60]]);
  const middle = excerpt(raw, [[1, 1], [22, 60]]);
  assert.deepEqual(middle.ranges, [[1, 1], [22, 60]]);
  assert(middle.text.startsWith('line 1\n[... 20 lines omitted ...]\nline 22\n'));
  assert.equal(excerpt(middle.text, [[1, 1], [2, 41]]).text, middle.text);
});

test('defanging breaks network and payload spellings without changing API identity', () => {
  assert.equal(defang('https://example.invalid/file.exe'), 'hxxps[:]//example[.]invalid/file[.]exe');
  assert.equal(defang('file:///\\\\192.0.2.1\\share\\sample.rtf'), 'file[:]///\\\\192[.]0[.]2[.]1\\share\\sample.rtf');
  assert.equal(defang('WScript.Shell'), 'WScript.Shell');
  assert.equal(defang('powershell'), 'po[w]ershell');
  assert(defang('A'.repeat(200)).includes('encoded value omitted'));
});
