import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { excerpt, sha256 } from './excerpt.mjs';

const { values } = parseArgs({ options: {
  site: { type: 'string' }, review: { type: 'string' }, selections: { type: 'string' },
} });
if (!values.review || !values.selections) throw new Error('Usage: node publish.mjs --review <capture-directory> --selections <reviewed-ranges.json>');
const site = values.site ?? fileURLToPath(new URL('../../../../', import.meta.url));
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const inventoryPath = path.join(site, 'src/data/demo-cases.json');
const inventory = readJson(inventoryPath);
const selections = readJson(values.selections);
assert(Object.keys(selections).length, 'No reviewed cases selected.');
const capture = readJson(path.join(values.review, 'run.json'));
const runId = sha256(JSON.stringify(capture));
const provenancePath = path.join(site, 'src/data/demo-provenance.json');
const provenance = existsSync(provenancePath) ? readJson(provenancePath) : { version: 1, runs: {}, cases: {} };
provenance.runs[runId] = capture;
const writes = [];
for (const [id, chosen] of Object.entries(selections)) {
  const c = inventory.find(c => c.id === id);
  assert(c, `Unknown case ${id}`);
  assert.match(c.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  const caseMetadata = readJson(path.join(values.review, id, 'case.json'));
  assert.equal(caseMetadata.sha256, c.name);
  assert.deepEqual(Object.keys(chosen).sort(), c.artifacts.map(a => a.file).sort(), 'Review all artifacts of the selected case together.');
  const record = { sha256: c.name, runId, metadataSha256: caseMetadata.metadataSha256, artifacts: {} };
  for (const a of c.artifacts) {
    assert.match(a.file, /^[a-z0-9-]+\.(txt|yml|vba)$/);
    const native = readJson(path.join(values.review, id, `${a.file}.json`));
    assert.equal(native.status, 0, `${id}/${a.file}: failed native command`);
    assert(!native.error && !native.signal, `${id}/${a.file}: incomplete capture`);
    assert.equal(native.stderr, '', `${id}/${a.file}: stderr needs explicit review/presentation before publication`);
    assert.deepEqual({ tool: native.tool, args: native.args }, a.run, 'Displayed command and captured invocation differ.');
    const { text, ...evidence } = excerpt(native.stdout, chosen[a.file], { kind: a.kind });
    const { ranges } = evidence;
    if (a.kind === 'trace') {
      const lines = native.stdout.replaceAll('\r\n', '\n').split('\n');
      lines.forEach((line, index) => {
        if (/,\s*(RuntimeWarning|SemanticViolation|Error)\s*,/.test(line)) assert(ranges.some(([start, end]) => index + 1 >= start && index + 1 <= end), `Do not omit diagnostic at ${id}/${a.file}:${index + 1}`);
      });
    }
    const lineCount = native.stdout.replaceAll('\r\n', '\n').replace(/\n$/, '').split('\n').length;
    assert(ranges.every(([start, end]) => start >= 1 && end <= lineCount), `${id}/${a.file}: selection exceeds ${lineCount} native lines`);
    const complete = ranges.length === 1 && ranges[0][0] === 1 && ranges[0][1] === lineCount;
    a.caption = `${complete ? 'CLI output' : 'CLI excerpt'} / IOCs defanged${complete ? '' : '; omissions marked'}${/encoded value omitted|value shortened/.test(text) ? '; long values shortened' : ''}`;
    writes.push([path.join(site, 'src/data/cases', id, a.file), text]);
    record.artifacts[a.file] = { run: a.run, ...evidence, stderrSha256: sha256(native.stderr), nativeLines: native.stdout.replaceAll('\r\n', '\n').replace(/\n$/, '').split('\n').length };
  }
  provenance.cases[id] = record;
}
const used = new Set(Object.values(provenance.cases).map(c => c.runId));
provenance.runs = Object.fromEntries(Object.entries(provenance.runs).filter(([id]) => used.has(id)));
provenance.excerptHelperSha256 = sha256(readFileSync(new URL('./excerpt.mjs', import.meta.url), 'utf8').replaceAll('\r\n', '\n'));
// Validate every selected artifact before replacing any published file.
for (const [file, text] of writes) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}
writeFileSync(provenancePath, JSON.stringify(provenance, null, 2) + '\n');
writeFileSync(inventoryPath, JSON.stringify(inventory, null, 2) + '\n');
console.log(`Published ${writes.length} reviewed outputs across ${Object.keys(selections).length} cases. Review the diff and run site checks.`);
