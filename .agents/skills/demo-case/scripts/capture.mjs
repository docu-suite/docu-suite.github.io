import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  site: { type: 'string' }, docu: { type: 'string' }, out: { type: 'string' },
  case: { type: 'string' }, all: { type: 'boolean' },
} });
if (!values.out || Boolean(values.case) === Boolean(values.all)) {
  throw new Error('Usage: node capture.mjs --out <new-private-directory> (--case <id-or-sha256> | --all) [--docu <checkout>]');
}
const site = realpathSync(values.site ?? fileURLToPath(new URL('../../../../', import.meta.url)));
const docu = realpathSync(values.docu ?? path.join(site, '../docu'));
const detectorPath = path.join(docu, '../docu-detect');
const corpus = realpathSync(path.join(docu, 'docu-set'));
const output = path.resolve(values.out);
const within = (parent, child) => {
  const relative = path.relative(parent, child);
  return !relative || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
};
if (existsSync(output)) throw new Error('Use a new output directory; do not overwrite a previous review.');
const actualOutput = path.join(realpathSync(path.dirname(output)), path.basename(output));
const repositories = [site, docu, existsSync(detectorPath) ? realpathSync(detectorPath) : path.resolve(detectorPath)];
if (repositories.some(root => within(root, actualOutput))) throw new Error('Raw reports must stay outside the website, engine, and detector repositories.');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const executable = tool => path.join(tool === 'docu-detect' ? detectorPath : docu, 'target/debug', `${tool}${process.platform === 'win32' ? '.exe' : ''}`);
const allowed = new Set(['docu', 'docu-file', 'docu-emul', 'docu-vba', 'docu-crypto', 'docu-detect']);
const cases = JSON.parse(readFileSync(path.join(site, 'src/data/demo-cases.json'), 'utf8'))
  .filter(c => values.all || c.id === values.case || c.name === values.case);
if (!cases.length) throw new Error('No demo case matches the requested id/hash.');
for (const c of cases) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.id) || !/^[a-f0-9]{64}$/.test(c.name) || !/^[a-z0-9]+$/.test(c.extension)) throw new Error('Invalid case identity.');
  for (const a of c.artifacts) {
    if (!/^[a-z0-9-]+\.(txt|yml|vba)$/.test(a.file) || !allowed.has(a.run.tool)) throw new Error(`Unsupported artifact in ${c.id}`);
    if (!a.run.args.every(arg => typeof arg === 'string') || a.run.args.filter(arg => arg === '{sample}').length !== 1) throw new Error(`Expected one sample argument in ${c.id}/${a.file}`);
  }
}

function run(program, args, cwd, maxBuffer = 64 * 1024 * 1024) {
  const result = spawnSync(program, args, { cwd, encoding: 'utf8', windowsHide: true, shell: false, timeout: 120_000, maxBuffer });
  return { status: result.status, signal: result.signal, error: result.error?.message, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}
function git(root, args) {
  const result = run('git', args, root);
  if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr}`);
  return result.stdout;
}
function revision(root) {
  const files = [...new Set(git(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0'))]
    .filter(file => /\.(rs|proto(?:\.in)?|yar|toml|lock)$/.test(file) && existsSync(path.join(root, file))).sort();
  const hash = createHash('sha256');
  for (const file of files) hash.update(file).update('\0').update(sha256(readFileSync(path.join(root, file)))).update('\n');
  const head = run('git', ['rev-parse', '--verify', '--quiet', 'HEAD'], root);
  if (head.status !== 0 && head.status !== 1) throw new Error(`Unable to read repository HEAD: ${head.stderr}`);
  return { commit: head.status === 0 ? head.stdout.trim() : null, dirty: Boolean(git(root, ['status', '--porcelain']).trim()), sourceSha256: hash.digest('hex') };
}

const tools = [...new Set(['inspect_case', ...cases.flatMap(c => c.artifacts.map(a => a.run.tool))])].sort();
const detector = tools.includes('docu-detect') ? revision(realpathSync(detectorPath)) : undefined;
const provenance = {
  capturedAt: new Date().toISOString(), engine: revision(docu), corpus: revision(corpus),
  ...(detector ? { detector } : {}),
  binaries: Object.fromEntries(tools.map(tool => [tool, sha256(readFileSync(executable(tool)))])),
};
mkdirSync(output, { mode: 0o700 });
writeFileSync(path.join(output, 'run.json'), JSON.stringify(provenance, null, 2) + '\n');
const temporary = mkdtempSync(path.join(realpathSync(tmpdir()), 'docu-demo-samples-'));
const failures = [];
try {
  for (const c of cases) {
    const directory = path.join(output, c.id);
    mkdirSync(directory);
    const metadata = readFileSync(path.join(corpus, 'tests/public', c.name, 'case.yml'));
    const exported = run(executable('inspect_case'), [c.name, '--summary-json', '--include-sample'], docu, 192 * 1024 * 1024);
    if (exported.status !== 0 || exported.error) {
      // Never persist a failed export's stdout: it may contain original sample bytes.
      writeFileSync(path.join(directory, 'error.json'), JSON.stringify({ status: exported.status, error: exported.error, stderr: exported.stderr }, null, 2));
      failures.push(`${c.id}/sample-export`);
      console.error(`${c.id}: sample export failed (${exported.error ?? exported.status})`);
      continue;
    }
    const json = JSON.parse(exported.stdout);
    if (!json.sample_base64) throw new Error(`Sample export missing for ${c.id}`);
    const sample = Buffer.from(json.sample_base64, 'base64');
    if (sha256(sample) !== c.name) throw new Error(`Sample hash mismatch for ${c.id}`);
    const filename = `${c.name}.${c.extension}`;
    const samplePath = path.join(temporary, filename);
    writeFileSync(samplePath, sample, { mode: 0o600 });
    writeFileSync(path.join(directory, 'case.json'), JSON.stringify({ id: c.id, sha256: c.name, metadataSha256: sha256(metadata) }, null, 2) + '\n');
    for (const artifact of c.artifacts) {
      const args = artifact.run.args.map(arg => arg === '{sample}' ? filename : arg);
      const result = run(executable(artifact.run.tool), args, temporary);
      writeFileSync(path.join(directory, `${artifact.file}.json`), JSON.stringify({ ...artifact.run, ...result }, null, 2) + '\n');
      if (result.status !== 0 || result.error) failures.push(`${c.id}/${artifact.file}`);
      console.log(`${c.id}/${artifact.file}: exit=${result.status}, ${result.stdout.length} chars${result.stderr ? ', stderr captured' : ''}`);
    }
    rmSync(samplePath);
  }
} finally {
  // Only this process's newly created sample directory may be removed.
  if (path.dirname(temporary) !== realpathSync(tmpdir()) || !path.basename(temporary).startsWith('docu-demo-samples-')) throw new Error('Unexpected cleanup path.');
  rmSync(temporary, { recursive: true, force: true });
}
if (JSON.stringify(revision(docu)) !== JSON.stringify(provenance.engine) || JSON.stringify(revision(corpus)) !== JSON.stringify(provenance.corpus) || (detector && JSON.stringify(revision(detectorPath)) !== JSON.stringify(detector))) {
  throw new Error('Source checkout changed during capture; recapture before publishing.');
}
if (failures.length) {
  console.error(`Review failed captures: ${failures.join(', ')}. Never publish stale output as a replacement.`);
  process.exitCode = 1;
}
