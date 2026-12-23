import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { strict as assert } from 'node:assert';
import { chromium, firefox, webkit, expect, type Locator, type Page } from '@playwright/test';
import { preview } from 'vite';

// Use isolated, disposable browser contexts. No calls to other origins,
// real learner profiles, contact lists or production services are needed.
const root = resolve(import.meta.dirname, '../..');
const packaged = process.argv.includes('--local');
const extended = process.argv.includes('--installed');
const directory = join(root, '.tmp', packaged ? 'review-local' : 'review-preview');
const origin = packaged ? 'http://127.0.0.1:4173/' : 'http://127.0.0.1:4296/';
const digest = (await readFile(join(root, 'src/generated/content/file-open.digest.txt'), 'utf8')).trim();
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const reports: unknown[] = [];
const issues: string[] = [];
await mkdir(directory, {recursive:true});

function observe(page: Page) {
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => issues.push(error.message.slice(0,250)));
  page.on('request', request => {
    if (!request.url().startsWith(origin) || request.method() !== 'GET') issues.push('Unexpected request');
  });
}

async function open(page: Page) {
  await page.goto(`${origin}#/file-open`);
  await expect(page.locator('[data-content-digest]')).toHaveAttribute('data-content-digest',digest);
}

async function reviewState(page: Page, stage: string) {
  const report = await page.evaluate(async () => {
    type Scan = { passes: unknown[]; violations: {id:string; impact:string; nodes:{target:string[]}[]}[] };
    const {axe} = window as unknown as {axe:{run(doc:Document,config:{runOnly:string[]}):Promise<Scan>}};
    const scan = await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']});
    const controls = Array.from(document.querySelectorAll('a,button,summary,select,input,textarea')).filter(el => {
      const {width,height} = el.getBoundingClientRect();
      return width && height;
    });
    const small = controls.flatMap(el => {
      const target = el.matches('input[type=radio]') ? el.closest('label') ?? el : el;
      const {width,height} = target.getBoundingClientRect();
      if (width >= 43.9 && height >= 43.9) return [];
      return [{ name:el.getAttribute('aria-label') ?? el.textContent?.slice(0,32),width,height }];
    });
    const doc = document.documentElement;
    return {width:innerWidth,height:innerHeight,overflow:doc.scrollWidth-doc.clientWidth,targets:controls.length,small,
      rulesPassed:scan.passes.length,violations:scan.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}))};
  });
  reports.push({stage,...report});
  if (report.overflow > 0 || report.small.length || report.violations.length) {
    const label = [report.width,stage].join('-');
    issues.push(label);
    await page.screenshot({path:join(directory,`${label}.png`)});
  }
}

async function audit(page: Page, narrow: boolean) {
  const press = (control: Locator) => control.press('Enter');
  const button = (name: string) => page.getByRole('button',{name,exact:true}).first();
  const tab = (name: string) => page.getByRole('tab',{name,exact:true});
  const check = (name: string) => reviewState(page,name);
  const search = page.locator('#global-search');
  const pressEscape = () => page.keyboard.press('Escape');
  await page.addInitScript({path:axePath});
  await open(page);
  await check('landing');
  await page.keyboard.press('Alt+j');
  await expect(page.locator('[data-jump=map]')).toBeFocused();
  await check('pane-menu');
  await pressEscape();
  await press(button('Filters'));
  await check('filters');
  await pressEscape();
  await search.fill('ntdll');
  await check('search');
  await search.press('Enter');
  await press(tab('Sources'));
  await check('sources');
  await press(tab('Code'));
  await check('example');
  await press(button('Open simulator'));
  await page.locator('.cm-content').waitFor();
  await press(button('Simulate file open'));
  await expect(page.locator('.result')).toContainText('allowed by sharing');
  await check('simulation');
  await press(button('Plain editor'));
  await page.locator('textarea.plain-editor').fill('outside the teaching form');
  await press(button('Validate'));
  await expect(page.locator('.result')).toContainText('Check your example');
  await check('correction');
  await press(tab('C#'));
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('confirmation');
  await pressEscape();
  await press(button('Trace'));
  await press(button('Text trace'));
  await check('text');
  await press(button('Conditions'));
  await check('conditions');
  await pressEscape();
  await press(button('Learning state'));
  await check('storage');
  await expect(button('Reset learning state')).toBeEnabled();
  await press(button('Reset learning state'));
  await expect(button('Cancel')).toBeFocused();
  await check('reset');
  await press(button('Cancel'));
  await pressEscape();
  if(narrow) await press(page.locator('.menu'));
  await press(page.getByRole('link',{name:'Learn',exact:true}));
  await check('lesson');
  await page.getByRole('radio').first().press('Space');
  await press(button('Check answer'));
  await expect(page.locator('.knowledge')).toContainText('Try again');
  await check('retry');
  await press(page.locator('.learning').getByRole('button',{name:'Add note'}));
  await page.locator('.learning textarea').fill('Example');
  await check('note');
  await press(button('Bookmarks'));
  await check('saved');
  await pressEscape();
  await press(button('Help'));
  await check('help');
  await pressEscape();
  await press(search);
  await press(button('Browse glossary'));
  await expect(page.getByRole('dialog',{name:'Glossary'})).toBeVisible();
  await check('glossary');
}

