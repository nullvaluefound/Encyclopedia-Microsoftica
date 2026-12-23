import { isDeepStrictEqual } from 'node:util';

export const actions = ['open-layer-component', 'graph', 'collapse', 'expand', 'pan-right', 'graph-focus',
  'trace', 'next', 'next', 'next'] as const;

export interface Run {
  lcpMs: number;
  slowestInteractionMs: number;
  longestTaskMs: number;
  inputs: { action: string; eventTimingMs: number; clickToTwoFramesMs: number }[];
}

export interface Baseline {
  medianLcpMs: number;
  medianInteractionMs: number;
}

export type Conditions = { profile: object; affinity: string; chromium: string; fixtureDigest: string };
export function assertCompatible(baseline: Baseline & Conditions, observed: Conditions) {
  for (const key of ['chromium', 'fixtureDigest', 'affinity', 'profile'] as const) {
    if (!baseline || !isDeepStrictEqual(baseline[key], observed[key])) {
      throw new Error(`Incompatible performance baseline for ${key}. Review the comparison conditions.`);
    }
  }
}

function percentile(numbers: number[], fraction: number): number {
  if (!numbers.length || numbers.some((value) => !Number.isFinite(value) || value <= 0)) {
    throw new Error('Performance observations missing or invalid.');
  }
  const ordered = [...numbers].sort((a,b) => a - b);
  return ordered[Math.ceil(numbers.length * fraction) - 1] as number;
}

export function summarize(runs: Run[], baseline?: Baseline) {
  if (runs.length !== 5 || runs.some((run) => run.inputs.length !== actions.length ||
      actions.some((action,index) => run.inputs[index]?.action !== action))) {
    throw new Error('Five complete performance runs with all ten actions in sequence required.');
  }
  for (const run of runs) {
    if (!Number.isFinite(run.longestTaskMs) || run.longestTaskMs < 0
        || run.inputs.some((item) => !Number.isFinite(item.eventTimingMs) || !Number.isFinite(item.clickToTwoFramesMs)
          || item.eventTimingMs < 0 || item.clickToTwoFramesMs <= 0)
        || Math.max(...run.inputs.flatMap((item) => [item.eventTimingMs, item.clickToTwoFramesMs])) !== run.slowestInteractionMs) {
      throw new Error('Incomplete or inconsistent interaction evidence.');
    }
  }
  const p75LcpMs = percentile(runs.map((run) => run.lcpMs), 0.75);
  const medianLcpMs = percentile(runs.map((run) => run.lcpMs), 0.5);
  const medianInteractionMs = percentile(runs.map((run) => run.slowestInteractionMs), 0.5);
  const worstInteractionMs = Math.max(...runs.map((run) => run.slowestInteractionMs));
  const longestTaskMs = Math.max(...runs.map((run) => run.longestTaskMs));
  const failures: string[] = [];
  if (p75LcpMs >= 2500) failures.push('p75 LCP reached 2.5s');
  if (worstInteractionMs >= 200) failures.push('interaction reached 200ms');
  if (longestTaskMs > 50) failures.push('graph or trace task exceeded 50ms');
  if (baseline) {
    if (![baseline.medianLcpMs,baseline.medianInteractionMs].every((n) => Number.isFinite(n) && n > 0)) throw new Error('Invalid performance baseline.');
    if (medianLcpMs > baseline.medianLcpMs * 1.1) failures.push('median LCP regressed over 10%');
    if (medianInteractionMs > baseline.medianInteractionMs * 1.1) failures.push('median interaction latency regressed over 10%');
  }
  return { p75LcpMs, medianLcpMs, medianInteractionMs, worstInteractionMs, longestTaskMs, failures };
}
