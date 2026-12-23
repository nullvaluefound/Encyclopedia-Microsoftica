import { spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import type { Page } from '@playwright/test';

export const profile = {
  width: 1366, height: 768, runs: 5, cores: 4,
  downstreamMbps: 10, upstreamMbps: 1, latencyMs: 40,
  networkCache: false, measurement: 'cold Chromium, Event Timing and two-frame ceiling',
};

// Restrict just the benchmark launcher and its future child processes. The
// synthetic CDP hardwareConcurrency value alone does not restrict scheduling.
export function constrainBenchmark(): string {
  if (process.argv.includes('--affinity-applied')) return 'Windows child-process affinity restricted to four logical CPUs';
  if (process.platform !== 'win32' || availableParallelism() <= profile.cores) {
    return `Host capacity ${availableParallelism()} logical CPUs, CDP reports four`;
  }
  const result = spawnSync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-Command',
    `$ErrorActionPreference = 'Stop'
$bench = [Diagnostics.Process]::GetCurrentProcess()
$remainingMask = $bench.ProcessorAffinity.ToInt64()
$benchMask = [long]0
for ($coreIndex = 0; $coreIndex -lt 4; $coreIndex++) {
  $oneCore = $remainingMask -band (-$remainingMask)
  if ($oneCore -eq 0) { throw 'Four available processors required' }
  $benchMask = $benchMask -bor $oneCore
  $remainingMask = $remainingMask -bxor $oneCore
}
$bench.ProcessorAffinity = [IntPtr]$benchMask
if ($bench.ProcessorAffinity.ToInt64() -ne $benchMask) { throw 'Could not pin the test launcher' }
& $env:ATLAS_BENCH_NODE $env:ATLAS_BENCH_SCRIPT '--affinity-applied'
exit $LASTEXITCODE`,
  ], {
    env: { ...process.env, ATLAS_BENCH_NODE: process.execPath, ATLAS_BENCH_SCRIPT: process.argv[1] },
    stdio: 'inherit', windowsHide: true,
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

declare global {
  interface Window {
    atlasMetrics: {
      lcp: number;
      opening: number;
      ready: number;
      editor: number;
      events: { name: string; at: number; duration: number; interactionId: number }[];
      tasks: { at: number; duration: number }[];
      frames: { at: number; duration: number }[];
      policyViolations: string[];
    };
  }
}

export async function instrument(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: profile.latencyMs,
    downloadThroughput: profile.downstreamMbps * 125000,
    uploadThroughput: profile.upstreamMbps * 125000,
  });
  await cdp.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: profile.cores });
  await page.addInitScript(() => {
    const metrics: Window['atlasMetrics'] = { lcp: 0, opening:0,ready:0,editor:0,events: [], tasks: [], frames: [], policyViolations: [] };
    window.atlasMetrics = metrics;
    const mark=()=>{
      if(!metrics.opening&&document.querySelector('.opening [data-node-id]'))metrics.opening=Math.round(performance.now());
      if(!metrics.ready&&document.querySelector('#top [data-node-id]')&&document.querySelector('[data-atlas-digest]')){
        metrics.ready=Math.round(performance.now());
        observer.disconnect();
        const enhanced=()=>{
          const host=document.querySelector('.editor')?.shadowRoot;
          if(host?.querySelector('.cm-content'))metrics.editor=Math.round(performance.now());
          else if(document.querySelector('#top .chapter-lab')&&performance.now()<6000)requestAnimationFrame(enhanced);
        };
        enhanced();
      }
    };
    const observer=new MutationObserver(mark);
    observer.observe(document,{childList:true,subtree:true});
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) metrics.lcp = entry.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const { name, duration, startTime: at, interactionId } = entry as PerformanceEventTiming;
        if (interactionId) metrics.events.push({ name, at, duration, interactionId });
      }
    }).observe({ type: 'event', durationThreshold: 16, buffered: true } as PerformanceObserverInit);
    new PerformanceObserver((list) => {
      for (const { startTime: at, duration } of list.getEntries()) metrics.tasks.push({ at, duration });
    }).observe({ type: 'longtask', buffered: true });
    document.addEventListener('securitypolicyviolation', (event) =>
      metrics.policyViolations.push(`${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}`));
    document.addEventListener('click', (event) => {
      const at = event.timeStamp;
      requestAnimationFrame(() => requestAnimationFrame(() => metrics.frames.push({ at, duration: performance.now() - at })));
    }, true);
  });
}
