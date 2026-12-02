import type { AnalysisResult, Artifact, OutputKind } from '../data/analysis';
import { highlightOutput } from './output-highlighting';

type Phase = 'idle' | 'loading' | 'ready' | 'error' | 'cancelled';
type BrowserReport = { summary: { file_name: string; size: number; format: string }; output: string };

type WorkbenchConfig = { mode: 'examples'; examples: AnalysisResult[]; syncHash?: boolean } | { mode: 'file' };

export function setupWorkbench(root: HTMLElement, config: WorkbenchConfig) {
  const { mode } = config;
  const examples = config.mode === 'examples' ? config.examples : [];
  const element = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-case-tab]')];
  const output = element<HTMLSelectElement>('output');
  const strict = element<HTMLInputElement>('strict');
  const fileInput = element<HTMLInputElement>('file');
  const copyButton = root.querySelector<HTMLButtonElement>('[data-copy-output]');
  const downloadButton = root.querySelector<HTMLButtonElement>('[data-download]');
  const copyLabel = root.querySelector<HTMLElement>('[data-copy-label]');
  const status = root.querySelector<HTMLElement>('[data-status]');
  const source = root.querySelector<HTMLAnchorElement>('[data-source]');
  const selections = new Map<string, OutputKind>();
  let index = 0;
  let userResult: AnalysisResult | null = null;
  let selectedFile: File | null = null;
  let phase: Phase = 'idle';
  let phaseText = '';
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  let dragDepth = 0;

  function currentResult() { return mode === 'examples' ? examples[index] : userResult; }
  function currentArtifact(): Artifact | undefined {
    const result = currentResult();
    return result?.artifacts.find(item => item.kind === (selections.get(result.id) ?? result.initial));
  }

  function address() {
    if (config.mode !== 'examples' || config.syncHash === false) return;
    const suffix = `case-${examples[index].id}-${currentArtifact()?.kind ?? examples[index].initial}`;
    history.replaceState(null, '', `#${suffix}`);
  }

  function render() {
    const result = currentResult();
    const isExample = mode === 'examples';
    tabs.forEach((tab, tabIndex) => {
      tab.setAttribute('aria-selected', String(tabIndex === index));
      tab.tabIndex = tabIndex === index ? 0 : -1;
    });
    const panel = element('panel');
    panel.setAttribute('role', isExample && tabs.length ? 'tabpanel' : 'region');
    if (isExample) {
      panel.setAttribute('aria-labelledby', tabs[index]?.id ?? element('title').id);
      panel.removeAttribute('aria-label');
    } else {
      panel.removeAttribute('aria-labelledby');
      panel.setAttribute('aria-label', 'Your document analysis');
    }
    const title = result?.title ?? selectedFile?.name ?? 'Open an Office document';
    element('title').textContent = title;
    element('title').title = result?.name ?? title;
    root.querySelector('[data-detail]')?.replaceChildren(result?.detail ?? 'Browser analysis / 32 MiB maximum');
    if (!isExample) element('clear').hidden = !selectedFile;
    root.querySelector('[data-note]')?.replaceChildren(result?.note ?? 'Static summary only. No upload or execution. Limits: 32 MiB, 20 seconds, 256 MiB WASM memory. A summary is not a safety verdict.');
    output.replaceChildren();
    for (const artifact of result?.artifacts ?? []) output.add(new Option(artifact.label, artifact.kind));
    if (result) output.value = selections.get(result.id) ?? result.initial;
    else output.add(new Option('docu / summary', 'summary'));
    output.disabled = !result;
    root.setAttribute('aria-busy', String(mode === 'file' && phase === 'loading'));
    renderOutput();
  }

  function renderOutput() {
    const artifact = currentArtifact();
    element('content').hidden = !artifact;
    element('empty').hidden = !!artifact;
    for (const button of [copyButton, downloadButton]) if (button) button.disabled = !artifact;
    if (source) {
      source.hidden = !artifact?.source;
      if (artifact?.source) source.href = artifact.source;
      else source.removeAttribute('href');
    }
    copyLabel?.replaceChildren('Copy output');
    clearTimeout(copyTimer);
    if (artifact) {
      element('command').textContent = artifact.command;
      element('prompt').hidden = artifact.kind === 'source' || artifact.kind === 'json' || (mode === 'file' && strict.checked);
      const text = artifact.text.length > 64_000 ? `${artifact.text.slice(0, 64_000)}\n[Display shortened.${downloadButton ? ' Download output for the full result.' : ''}]` : artifact.text;
      const code = element('text');
      const fragment = document.createDocumentFragment();
      const lines = highlightOutput(artifact.kind, text);
      for (const [index, line] of lines.entries()) {
        const span = document.createElement('span');
        // Highlight the saved text without interpreting any sample content as HTML.
        span.className = line.tone ? `output-line-${line.tone}` : '';
        span.textContent = line.text + (index < lines.length - 1 ? '\n' : ''); fragment.append(span);
      }
      code.replaceChildren(fragment);
      status?.replaceChildren(artifact.caption);
    } else {
      element('text').replaceChildren();
      element('command').textContent = '';
      element('empty-title').textContent = phase === 'error' ? 'Analysis unavailable'
        : phase === 'loading' ? 'Analyzing your file' : phase === 'cancelled' ? 'Analysis cancelled' : 'Drop your document here';
      element('empty-detail').textContent = phaseText || 'Or open a file above. Nothing is uploaded.';
      element('empty').toggleAttribute('data-error', phase === 'error');
      element('empty-detail').setAttribute('role', phase === 'error' ? 'alert' : 'presentation');
      element('cancel').hidden = phase !== 'loading';
      status?.replaceChildren(phase === 'loading' ? phaseText : phase === 'error' ? 'No result' : 'Ready for a document');
    }
    element('surface').scrollTop = 0;
    element('surface').scrollLeft = 0;
  }

  function stopWorker() {
    generation++;
    worker?.terminate(); worker = undefined;
    clearTimeout(timer);
    strict.disabled = false;
  }
  function fail(message: string) {
    stopWorker(); userResult = null; phase = 'error'; phaseText = message;
    if (mode === 'file') render();
  }
  async function analyze(file: File) {
    stopWorker(); selectedFile = file; userResult = null;
    selections.delete('user'); phase = 'loading'; phaseText = 'Loading local engine...';
    render(); address();
    if (file.size > 32 * 1024 * 1024) return fail('This file exceeds 32 MiB. Use the CLI for larger documents.');
    if (typeof WebAssembly === 'undefined' || typeof Worker === 'undefined') return fail('This browser does not support WebAssembly workers.');
    strict.disabled = true;
    const current = generation;
    const strictMode = strict.checked;
    timer = setTimeout(() => fail('Analysis exceeded 20 seconds and was stopped. Use the CLI for this document.'), 20_000);
    try {
      const bytes = await file.arrayBuffer();
      if (current !== generation) return;
      worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (current !== generation) return;
        if (data.type === 'phase') {
          phaseText = data.text;
          if (mode === 'file') renderOutput();
          return;
        }
        if (data.type === 'error') { fail(data.message); return; }
        if (data.type !== 'result') return;
        try {
          const report = JSON.parse(data.json) as BrowserReport;
          if (typeof report.output !== 'string' || typeof report.summary?.file_name !== 'string') throw new Error('Invalid report');
          const caption = `Local result / ${Math.round(data.elapsed)} ms / ${(data.memory / 1048576).toFixed(1)} MiB WASM`;
          userResult = {
            id: 'user', name: file.name, title: file.name,
            detail: `${report.summary.format.toUpperCase()} / ${report.summary.size.toLocaleString()} bytes / ${strictMode ? 'strict' : 'tolerant'}`,
            initial: 'summary',
            note: 'Analyzed locally. No upload or execution. Browser mode provides static summaries only; missing indicators do not prove safety.',
            artifacts: [
              { kind: 'summary', label: 'docu / summary', command: strictMode ? 'DocumentSummary (strict)' : `docu ${JSON.stringify(file.name)}`, text: report.output, caption },
              { kind: 'json', label: 'Summary / JSON', command: 'DocumentSummary', text: JSON.stringify(report.summary, null, 2), caption },
            ],
          };
          stopWorker(); phase = 'ready'; phaseText = '';
          if (mode === 'file') render();
        } catch { fail('The engine returned an invalid report.'); }
      };
      worker.onerror = event => {
        event.preventDefault();
        if (current === generation) fail('Unable to load or run the local engine. Reload the page or use the CLI.');
      };
      worker.postMessage({ base: import.meta.env.BASE_URL, name: file.name, bytes, strict: strictMode }, [bytes]);
    } catch (error) {
      if (current === generation) fail(error instanceof Error ? error.message : String(error));
    }
  }

  output.addEventListener('change', () => {
    const result = currentResult();
    if (result) selections.set(result.id, output.value as OutputKind);
    renderOutput(); address();
  });
  function selectCase(next: number, focus = false) {
    index = (next + examples.length) % examples.length;
    render(); address();
    if (focus) tabs[index].focus();
  }
  tabs.forEach((tab, tabIndex) => {
    tab.addEventListener('click', () => selectCase(tabIndex));
    tab.addEventListener('keydown', event => {
      const columns = getComputedStyle(element('case-tabs')).gridTemplateColumns.split(/\s+/).length;
      const next = event.key === 'ArrowRight' ? tabIndex + 1
        : event.key === 'ArrowLeft' ? tabIndex - 1
        : event.key === 'ArrowDown' ? tabIndex + columns
        : event.key === 'ArrowUp' ? tabIndex - columns
        : event.key === 'Home' ? 0
        : event.key === 'End' ? examples.length - 1 : null;
      if (next === null) return;
      event.preventDefault(); selectCase(next, true);
    });
  });
  copyButton?.addEventListener('click', async () => {
    const artifact = currentArtifact(); if (!artifact) return;
    try {
      await navigator.clipboard.writeText(artifact.text);
      copyLabel?.replaceChildren('Copied');
      status?.replaceChildren('Output copied');
    } catch { status?.replaceChildren('Clipboard unavailable. Select the output to copy it.'); }
    copyTimer = setTimeout(() => { copyLabel?.replaceChildren('Copy output'); const active = currentArtifact(); if (active) status?.replaceChildren(active.caption); }, 1800);
  });
  downloadButton?.addEventListener('click', () => {
    const artifact = currentArtifact(); if (!artifact) return;
    const extension = artifact.kind === 'json' ? 'json' : artifact.kind === 'structure' ? 'yml' : 'txt';
    const url = URL.createObjectURL(new Blob([artifact.text], { type: extension === 'json' ? 'application/json' : 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `docu-${artifact.kind}.${extension}`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  if (mode === 'file') {
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0]; fileInput.value = ''; if (file) void analyze(file);
    });
    strict.addEventListener('change', () => { if (selectedFile) void analyze(selectedFile); });
    const cancelAnalysis = () => { stopWorker(); phase = 'cancelled'; phaseText = 'The worker was stopped. You can open another file.'; render(); };
    element('cancel').addEventListener('click', cancelAnalysis);
    element('clear').addEventListener('click', () => { stopWorker(); selectedFile = null; userResult = null; phase = 'idle'; phaseText = ''; render(); });
    root.addEventListener('dragenter', event => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault(); dragDepth++; element('drop-overlay').hidden = false;
    });
    root.addEventListener('dragover', event => { event.preventDefault(); });
    root.addEventListener('dragleave', event => { event.preventDefault(); if (--dragDepth <= 0) { dragDepth = 0; element('drop-overlay').hidden = true; } });
    root.addEventListener('drop', event => {
      event.preventDefault(); dragDepth = 0; element('drop-overlay').hidden = true;
      const files = event.dataTransfer?.files;
      if (files?.length !== 1) { fail('Choose one document at a time.'); return; }
      void analyze(files[0]);
    });
    // A page restored from the back/forward cache must not show a stopped worker as busy.
    window.addEventListener('pagehide', () => { if (phase === 'loading') cancelAnalysis(); else stopWorker(); });
  }
  window.addEventListener('dragover', event => event.preventDefault());
  window.addEventListener('drop', event => event.preventDefault());
  window.addEventListener('pagehide', () => clearTimeout(copyTimer));

  function fromHash() {
    if (mode !== 'examples') { render(); return; }
    if (location.hash === '#try-docu') {
      location.replace(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/analysis/${location.search}`);
      return;
    }
    // Keep bookmarks to retired detector outputs on the same case.
    const hash = location.hash.replace(/-detection$/, '-structure');
    const target = examples.findIndex(item => hash === `#case-${item.id}` || item.artifacts.some(artifact => hash === `#case-${item.id}-${artifact.kind}`));
    if (target >= 0) {
      index = target;
      const example = examples[index];
      const artifact = example.artifacts.find(item => hash === `#case-${example.id}-${item.kind}`);
      selections.set(example.id, artifact?.kind ?? example.initial);
      if (hash !== location.hash) address();
    } else if (/^#panel-(pcode|source|evidence)$/.test(location.hash)) {
      index = examples.findIndex(item => item.id === 'stomping');
      selections.set('stomping', location.hash === '#panel-pcode' ? 'trace' : location.hash === '#panel-source' ? 'source' : 'structure');
    } else if (location.hash !== '#analysis') { render(); return; }
    render();
    requestAnimationFrame(() => (target >= 0 ? element('panel') : root).scrollIntoView({ block: 'start' }));
  }
  if (config.mode === 'examples' && config.syncHash === false) render();
  else {
    fromHash();
    window.addEventListener('hashchange', fromHash);
  }
}
