import { describe, expect, it } from 'vitest';
import { actions, assertCompatible, type Run, summarize } from '../../scripts/performance/budget.ts';

const samples = (lcpMs = 1000, latency = 50, task = 0): Run[] => Array.from({ length: 5 }, () => ({
  lcpMs, slowestInteractionMs: latency, longestTaskMs: task,
  inputs: actions.map((action) => ({
    action, eventTimingMs: latency, clickToTwoFramesMs: latency,
  })),
}));

describe('benchmark gates', () => {
  it('requires complete, ordered sequences even with plausible latency samples', () => {
    for (const change of ['missing','reordered','extra']) {
      const runs = samples();
      const inputs = runs[3]?.inputs ?? [];
      if (change === 'missing') inputs.pop();
      if (change === 'reordered') inputs.reverse();
      if (change === 'extra') inputs.push({action:'extra',eventTimingMs:1,clickToTwoFramesMs:1});
      expect(() => summarize(runs)).toThrow('ten actions');
    }
  });
  it('rejects comparisons across browser, fixture, affinity and device profiles', () => {
    const observed = { profile: { width:1366, cores:4 }, chromium:'151.1', fixtureDigest:'digest', affinity:'four' };
    const baseline = { ...observed, medianLcpMs:520, medianInteractionMs:32 };
    expect(() => assertCompatible(baseline, observed)).not.toThrow();
    for (const change of [{ chromium:'151.2' },{fixtureDigest:'other'},{affinity:'two'},{profile:{width:1366,cores:2}}]) {
      expect(() => assertCompatible({ ...baseline, ...change }, observed)).toThrow('Incompatible');
    }
  });
  it('uses nearest-rank p75 and the median over five complete samples', () => {
    const series = samples().map((sample, index) => ({...sample, lcpMs: 1600 - 100 * index}));
    expect(summarize(series)).toMatchObject({ p75LcpMs: 1500, medianLcpMs: 1400, failures: [] });
    expect(() => summarize(series.slice(0, 4))).toThrow();
    expect(() => summarize(samples(0))).toThrow();
    expect(() => summarize(samples(Number.NaN))).toThrow();
    expect(() => summarize(series.map((sample) => ({ ...sample, inputs: [] })))).toThrow();
  });
  it('applies absolute ceilings even with a slow baseline', () => {
    expect(summarize(samples(2500, 200, 51), { medianLcpMs: 4000, medianInteractionMs: 300 }).failures).toHaveLength(3);
    expect(summarize(samples(2499, 199, 50)).failures).toHaveLength(0);
  });
  it('fails a median regression over 10% even when ceilings are met', () => {
    const baseline = { medianLcpMs: 1000, medianInteractionMs: 50 };
    expect(summarize(samples(1100, 55), baseline).failures).toHaveLength(0);
    expect(summarize(samples(1101, 56), baseline).failures).toHaveLength(2);
  });
});
