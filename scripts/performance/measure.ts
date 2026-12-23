import { readFile, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { build, preview } from 'vite';
import { createFixture } from './fixture.ts';
import { instrument, profile, constrainBenchmark } from './profile.ts';
import { assertCompatible, type Baseline, type Conditions, type Run, summarize } from './budget.ts';
import catalog from '../../src/generated/windows/catalog.json' with {type:'json'};
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';

type Observation=Run&{openingMs:number;readyMs:number;editorMs:number};

async function twoFrames(page: Page) {
  await page.evaluate(() => new Promise<void>((done) =>
    requestAnimationFrame(() => requestAnimationFrame(() => done()))));
}

async function exercise(browser: Browser, address: string, expected: string, home=false): Promise<Observation> {
  const page = await browser.newPage({ viewport: { width: profile.width, height: profile.height } });
  try {
    page.setDefaultTimeout(10_000);
    await instrument(page);
    await page.goto(home?address:`${address}#/file-open`, { waitUntil: 'networkidle' });
    if (await page.locator('[data-content-digest]').getAttribute('data-content-digest') !== expected) {
      throw new Error('Benchmark loaded an unexpected release.');
    }
    await page.waitForFunction(() => window.atlasMetrics.lcp > 0);
    assert.equal(await page.locator('[data-view=layer] [data-node-id]').count(), home?27:20);
    assert.equal(await page.locator('[data-view=layer] [data-edge-id]').count(), home?29:30);
    if(home){
      assert.equal(await page.locator('[data-atlas-digest]').getAttribute('data-atlas-digest'),catalog.digest);
      await page.locator('.cm-content').waitFor();
    }
    const center=home?'component.ntdll':'component.createfilew';
    const focus=home?'component.win32':'component.kernel32';
    const inputs: Run['inputs'] = [];
    const starts: number[] = [];
    const press = async (action: string, locator = `[data-action="${action}"]`) => {
      const control = page.locator(locator).filter({ visible: true }).first();
      await control.waitFor();
      const start = await page.evaluate(() => performance.now());
      await control.click();
      await page.waitForFunction((at) => window.atlasMetrics.frames.some((entry) => entry.at >= at), start);
      await twoFrames(page);
      starts.push(start);
      inputs.push({ action, eventTimingMs: 0, clickToTwoFramesMs: 0 });
    };
    await press('open-layer-component', `[data-view=layer] [data-node-id="${center}"]`);
    const interactionStart = await page.evaluate(() => performance.now());
    await press('graph');
    const graph = page.locator('[data-view=graph]');
    const nodes = graph.locator('[data-node-id]');
    const entry = graph.locator(`[data-node-id="${center}"]`);
    await entry.waitFor();
    assert.equal(await nodes.count(), home?5:10);
    await twoFrames(page);
    await press('collapse', '[data-action="expand"]');
    assert.equal(await nodes.count(), 1);
    await twoFrames(page);
    await press('expand');
    assert.equal(await nodes.count(), home?5:10);
    await graph.locator('[data-edge-id]').first().waitFor();
    const before = await entry.boundingBox();
    await press('pan-right');
    const after = await entry.boundingBox();
    assert.ok(before && after && after.x !== before.x, 'Expected a horizontal graph pan.');
    await press('graph-focus', `[data-view=graph] [data-node-id="${focus}"]`);
    assert.equal(await graph.locator(`[data-node-id="${focus}"]`).getAttribute('aria-pressed'), 'true');
    await press('trace');
    for (let i = 1; i <= 3; i++) {
      const current = await page.locator('[data-event-id][aria-current=step]').getAttribute('data-event-id');
      await press('next');
      assert.notEqual(await page.locator('[data-event-id][aria-current=step]').getAttribute('data-event-id'), current);
    }
    await twoFrames(page);
    const metrics = await page.evaluate(() => window.atlasMetrics);
    for (const [i,input] of inputs.entries()) {
      const start = starts[i];
      const stop = starts[i+1] ?? Infinity;
      const frames = metrics.frames.filter(({at}) => at >= start && at < stop);
      const events = metrics.events.filter(({at}) => at >= start && at < stop);
      input.eventTimingMs = Math.max(0, ...events.map((m) => m.duration));
      input.clickToTwoFramesMs = Math.round(frames[0]?.duration ?? 0);
      if (!input.clickToTwoFramesMs) throw new Error(`No frame evidence for ${input.action}.`);
    }
    if (metrics.policyViolations.length) throw new Error(`Policy violation: ${metrics.policyViolations.join(', ')}`);
    return {
      lcpMs: Math.round(metrics.lcp),
      openingMs:metrics.opening,readyMs:metrics.ready,editorMs:metrics.editor,
      slowestInteractionMs: Math.max(...inputs.map((m) => Math.max(m.clickToTwoFramesMs, m.eventTimingMs))),
      longestTaskMs: Math.max(0, ...metrics.tasks.filter(({at}) => at >= interactionStart).map(({duration}) => duration)),
      inputs,
    };
  } finally {
    await page.context().close();
  }
}

const affinity = constrainBenchmark();
const fixture = await createFixture();
if(staticContentManifest.status!=='ready')throw new Error('Missing file-open content.');
const release=staticContentManifest.manifest;
const site = { root: fixture.root, build: { outDir: fixture.outDir }, logLevel: 'warn' as const };
await build({
  ...site,
  plugins: [{
    name: 'isolated-density-fixture',
    enforce: 'pre',
    resolveId(source) {
      if (source.endsWith('/file-open.manifest.json')) return fixture.file.replaceAll('\\', '/');
    },
  }],
});
const server = await preview({ ...site, preview: { host: '127.0.0.1', port: 4281, strictPort: true } });
try {
  const browser = await chromium.launch();
  try {
    const baseline = JSON.parse(await readFile(join(fixture.root, 'docs/performance-baseline.json'), 'utf8')) as Baseline & Conditions;
    const conditions = { profile, affinity, chromium: browser.version(), fixtureDigest: fixture.manifest.digest };
    assertCompatible(baseline, conditions);
    const runs: Observation[] = [];
    for (let i = 0; i < profile.runs; i++) {
      const run = await exercise(browser, 'http://127.0.0.1:4281/', fixture.manifest.digest);
      runs.push(run);
      console.log(`Run ${i + 1}: ${run.lcpMs} ms LCP, ${run.slowestInteractionMs} ms interaction, ${run.longestTaskMs} ms max long task.`);
    }
    const summary = summarize(runs, baseline);
    const report = {
      testedAt: new Date().toISOString(), ...conditions, density: fixture.manifest.reports.coverage.counts,
      baseline, summary, runs,
    };
    await writeFile(join(fixture.root, '.tmp/performance.json'), JSON.stringify(report, null, 2));
    console.log(summary);
    if (summary.failures.length) process.exitCode = 1;

    // Repeat the same actions on an unmodified release build, including
    // the actual entry route, real graph and enhanced editor.
    const homeSite={root:fixture.root,build:{outDir:join(fixture.outDir,'..','atlas-home')},logLevel:'warn' as const};
    await build(homeSite);
    const homeServer=await preview({...homeSite,preview:{host:'127.0.0.1',port:4282,strictPort:true}});
    try{
      const observations:Observation[]=[];
      for(let i=0;i<profile.runs;i++){
        const run=await exercise(browser,'http://127.0.0.1:4282/',release.digest,true);
        observations.push(run);
        console.log(`Home ${i+1} · LCP ${run.lcpMs} ms · index ${run.readyMs} ms · editor ${run.editorMs} ms`);
      }
      const captured=summarize(observations);
      if(observations.some(o=>o.openingMs<=0||o.readyMs<o.openingMs||o.editorMs<o.readyMs||
        o.readyMs>=2500||o.editorMs>=2500))captured.failures.push('Missing or delayed home readiness');
      const homeReport={
        testedAt:new Date().toISOString(),profile,affinity,chromium:browser.version(),digest:catalog.digest,
        density:catalog.paths.find(p=>p.id==='workflow.windows'),summary:captured,runs:observations,
      };
      await writeFile(join(fixture.root,'.tmp/performance-home.json'),JSON.stringify(homeReport,null,2));
      console.log(captured);
      if(captured.failures.length)process.exitCode=1;
    }finally{
      await homeServer.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