async function inspectInput(page: Page, touch: boolean) {
  const click = (el: Locator) => touch ? el.tap() : el.click();
  const button = (name: string) => page.getByRole('button',{name,exact:true});
  const input = page.locator('#global-search');
  await open(page);
  await click(input);
  await input.fill('ntdll');
  await click(page.getByRole('option').first());
  await expect(page.locator('.dossier h2')).toHaveText('Ntdll');
  await expect(page.locator('.dossier')).toBeVisible();
  await click(input);
  await input.fill('no-such-root');
  await click(button('Browse glossary'));
  await expect(page.getByRole('dialog',{name:'Glossary'})).toBeVisible();
  await click(button('Close'));
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('aria-expanded','false');
  await click(touch ? page.locator('.pane-switcher').getByRole('button',{name:'Simulator'}) : page.locator('[data-action=simulation]'));
  await page.locator('.cm-content').waitFor();
  await click(page.getByRole('tab',{name:'Rust'}));
  await click(button('Simulate file open'));
  await expect(page.locator('.result')).toContainText('allowed by sharing');
  await click(button('Exclusive'));
  await click(button('Simulate file open'));
  await expect(page.locator('.result')).toContainText('blocked while open');
  await click(button('Follow this request'));
  await expect(page.locator('.timeline')).toBeVisible();
  if(touch) await click(page.getByRole('button',{name:/^Menu/}));
  await click(page.getByRole('link',{name:'Learn',exact:true}));
  await click(page.getByRole('radio').nth(1));
  await click(button('Check answer'));
  await expect(page.locator('.learning')).toContainText('25%');
  await expect(page.locator('footer')).toContainText('Local only');
  await page.reload();
  await expect(page.locator('.learning')).toContainText('25%');
  await expect(page.locator('.learning')).toBeVisible();
}

const site = packaged ? null : await preview({root,logLevel:'warn',preview:{host:'127.0.0.1',port:4296,strictPort:true}});
const profiles: {engine:typeof chromium; channel?:string; touch:boolean}[] = [
  {engine:webkit,touch:true}, {engine:webkit,touch:false},
  {engine:firefox,touch:false}, {engine:chromium,touch:true},
];
if (extended) profiles.push({engine:chromium,channel:'msedge',touch:false}, {engine:chromium,channel:'chrome',touch:true});
const inputs: unknown[] = [];
let chromiumVersion = '';
try {
  const browser = await chromium.launch();
  chromiumVersion = browser.version();
  try {
    for (const [width,height] of [[1366,768],[390,844],[320,240]]) {
      const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
      observe(page);
      await audit(page,width < 1200);
      await page.close();
      console.log('Checked',width,height,'in Chromium',chromiumVersion);
    }
  } finally { await browser.close(); }
  for (const {engine,channel,touch} of profiles) {
    const instance = await engine.launch(channel ? {channel} : {});
    try {
      const page = await instance.newPage({viewport:touch ? {width:390,height:844} : {width:1440,height:900},
        hasTouch:touch,isMobile:touch,deviceScaleFactor:touch ? 2 : 1});
      observe(page);
      await inspectInput(page,touch);
      inputs.push({browser:channel ?? engine.name(),touch,version:instance.version(),
        checks:['search selection','empty search to glossary','Rust sharing comparison','trace activation','credit and resume']});
      console.log('Checked',channel ?? engine.name(),instance.version(),touch?'touch':'mouse');
    } finally { await instance.close(); }
  }
  assert.equal(reports.length,57);
  assert.equal(inputs.length,profiles.length);
  assert.deepEqual(issues,[]);
} catch(error) {
  issues.push('Matrix did not complete successfully');
  throw error;
} finally {
  await site?.close();
  await writeFile(join(directory,'access-and-input.json'),JSON.stringify({
    testedAt:new Date().toISOString(),packaged,digest,chromiumVersion,inputs,reports,issues,
  },null,2));
}
