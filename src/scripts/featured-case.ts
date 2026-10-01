import type { AnalysisResult } from '../data/analysis';
import { setupWorkbench } from './workbench';

const root = document.querySelector<HTMLElement>('[data-featured-case]');
if (root) {
  const example = JSON.parse(root.querySelector('[data-featured-data]')!.textContent!) as AnalysisResult;
  setupWorkbench(root, { mode: 'examples', examples: [example], syncHash: false });
  const output = root.querySelector<HTMLSelectElement>('[data-output]')!;
  const toggle = root.querySelector<HTMLButtonElement>('[data-slideshow-toggle]')!;
  const progress = root.querySelector<HTMLElement>('[data-slideshow-progress]')!;
  const interval = 10_000;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let autoplay = !motion.matches;
  let pageActive = true;
  let advancing = false;
  let frame: number | undefined;
  let previousTime: number | undefined;
  let elapsed = 0;

  function canAdvance() {
    return autoplay && !document.hidden && pageActive;
  }

  // One clock drives both the fill and slide changes; pausing preserves progress.
  function tick(time: number) {
    frame = undefined;
    if (!canAdvance()) { previousTime = undefined; return; }
    if (previousTime !== undefined) elapsed += time - previousTime;
    previousTime = time;
    if (elapsed >= interval) {
      elapsed = 0;
      output.selectedIndex = (output.selectedIndex + 1) % output.options.length;
      advancing = true;
      output.dispatchEvent(new Event('change'));
      advancing = false;
    }
    progress.style.transform = `scaleX(${elapsed / interval})`;
    frame = requestAnimationFrame(tick);
  }

  function schedule() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    previousTime = undefined;
    if (canAdvance()) frame = requestAnimationFrame(tick);
  }

  function updatePlayback() {
    toggle.setAttribute('aria-label', autoplay ? 'Pause automatic output switching' : 'Play automatic output switching');
    root!.querySelector<HTMLElement>('[data-pause-icon]')!.hidden = !autoplay;
    root!.querySelector<HTMLElement>('[data-play-icon]')!.hidden = autoplay;
    root!.querySelector('[data-playback-label]')!.textContent = autoplay ? 'Pause slideshow' : 'Play slideshow';
    schedule();
  }

  toggle.hidden = false;
  toggle.addEventListener('click', () => { autoplay = !autoplay; updatePlayback(); });
  output.addEventListener('change', () => {
    if (!advancing) {
      elapsed = 0;
      progress.style.transform = 'scaleX(0)';
      schedule();
    }
  });
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('pagehide', () => { pageActive = false; schedule(); });
  window.addEventListener('pageshow', () => { pageActive = true; schedule(); });
  motion.addEventListener('change', () => { if (motion.matches) autoplay = false; updatePlayback(); });
  updatePlayback();
}
