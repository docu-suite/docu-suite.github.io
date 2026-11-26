---
name: demo-case
description: Add or refresh docu-site demo cases from a corpus SHA-256 using current native docu CLI results. Use for new gallery samples, refreshing existing outputs after engine changes, and verifying demo commands, excerpts, and provenance.
---

# Prepare a demo case

The website lives beside `../docu`; its corpus is `../docu/docu-set/tests/public/<sha256>/`. Detection outputs additionally require the sibling `../docu-detect` repository. Read this site's AGENTS.md and the relevant engine/corpus/detector AGENTS.md files. Use the corpus investigation skill for missing samples or engine bugs, not as a reason to expand a website refresh into an engine refactor.

## 1. Identify the case and its claim

Read `case.yml`, the saved outputs, and the existing entry in `src/data/demo-cases.json`. Verify the sample SHA-256, format, environment settings, passwords, explicit entrypoints, and why the example is useful. A hash alone is not a downloadable sample. If the case/archive is absent or quarantined, report that blocker; never weaken protections.

For a new example, add an inventory entry with a stable `id`, the SHA-256 in `name`, a filename `extension`, concise `title`, `detail`, `note`, `initial` output kind, and artifact entries. Each artifact has `kind`, `file`, `caption`, `source`, and `run: { tool, args }`. Put exactly one `{sample}` placeholder in the argument array; never construct a shell command from sample text. Commands displayed by the viewer are derived from these same arguments. Keep an existing case's id to preserve deep links.

## 2. Build the selected engine revision

From `../docu`, use the pinned toolchain and the normal build configuration:

```sh
cargo build --workspace --bins --locked
cargo build --manifest-path docu-set/Cargo.toml --bin inspect_case --target-dir target --locked
```

For examples with detection output, also build from `../docu-detect`:

```sh
cargo build --workspace --bins --locked
```

The capture script reads analysis binaries from `../docu/target/debug/` and the detector from `../docu-detect/target/debug/`. Do not use a stale detector executable left in the old engine target directory. Do not use a stale executable after changing sources. Fix local toolchain configuration as described in the engine's CONTRIBUTING.md, not by changing global settings. Capture metadata records the commit, dirty state, source fingerprint, and binary hashes for the relevant repositories; a dirty checkout is not the same as its HEAD commit. A repository without any commits is recorded with a null commit and its source fingerprint.

## 3. Capture native output outside the repositories

From the website root, choose a new private review directory outside the website, engine (including its nested corpus), and detector checkouts. Its parent directory must already exist:

```sh
node .agents/skills/demo-case/scripts/capture.mjs --case <id-or-sha256> --out <review-directory>
node .agents/skills/demo-case/scripts/capture.mjs --all --out <another-review-directory>
```

The script reads the `inspect_case --summary-json --include-sample` export in memory, verifies the decoded bytes against the case hash, then writes a temporary input file for the native CLIs. It removes the temporary files after capture. The sample export must never be saved or published. Raw stdout/stderr and capture metadata stay in the private review directory. No Office, macro payload, reported command, or remote URL is executed. Inspect CLI failures and stderr; a failed result must not be replaced with an old successful listing.

Use `docu` for the summary, `docu-file` for structure, `docu-emul` for unified behavior, `docu-vba` without emulation flags for source extraction, and the specific crypto/detection command when useful. Demo commands show ordinary CLI usage: do not add `--strict` or `--strict-semantics`. Those are corpus test gates, not website capture defaults. CLI invocations do not automatically inherit `case.yml`: explicitly carry over relevant options. For example, a date-gated trace needs `--env day=25`, and decrypting a fixture needs its password. Keep encryption recognition and decrypted inspection distinct. Do not add redundant isolated emulation when the unified trace already demonstrates the behavior.

This capture path does not modify corpus goldens. If corpus snapshots themselves need updating, follow docu-set's review-snapshots skill separately, select exact cases, and review those changes before accepting them.

## 4. Review, excerpt, and defang

Read the complete relevant results, including diagnostics. Compare them with the old demo and the case claim. Preserve warnings about recovery, preview, inferred entrypoints, unresolved values, and limits. If the old effect no longer reproduces, correct the description and show the limitation; do not invent a cleaner trace or silently change the file.

Store reviewed text under `src/data/cases/<id>/`. Keep short outputs complete. For large outputs, select original lines in their original order, keeping structural parents so fields retain their ownership. The helper includes gaps shorter than 20 lines, including at the beginning and end; only larger omissions get markers. Review those restored lines too. Mark omitted records and shortened values explicitly. Defang URL schemes, domains/IPs, and executable commands; never publish contiguous usable payload scripts or long encoded payloads. Do not replace evidence with newly written pseudo-output. Use the shared excerpt helper in `scripts/excerpt.mjs` so line selection and transformations remain reproducible, then inspect its output manually: automated masking is not a guarantee.

Record each artifact in `src/data/demo-provenance.json`: capture version metadata, invocation, SHA-256 of native stdout/stderr, expanded one-based line ranges, and the published-text SHA-256. The helper preserves the original stdout ordering and inserts omission markers. Keep the exact capture metadata even if the private review directory is later removed. The publisher updates captions to distinguish complete output from an excerpt. Link to the corpus case for independently captured output, not to a different corpus snapshot presented as identical.

Create a private selections JSON mapping each reviewed case id to all of its artifact filenames and their ordered inclusive line ranges, for example `{"example-id":{"summary.txt":[[1,24]],"trace.txt":[[1,5],[20,24]]}}`. Select ranges from the new capture, not from an older provenance record. Preview the ranges, then publish them locally:

```sh
node .agents/skills/demo-case/scripts/publish.mjs --review <capture-directory> --selections <reviewed-ranges.json>
```

This updates the selected text files, inventory captions, and provenance, not Git or the hosted site. It rejects failed captures, changed command arguments, any nonempty stderr, omitted trace diagnostics checked by the publisher, and invalid ranges. Reading stderr does not override the check. Review the resulting text and diff before accepting it. Updating the excerpt transformation itself requires refreshing affected outputs and their provenance.

Published-text and excerpt-helper hashes use LF line endings so Git's Windows checkout conversion does not invalidate them; native stdout/stderr hashes retain the captured bytes.

## 5. Verify the result

```sh
npm run check
npm test
npm run build
```

Check every affected case and output in `/examples/#case-<id>-<kind>` at desktop and mobile widths: no missing text, lost warnings, overflowing page layout, or stale commands. Check selection, copy/download controls, and text-only rendering. If `stomping` changes, also inspect the home-page hero, which reuses it. The sample requests PuTTY; that request is not evidence that PuTTY is malicious. Do not change highlighting rules just to make a particular sample look more malicious.

Report cases refreshed, observed changes in claims/behavior, failures or limitations, checks run, and whether the corpus or engine was changed. A successful build does not prove the analytical claim.
