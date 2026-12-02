# docu-site

The [docu project website](https://docu-suite.github.io/) is a static Astro site. The [demo gallery](https://docu-suite.github.io/examples/) shows reviewed excerpts from native CLI runs. [Online analysis](https://docu-suite.github.io/analysis/) produces a static summary of the visitor's file in the browser, without uploading it. It does not run macro emulation.

## Local development

Use Node.js 22.12 or newer (CI uses Node.js 24). From the website root:

```sh
npm ci
npm run dev
```

Open the URL printed by Astro, normally `http://127.0.0.1:4321/`. The home page and gallery work without the engine or corpus checkout.

## Brand assets

[docu-transparent.svg](public/brand/docu-transparent.svg) is the editable mark used on the page. The generator frames the same drawing on dark green for favicons, home-screen icons and link previews. Use [docu-dark-green-512.png](public/brand/docu-dark-green-512.png) for a GitHub avatar. After editing the mark, run `npm run brand:generate` with ImageMagick 7 to regenerate both sets. The normal site build uses the checked-in assets and does not require ImageMagick.

## Saved demo cases

The [case inventory](src/data/demo-cases.json) defines the gallery and the CLI arguments shown with each output. The home page reuses one featured case. [Saved excerpts](src/data/cases/) contain reviewed text, not sample files. [Capture provenance](src/data/demo-provenance.json) ties each excerpt to the tool invocation, source revisions, and output hashes.

The gallery uses the core suite only. For structural exploit findings, see the `docu-file` output of the relevant case.

Follow the [demo-case skill](.agents/skills/demo-case/SKILL.md) to add a case or refresh its results against a new engine revision. It covers the required checkouts, private capture, review, and local publication. Do not put raw samples or unreviewed reports in this repository. The [highlighting rules](src/scripts/output-highlighting.ts) emphasize findings in the captured output; color is not a verdict on a document.

## Browser analysis

To enable local analysis, keep the [engine checkout](https://github.com/docu-suite/docu) at `../docu`. The commands assume the website checkout is named `docu-site`. Install the WASM target from the engine directory so rustup uses its pinned toolchain:

```sh
cd ../docu
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.126 --locked
node docu-wasm/build.mjs ../docu-site/public/wasm
cd ../docu-site
```

The generated bindings in `public/wasm/` are ignored by Git. Each file is analyzed in a fresh Web Worker. The result contains the native summary text and its JSON model; it is not a full `docu-file` report. The browser rejects files over 32 MiB and stops analysis after 20 seconds. The 256 MiB limit applies to WASM memory, not to the whole browser. Cancellation terminates the worker. A summary without indicators does not establish that the file is safe.

## Checks and deployment

```sh
npm run check
npm test
npm run build
npm run preview
```

The tests check demo provenance, excerpt selection, and highlighting. For viewer changes, also check case deep links, keyboard navigation, and mobile layout. For browser-analysis changes, check strict reruns and cancellation using a harmless local fixture.

The [GitHub Pages workflow](.github/workflows/deploy.yml) builds the engine's WASM module from `docu-suite/docu` on `master` and deploys `dist/` on pushes to the site's `master` branch or a manual run. Select **GitHub Actions** as the Pages source. The [Astro configuration](astro.config.mjs) serves the organization site at `/`, not `/docu-site/`.

Site code is licensed under Apache-2.0. Dependencies and bundled fonts retain their own licenses.
