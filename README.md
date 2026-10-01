# docu-site

The static project website for [docu](https://github.com/docu-suite/docu), built with Astro and hosted at [docu-suite.github.io](https://docu-suite.github.io/). Website sources live in [docu-suite/docu-suite.github.io](https://github.com/docu-suite/docu-suite.github.io). Separate demo and online-analysis pages use a shared bounded output viewer for saved case results and local WASM analysis of a visitor's document.

## Local development

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open the URL printed by Astro, normally `http://127.0.0.1:4321/`. The site is served from the root path, without a repository-name prefix.

```sh
npm run check
npm test
npm run build
npm run preview
```

## Content

The home page introduces the suite, formats and installation. `/examples/` contains the Demo cases gallery; `/analysis/` provides Online analysis of the visitor's file. The shared layout provides page navigation and highlights the current page. Home-page links lead directly to the two pages. The online-analysis page does not load the saved case inventory or artifact text.

The home-page hero places the project introduction beside one featured case from Demo cases. The introduction starts with the suite labels and keeps the file-analysis button at the bottom. The shared `ResultViewer` shows the same saved outputs, with a compact case-title bar linking to the full case in the gallery. The hero omits the description, status/source footer and copy/download buttons. Its toolbar fills from left to right over ten seconds before advancing the output, with an explicit play/pause control. Hover, clicks, keyboard focus and page scrolling do not pause playback. Choosing an output manually starts a fresh interval without changing the play/pause state. Browser visibility and page lifecycle suspend frame updates while inactive; reduced-motion preferences disable autoplay. Only that case's data reaches the home-page browser; no WASM analysis runs automatically. Without JavaScript, the initial saved output remains readable. Homepage playback does not change the URL or selected case.

`src/data/demo-cases.json` defines the example inventory and native tool arguments. `src/data/analysis.ts` adapts it to the shared `AnalysisResult` / `Artifact` model and derives displayed commands from those arguments. Saved text lives in `src/data/cases/`: native summaries, selected structure fields, trace excerpts and extracted source. All case titles are visible in a responsive, multi-row tab list above the shared output viewer. Tabs support arrow keys and Home/End; switching cases preserves each case's selected output. The case explanation or local-analysis scope note appears directly below the document title. Output lines never wrap; the output pane scrolls horizontally and vertically.

The gallery includes 18 cases: source VBA and document context, VBA stomping and P-code recovery, embedded PowerPoint, XLM downloaders and runtime string builders, date-dependent emulation, RC4 encryption, mixed VBA/XLM, Equation, LNK, RTF, SYLK, CSV DDE, Publisher, MSG and EML. The collection mixes in-the-wild samples, public demonstrations and test fixtures; not every example is malware.

Output colors follow the format-aware rules in `src/scripts/output-highlighting.ts`, shared by all viewers. Yellow marks analysis warnings, suspicious flags and follow-up hints. Red marks reported exploit findings and explicit high-risk host operations: download requests, response-body staging, executable/script writes, process launches and VBA code injection. A generic `HostAction`, a macro call or a CVE mentioned in metadata is not enough for red. Blue is reserved for section headings in `docu` summaries and `docu-file` structures. Other text, including source code, JSON and ordinary trace events, stays neutral. These colors emphasize reported evidence; they are not a separate detection engine or a verdict on the whole file.

All saved outputs are captured from the native CLI commands shown in the viewer, including the embedded-PowerPoint trace. Summaries use the same Rust renderer as WASM. Excerpts preserve selected original lines in order; omissions and shortened values are marked, and network indicators and executable command spellings are defanged. Source links point to the corpus cases. `src/data/demo-provenance.json` records engine/corpus revisions and dirty state, source and binary fingerprints, exact arguments, native-output hashes, selected line ranges, and published-text hashes. New detection captures also record the separate detector revision: keep [docu-detect](https://github.com/docu-suite/docu-detect) beside `docu` and `docu-site` and build its CLI before refreshing those examples. Existing capture records retain their original provenance.

Keep new examples tied to a corpus hash and artifact. Distinguish literal excerpts from explanatory summaries. Keep confidence and recovery warnings visible. Do not add raw samples or executable payloads to this repository. Live analysis currently offers a native text summary and its JSON model, not the structure and emulation outputs available in prepared examples.

For adding or refreshing cases, follow the [demo-case skill](.agents/skills/demo-case/SKILL.md). Its capture helper reads the existing corpus through `inspect_case`, verifies sample hashes, and runs native CLI tools without executing payloads. Full reports stay in a private directory outside the repositories. The publish helper applies reviewed line selections and defanging, updates provenance, and leaves corpus goldens untouched. This is a review workflow, not automatic snapshot acceptance or a deployment command.

## Browser analysis experiment

Clone [docu-suite/docu](https://github.com/docu-suite/docu) into `../docu` next to this repository and build its WASM module before starting Astro:

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.126 --locked
node ../docu/docu-wasm/build.mjs ./public/wasm
```

Generated bindings live in ignored `public/wasm/`. The online-analysis page lazy-loads this module into a fresh Worker for each file. `analyze_report` returns both the canonical summary and native CLI text from one parse. No file bytes are uploaded or persisted; the selected file and results stay in page memory. File-derived strings are rendered as text, not HTML or active links. Strict parsing is optional; changing it reruns the selected file. Errors remain visible. Leaving the page stops an active Worker; reloading or opening a fresh analysis page starts with no file selected.

The prototype rejects inputs over 32 MiB, terminates analysis after 20 seconds (including module loading), and caps WASM linear memory at 256 MiB. JavaScript buffers and browser overhead are additional. Cancellation terminates the Worker, including synchronous parsing. JSON output is limited to 16 million characters, and long visible results are clipped; download the JSON for the full accepted result. No complete shared recursion/decompression work budget exists yet, so this is an experiment, not a hardened hostile-file service. A summary without indicators is not a clean verdict.

The featured sample is a public stomping demonstration that requests PuTTY; it must not be described as evidence that PuTTY is malicious.

## GitHub Pages

The site is configured for `https://docu-suite.github.io/`. Enable **Settings > Pages > Build and deployment > Source: GitHub Actions** in the `docu-suite/docu-suite.github.io` repository. The included workflow checks out `docu-suite/docu` from `master`, builds the WASM module, then checks, builds and publishes the site on pushes to `master` or through a manual workflow run. The engine repository must be publicly accessible for this checkout. The local project name remains `docu-site`; it is not part of the published URL.

For a custom domain, update `site` and `base` in `astro.config.mjs`, configure the domain in GitHub Pages and add the required DNS records. Internal asset URLs derive from the configured base path. Build output is in `dist/` and can also be hosted by another static web server.

## Verification

Check all three pages, active-page markers, desktop and mobile tab layouts, all 18 examples, keyboard tab selection, output selection, copy/download controls, internal horizontal scrolling, strict reruns, cancellation, resource limits and the mobile menu. `/examples/#case-stomping-source` links to a particular case output; `/examples/#case-date-gate-trace` includes the explicit day setting. `/analysis/` opens the local file analyzer. Old `#try-docu` links on the home or examples page redirect to `/analysis/`; previous home-page case links redirect to the matching examples-page fragment. Verify that gallery pages do not start WASM workers and that the analysis page does not load saved case data. Verify root-path navigation, asset and WASM loading, and canonical URLs in the production build as well as the development preview. Compare downloaded live JSON and summary text against native `inspect_case --summary-json` results.

Site code is Apache-2.0 licensed. Dependencies and bundled fonts retain their respective licenses. Source sample references do not imply ownership of the referenced material.
