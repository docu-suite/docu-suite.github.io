import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { highlightOutput } from '../src/scripts/output-highlighting.ts';

const tones = (kind, text) => highlightOutput(kind, text).map(line => line.tone);
const saved = path => readFileSync(new URL(`../src/data/cases/${path}`, import.meta.url), 'utf8');

test('the featured trace distinguishes warnings, calls and dangerous host operations', () => {
  const lines = highlightOutput('trace', saved('stomping/trace.txt'));
  assert.equal(lines.find(line => line.text.includes('RuntimeWarning')).tone, 'warning');
  assert.equal(lines.find(line => line.text.includes('CallEvaluation')).tone, '');
  const actions = lines.filter(line => line.text.includes('HostAction'));
  for (const sink of ['.Open("GET"', '.Write(', '.SaveToFile(', '.Run(']) {
    const matches = actions.filter(line => line.text.includes(sink));
    assert(matches.length > 0, sink);
    assert.ok(matches.every(line => line.tone === 'danger'), sink);
  }
  const headers = actions.filter(line => line.text.includes('.setRequestHeader('));
  assert(headers.length > 0);
  assert.ok(headers.every(line => line.tone === ''));
  assert.ok(lines.every(line => line.tone !== 'heading'));
});

test('blue is limited to summary headings and YAML section keys', () => {
  assert.deepEqual(tones('summary', 'Document\n  file: example.doc\nInherited features'), ['heading', '', 'heading']);
  assert.deepEqual(tones('structure', 'file:\n  features:\n    vba_project: true'), ['heading', 'heading', '']);
  for (const kind of ['trace', 'source', 'json', 'crypto', 'detection']) {
    assert.ok(tones(kind, 'Document\nFeatures\nfile:\nDetections:').every(tone => tone !== 'heading'));
  }
});

test('native padded trace columns and defanged URL separators retain the same meaning', () => {
  assert.deepEqual(tones('trace', 'VBA:Module:1 , HostAction        , Shell("example")\nVBA:Module:2 , RuntimeWarning    , incomplete model'), ['danger', 'warning']);
  assert.equal(tones('trace', 'VBA:Module:1 , HostAction        , req[MSXML2.ServerXMLHTTP].Open("GET", "hxxps[:]//example[.]invalid/", 0)')[0], 'danger');
  assert.equal(tones('trace', 'VBA:Module:1 , HostAction        , ALERT("example")')[0], '');
  assert.equal(tones('detection', '  verdict: suspicious')[0], 'warning');
});

test('confirmed exploit fields are red, not an arbitrary CVE mention or negative flag', () => {
  assert.deepEqual(tones('summary', 'Features\n  exploit indicators: no\n  exploit indicators: yes'), ['heading', '', 'danger']);
  assert.deepEqual(tones('summary', 'Metadata\n  subject: CVE-2025-12345\nExploits\n  - CVE-2025-12345 at example'), ['heading', '', 'heading', 'danger']);
  assert.deepEqual(tones('structure', 'subject: CVE-2025-12345\nexploits:\n  - cve: CVE-2025-12345\nexploit_indicators: false'), ['', 'heading', 'danger', '']);
  assert.deepEqual(tones('detection', 'verdict: suspicious\nDetections:\n  - docu_cve_2025_12345_example\n  - docu_equation_editor_ole_object'), ['warning', '', 'danger', 'warning']);
});

test('warnings and suspicious flags are yellow; metadata and source remain neutral', () => {
  assert.deepEqual(tones('structure', 'warnings:\n- recovered stream\nfile:\n  name: recovery.doc\npossible_stomping: true\npossible_stomping: false'), ['heading', 'warning', 'heading', '', 'warning', '']);
  assert.deepEqual(tones('structure', '  warnings:\n    - recovered stream\n  subject: recovery'), ['heading', 'warning', '']);
  assert.deepEqual(tones('summary', 'Features\n  VBA project: yes\n  DDE indicators: no\nHints\n  - Review macros'), ['heading', 'warning', '', 'heading', 'warning']);
  assert.deepEqual(tones('trace', 'RuntimeWarning: incomplete model\nDOC:document, SemanticViolation, unsupported operation'), ['warning', 'warning']);
  for (const kind of ['source', 'json', 'crypto']) {
    assert.ok(tones(kind, 'RuntimeWarning\nCVE-2025-12345\nHostAction Shell("example")\nDocument').every(tone => tone === ''));
  }
});

test('only explicit host sinks are red, not every HostAction or an API name in text', () => {
  for (const action of [
    'Shell("example")',
    'EXEC("example")',
    'CALL("urlmon", "URLDownloadToFileA", ...)',
    'urlmon!URLDownloadToFileA(...)',
    'Object(WScript.Shell).Exec("example")',
    'CallByName(Object(WScript.Shell), "Run", "example", 0)',
    'stream[ADODB.Stream].SaveToFile("C:\\Temp\\example[.]exe", 2)',
    'FWRITE("example[.]vbs", "inert fixture")',
    'NormalTemplate.VBProject.VBComponents(1).CodeModule.InsertLines(...)',
  ]) assert.equal(tones('trace', `HostAction ${action}`)[0], 'danger', action);
  for (const action of [
    'ALERT("Shell(example)")',
    'ALERT("example, RuntimeWarning: quoted text")',
    'GetTempFileNameA("example", ...)',
    'CALL("Kernel32", "CreateDirectoryA", ...)',
    'RUN(Workbook.Module)',
    'FWRITE("notes.txt", "https://example.invalid/example.exe")',
    'CreateTextFile("notes.txt", true)',
  ]) assert.equal(tones('trace', `HostAction ${action}`)[0], '', action);
  assert.equal(tones('trace', 'CallEvaluation DownloadAndExecute()')[0], '');
  assert.equal(tones('trace', 'StringValue text -> "HostAction Shell(example)"')[0], '');
  assert.ok(highlightOutput('trace', saved('sylk/trace.txt')).every(line => line.tone === ''));
});

test('highlighting preserves every byte of the output text', () => {
  const text = '  <script>inert</script>\n"CVE-2025-12345"\n\n';
  for (const kind of ['summary', 'structure', 'trace', 'source', 'json', 'crypto', 'detection']) {
    assert.equal(highlightOutput(kind, text).map(line => line.text).join('\n'), text);
  }
});
