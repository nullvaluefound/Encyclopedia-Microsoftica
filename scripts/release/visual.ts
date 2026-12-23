import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium, expect, type Page } from '@playwright/test';
import { build, preview } from 'vite';
import catalog from '../../src/generated/windows/catalog.json' with {type:'json'};

const root = resolve(import.meta.dirname, '../..');
const local=process.argv.includes('--local');
const folder = join(root,'.tmp',local?'visual-packaged':'visual-review');
await mkdir(folder, {recursive:true});
const options = {root, build:{outDir:join(folder,'site')}, logLevel: 'warn' as const};
if(!local)await build(options);
const server = local?null:await preview({ ...options, preview: {host: '127.0.0.1', port: 4284, strictPort:true} });
const origin = local?'http://127.0.0.1:4173/':'http://127.0.0.1:4284/';
const names = process.argv.slice(2).filter(arg=>arg!=='--local');
const sizes: [string,number,number][] = [
  ['large',1920,1080], ['wide',1680,945], ['laptop',1440,900], ['desktop',1366,768], ['compact',1200,800],
  ['tablet',768,1024], ['phone',390,844], ['narrow',320,640],
];
const errors: string[] = [];
const measurements:unknown[]=[];

async function capture(page: Page, name:string) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  await page.screenshot({ path: join(folder,`${name}.png`), animations:'disabled' });
  const report = await page.evaluate(() => {
    const controls = Array.from(document.querySelectorAll('button,input,select,textarea,summary,a'));
    const visible = controls.filter((el) => el.getClientRects().length && el.getBoundingClientRect().width);
    const targets = visible.filter((el) => {
      // Native radios and checkboxes also respond to their associated label.
      const target = el.matches('input[type=radio],input[type=checkbox]') ? el.closest('label') ?? el : el;
      const {width,height} = target.getBoundingClientRect();
      return width < 43.9 || height < 43.9;
    });
    return {
      visibleControls:visible.length,
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
      undersized:targets.slice(0,6).map((el)=> (el.getAttribute('aria-label') || el.textContent || el.nodeName).slice(0,46)),
    };
  });
  measurements.push({name,...page.viewportSize(),...report});
  console.log(name,report);
  if(report.pageOverflow>0 || report.undersized.length)errors.push('Layout issue in '+name);
}

async function atlasViews(page:Page,label:string,width:number){
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const picture=(name:string)=>capture(page,label+'-atlas-'+name);
  const close=async()=>{
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  };
  await page.goto(origin,{waitUntil:'networkidle'});
  await expect(page.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalog.digest);
  if(width>=1200)await expect(page.locator('.cm-content')).toBeVisible();
  await picture('home');
  if(['wide','phone'].includes(label)){
    await page.keyboard.press('Alt+j');
    await expect(page.locator('[data-jump=map]')).toBeFocused();
    await picture('jump');
    await close();
  }
  const linkVisibility=page.locator('#architecture-workspace .link-scope');
  await linkVisibility.selectOption('selection');
  await expect(page.locator('#architecture-workspace [data-edge-id]')).toHaveCount(4);
  if(width<701)await page.locator('.compact-layers [data-layer=native-api] summary').click();
  await page.mouse.move(0,0);
  await picture('links');
  if(width<701)await page.locator('.compact-layers [data-layer=native-api] summary').click();
  await linkVisibility.selectOption('path');
  await expect(page.locator('#architecture-workspace [data-edge-id]')).toHaveCount(7);
  await picture('path');
  await button('Show all links').click();
  await expect(linkVisibility).toBeFocused();
  await page.mouse.move(0,0);
  const ask=page.locator('#global-search');
  await ask.fill('User mode vs kernel mode');
  await expect(page.locator('.lookup-summary')).toHaveCount(2);
  await picture('question');
  await button('Clear search').click();
  await page.keyboard.press('Escape');
  await expect(ask).toHaveAttribute('aria-expanded','false');
  await page.locator('.shortcut-chart').click();
  await expect(page.locator('.pp-current')).toContainText('NTDLL');
  await picture('progress');
  await close();
  if(['wide','desktop','phone','narrow'].includes(label)){
    await page.locator('.shortcut-lab').click();
    await page.locator('.course-browser .experiment-open').click();
    const exp=page.getByRole('dialog',{name:'Interactive experiments'});
    const expButton=(name:string)=>exp.getByRole('button',{name,exact:true});
    await expButton('Pin schedule').click();
    await expButton('Parallel').click();
    await exp.locator('.cpu-track button').nth(2).click();
    await exp.locator(width<=825?'.cpu-main':'.exp-header').evaluate(el=>el.scrollIntoView({block:'start'}));
    await picture('cpu');
    await exp.getByLabel('Experiment',{exact:true}).selectOption('memory');
    await expButton('Residency').click();
    await expect(exp.locator('.vp-cells [data-page=Trimmed]')).toHaveCount(1);
    await exp.locator(width<=825?'.vp-totals':'.exp-header').evaluate(el=>el.scrollIntoView({block:'start'}));
    await picture('pages');
    await exp.getByLabel('Experiment',{exact:true}).selectOption('io');
    await expButton('Read wins').click();
    await exp.locator(width<=825?'.rr-stage':'.exp-header').evaluate(el=>el.scrollIntoView({block:'start'}));
    await picture('overlapped');
    await expButton('Result at 18 ms').click();
    await exp.locator(width<=825?'.rr-clock':'.exp-header').evaluate(el=>el.scrollIntoView({block:'start'}));
    await picture('overlapped-result');
    await exp.getByLabel('Experiment',{exact:true}).selectOption('pen');
    const shape=exp.getByLabel('Drawing example',{exact:true});
    await shape.selectOption('House');
    await exp.getByLabel('Drawing language',{exact:true}).selectOption('rust');
    await exp.getByLabel('Drawing step',{exact:true}).selectOption('9');
    await expect(exp.locator('.pb-draw .pb-stroke')).toHaveCount(8);
    await exp.locator(width<=825?'.pb-top':'.exp-header').evaluate(el=>el.scrollIntoView({block:'start'}));
    await page.mouse.move(0,0);
    await picture('pen-house');
    await shape.selectOption('Star');
    await exp.getByLabel('Drawing language',{exact:true}).selectOption('python');
    await exp.getByLabel('Drawing step',{exact:true}).selectOption('5');
    await expButton('Replace step').click();
    await exp.locator(width<=825?'.pb-top':'.exp-header').evaluate(el=>el.scrollIntoView({block:'start'}));
    await page.mouse.move(0,0);
    await picture('pen-star');
    if(width<=825){
      await expButton('Code').click();
      await expect(exp.locator('.pb-mini')).toBeVisible();
      await picture('pen-code');
    }
    await shape.selectOption('Starter');
    await close();
  }
  await button('Windows system view').click();
  await expect(page.locator('.pc-scene')).toBeVisible();
  await picture('system');
  const office=page.getByRole('dialog',{name:'Windows infrastructure'});
  const localButton=(name:string)=>office.getByRole('button',{name,exact:true});
  await page.locator('.pc-office').click();
  await office.locator('.o-panel nav button').nth(2).click();
  await office.evaluate(el=>el.scrollTo(0,0));
  await page.mouse.move(0,0);
  await picture('office');
  if(['wide','desktop','phone','narrow'].includes(label)){
    await localButton('Related code').click();
    await office.evaluate(el=>el.scrollTo(0,0));
    await picture('office-code');
    await localButton('Compare').click();
    await office.evaluate(el=>el.scrollTo(0,0));
    await picture('office-compare');
    await localButton('Compare').click();
    await localButton('Component').click();
    await office.getByLabel('Office scenario',{exact:true}).selectOption('web');
    await localButton('Queue full').click();
    await office.locator('.o-panel nav button').nth(2).click();
    await office.evaluate(el=>el.scrollTo(0,0));
    await page.mouse.move(0,0);
    await picture('office-queue');
    const link=localButton('Local activity link');
    await link.click();
    await expect(page.getByRole('textbox',{name:'Activity address'})).toBeFocused();
    await page.mouse.move(0,0);
    await picture('activity-link');
    await page.keyboard.press('Escape');
    await expect(link).toBeFocused();
  }
  await localButton('Back to system view').click();
  await button('Follow a task').click();
  await page.getByLabel('Windows task',{exact:true}).selectOption('open');
  await button('Next task step').click();
  await button('Next task step').click();
  await page.locator('.pc-choice button').nth(1).click();
  await expect(page.locator('.pc-task h3')).toHaveText('Translate the drive letter');
  await page.locator('dialog[open]').evaluate(el=>el.scrollTo(0,0));
  await picture('system-task');
  await button('Restart task').click();
  await button('Explore parts').click();
  await close();
  if(['wide','desktop','phone','narrow'].includes(label)){
    if(width<1200)await page.locator('.pane-switcher').getByRole('button',{name:'Dossier'}).click();
    const aside=page.locator('.dossier');
    await aside.getByRole('tab',{name:'Code'}).click();
    await expect(aside.locator('.example-context')).toContainText('In trace');
    await picture('code-context');
    await aside.locator('.other-examples summary').click();
    await aside.locator('.other-examples input').fill('Native');
    await expect(aside.locator('[data-code-topic="workflow.native"]')).toBeVisible();
    await picture('related-code');
    await aside.getByRole('tab',{name:'Overview'}).click();
    if(width<1200)await page.locator('.pane-switcher').getByRole('button',{name:'Map'}).click();
  }
  if(['wide','desktop','tablet','phone','narrow'].includes(label)){
    const search=page.getByRole('combobox',{name:'Search the atlas'});
    await search.fill('C++ complete ReadFile example');
    await expect(page.getByRole('option').first()).toContainText('Complete example');
    await search.press('Enter');
    const reader=page.locator('.listing-reader');
    const read=reader.locator('.listing-steps button').last();
    await read.click();
    await expect(read).toHaveAttribute('aria-current','step');
    await expect(reader.locator('.listing-results')).toContainText('256 -> 96');
    await page.mouse.move(1,1);
    if(width<850)await reader.locator('.listing-narration').evaluate(node=>node.scrollIntoView({block:'start'}));
    await picture('example');
    await reader.getByRole('button',{name:'Compare languages'}).click();
    await reader.getByRole('button',{name:'Find call',exact:true}).click();
    await expect(reader.locator('[data-invocation]')).toHaveCount(2);
    if(width<851)await reader.locator('.listing-workspace').evaluate(el=>el.scrollIntoView({block:'start'}));
    else await page.locator('dialog[open]').evaluate(el=>el.scrollTo(0,0));
    await picture('languages');
    await reader.getByRole('button',{name:'All examples',exact:true}).click();
    await reader.getByRole('combobox',{name:'Subject'}).selectOption('infrastructure');
    await reader.locator('[data-listing="workflow.unc-compare"]').click();
    await reader.getByRole('button',{name:'Find call',exact:true}).click();
    const proof=reader.locator('.listing-proof');
    await proof.locator('summary').click();
    await expect(proof.locator('code')).toHaveCount(2);
    await expect(reader.locator('.listing-difference')).toContainText('Simulator differs · 2 -> FALSE');
    const target=width>=851?proof:reader.locator('.listing-difference');
    await target.evaluate((node,small)=>node.scrollIntoView({block:small?'center':'end'}),width<851);
    await page.mouse.move(1,1);
    await picture('recording');
    await close();
    await search.fill('fileapi.h');
    await expect(page.getByRole('option').first()).toContainText('Windows files');
    await search.press('Enter');
    const directory=page.locator('.module-detail');
    await directory.getByLabel('Filter file examples').fill('ReadFile');
    const path=directory.locator('.module-call[data-topic="workflow.windows"]:not([data-operation]) .requirement-path');
    await path.locator('summary').click();
    await expect(path.locator('button').filter({hasText:'windows.h'})).toBeVisible();
    await page.mouse.move(1,1);
    await path.evaluate(node=>node.scrollIntoView({block:'center'}));
    if(width>=768)await directory.locator('.module-examples h4').evaluate(node=>node.scrollIntoView({block:'start'}));
    await picture('build-files');
    await close();
    await search.fill('ERROR_MORE_DATA');
    await expect(page.getByRole('option').first()).toContainText('Lab results');
    await search.press('Enter');
    const entry=page.locator('.result-case[data-topic="workflow.registry"]');
    await entry.getByRole('button',{name:'Compare inputs'}).click();
    await expect(page.locator('.result-case')).toHaveCount(2);
    await expect(page.locator('dialog[open]')).toHaveJSProperty('open',true);
    await picture('results');
    await close();
  }
  if(['desktop','phone','narrow'].includes(label)){
    await button('Help').click();
    await expect(page.locator('.help-options details')).toHaveCount(8);
    await picture('help');
    await page.getByRole('textbox',{name:'Filter help'}).fill('Shift + F2');
    await expect(page.locator('.workbench-help [role=status]')).toContainText('1 matching tip');
    await picture('shortcuts');
    await page.keyboard.press('Escape');
    await close();
  }
  if(label==='wide'){
    await page.getByLabel('Toggle theme').click();
    await picture('daylight');
    await page.getByLabel('Toggle theme').click();
    await page.locator('.all-topics').click();
    await page.locator('.shelf-link').first().waitFor();
    await picture('index');
    await close();
    await page.locator('.shortcut-play').click();
    await page.locator('.walk-stages li button').nth(2).click();
    await picture('timeline');
    await close();
    await page.locator('.pad-expand').click();
    await picture('handoff');
    await page.locator('.pad-expand').click();
    await page.locator('[data-action=simulation]').click();
  }
  if(['wide','desktop','tablet','phone'].includes(label)){
    await button('Windows stories').click();
    await expect(page.locator('.story-shelf [data-story]')).toHaveCount(32);
    await picture('story-shelf');
    await page.locator('[data-story="open"]').click();
    await page.locator('.story-stop').last().click();
    await expect(page.locator('.story-options button')).toHaveCount(2);
    await picture('story');
    await button('All stories').click();
    const find=page.getByRole('searchbox',{name:'Find a story'});
    await find.fill('GetExitCodeProcess');
    await expect(page.locator('.story-hit')).toContainText('Recognize unfinished work');
    await find.press('Enter');
    await expect(page.locator('.story-program')).toContainText('GetExitCodeProcess');
    await picture('story-launch');
    await button('Bookmark step').click();
    await page.locator('.story-inspect').getByRole('button',{name:'Add note',exact:true}).click();
    await page.locator('.story-inspect textarea').fill('Check the wait result first. STILL_ACTIVE alone can be ambiguous.');
    await expect(page.locator('.story-inspect')).toContainText('Saved locally');
    await page.locator('.story-inspect').evaluate(el=>el.scrollIntoView({block:'end'}));
    await picture('story-note');
    await close();
    await button('Find a connection').click();
    await page.locator('.connection-finder .endpoint').last().click();
    const pick=page.locator('.choose-end input[type=search]');
    await pick.fill('IAudioRenderClient');
    await pick.press('Enter');
    await expect(page.locator('.route-list .waypoint').last()).toHaveText('Audio render client');
    await button('Save route').click();
    await expect(page.locator('.route-saves')).toContainText('Saved locally');
    await button('Saved routes (1)').click();
    await page.locator('.saved-walk .saved-title').click();
    const replay=page.getByRole('dialog',{name:'Saved study route'});
    await button('Next link').click();
    await expect(replay.locator('[data-published]')).toBeVisible();
    await replay.evaluate(el=>el.scrollTo(0,0));
    await picture('route-replay');
    await button('Route guide').click();
    await expect(page.locator('.sheet-links li').first()).toBeVisible();
    await picture('route-guide');
    await page.keyboard.press('Escape');
    await button('Back to saved items').click();
    await page.keyboard.press('Escape');
    await close();
    await button('Bookmarks').click();
    await expect(page.locator('.saved-entry')).toHaveCount(2);
    await picture('saved');
    await close();
    await page.locator('[data-action=graph]').click();
    await page.locator('.compact-graph,[data-view=graph]').first().waitFor();
    await picture('graph');
    await page.locator('[data-action=matrix]').click();
    await page.locator('[data-view=matrix]').waitFor();
    await picture('matrix');
    await page.locator('[data-action=layer]').click();
  }
  if(width<1200)await page.locator('.pane-switcher').getByRole('button',{name:'Simulator'}).click();
  await page.locator('.cm-content').waitFor();
  await page.locator('.lab-actions .primary').click();
  await expect(page.locator('.lab-result')).toContainText('32 bytes read · 64 remain');
  await picture('editor');
  if(['wide','desktop','phone','narrow'].includes(label)){
    await page.locator('.animate-result').click();
    await page.locator('.trial-stages button').last().click();
    await expect(page.locator('.trial-answer').last()).toContainText('96 of 256');
    await picture('comparison');
    await close();
    await page.locator('#workpad .program-open').click();
    await page.locator('.program-code .cm-content').waitFor();
    const labDialog=page.getByRole('dialog',{name:'Multi-call labs'});
    await expect.poll(()=>labDialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    await button('Simulate program').click();
    await expect(page.locator('.program-feedback')).toContainText('3 of 6 bytes');
    if(width<850){
      await expect(page.locator('.program-run')).toBeFocused();
      await expect(page.locator('.program-feedback code')).toBeInViewport();
    }
    await picture('program');
    const debug=page.getByRole('dialog',{name:'Simulation debugger'});
    await button('Debug').click();
    await button('Breakpoint before line 3').click();
    await button('Continue').click();
    await expect(debug.getByRole('status')).toContainText('File offset · 9');
    await debug.evaluate(el=>el.scrollTo(0,0));
    await page.mouse.move(1,1);
    await picture('debugger');
    await button('Step').click();
    await expect(debug.getByRole('status')).toContainText('File offset · 12');
    await debug.locator(width<=850?'table':'.dbg-outcome').evaluate(el=>el.scrollIntoView({block:'start'}));
    await picture('debug-values');
    await page.keyboard.press('Escape');
    await expect(button('Debug')).toBeFocused();
    await button('Compare runs').click();
    const pair=page.getByRole('dialog',{name:'Compare runs'});
    await pair.getByRole('combobox',{name:'Bytes',exact:true}).selectOption('3');
    await button('Next pair').press('Enter');
    await expect(pair.getByRole('region',{name:'Run A'})).toContainText('SOFT');
    await expect(pair.getByRole('region',{name:'Run B'})).toContainText('ROSO');
    await pair.evaluate(element=>{element.scrollTop=0;});
    await picture('program-compare');
    await page.keyboard.press('Escape');
    await expect(button('Compare runs')).toBeFocused();
    await close();
  }
  if(width<1200){
    await page.locator('.pane-switcher').getByRole('button',{name:'Trace',exact:true}).click();
    await expect(page.locator('.handoff .transfer')).toBeVisible();
    await picture('trace');
  }
  if(['desktop','phone','narrow','wide'].includes(label)){
    const search=page.getByRole('combobox',{name:'Search the atlas'});
    await page.keyboard.press('Control+k');
    await search.fill('How do I create a window in C++?');
    await expect(page.locator('#search-results [role=option]').first()).toContainText('Multi-call lab · C/C++ · CreateWindowExW');
    await search.press('Enter');
    await expect(page.getByLabel('Call palette')).toHaveValue('newView');
    await button('Compare runs').click();
    await page.getByLabel('Program B',{exact:true}).selectOption('Worked solution');
    await button('Load B').click();
    await button('Load B in editor').click();
    await button('Simulate program').click();
    await page.locator('.program-trace button').nth(5).click();
    await expect(page.locator('.sample-window')).toContainText('Last pixel · 639, 359');
    await page.locator(width>850?'.program-choice':'.program-run').evaluate(el=>el.scrollIntoView({block:'start'}));
    await picture('window-lab');
    await button('Interact with window').click();
    const messages=page.getByRole('dialog',{name:'Window message lab'});
    const grid=messages.getByRole('button',{name:'Place marker in client area'});
    await grid.click({position:{x:83,y:64}});
    await button('Finish event').click();
    await button('Key A').click();
    const chooseStep=messages.getByLabel('Message step',{exact:true});
    await chooseStep.selectOption('15');
    await expect(messages.getByRole('status')).toContainText('BeginPaint');
    await messages.evaluate(el=>{el.scrollTop=0;});
    await picture('window-paint');
    await chooseStep.selectOption('2');
    await expect(messages.getByRole('status')).toContainText('TranslateMessage');
    if(width<821)await messages.locator('.loop-output').evaluate(el=>el.scrollIntoView({block:'start'}));
    await picture('window-key');
    await button('Finish event').click();
    await expect(grid.locator('text')).toHaveText('a');
    await messages.evaluate(el=>{el.scrollTop=0;});
    await picture('window-drawn');
    await page.keyboard.press('Escape');
    await expect(button('Interact with window')).toBeFocused();
    await button('Call map').click();
    await page.locator('.call-map-strip button').nth(2).click();
    await button('Step to line 3').click();
    await expect(page.locator('.call-map-binding')).toContainText('SetWindowTextW');
    await page.locator(width>850?'.program-choice':'.program-run').evaluate(el=>el.scrollIntoView({block:'start'}));
    await picture('call-map');
    await button('Show state').click();
    await button('Debug').click();
    await button('Breakpoint before line 4').click();
    await page.getByLabel('Watch value',{exact:true}).selectOption({label:'Visible style'});
    await expect(page.locator('.dbg-live')).toContainText('Before line 4');
    await page.locator('dialog[open]').evaluate(el=>el.scrollTo(0,0));
    await page.mouse.move(0,0);
    await picture('debug-window');
    await page.keyboard.press('Escape');
    await expect(button('Debug')).toBeFocused();
    await page.getByLabel('Multi-call lab',{exact:true}).selectOption('lifetime');
    await page.locator('summary').filter({hasText:'Worked solution'}).press('Enter');
    await button('Load solution').click();
    await button('Simulate program').click();
    await page.locator('.program-trace button').nth(2).click();
    await expect(page.locator('.job-board')).toContainText('Signal · 8 ms');
    await page.locator(width>850?'.program-choice':'.program-run').evaluate(el=>el.scrollIntoView({block:'start'}));
    await picture('process-wait');
    for(const [id,language,position,feedback,name] of [
      ['caching','python',1,'ERROR_SHARING_VIOLATION','sharing'],
      ['memory','rust',4,'MEM_COMMIT · 8 KiB','reservation'],
      ['registry','powershell',2,'ERROR_MORE_DATA','setting'],
      ['stream-reads','csharp',1,'AT · peek','peek'],
    ] as const){
      await page.getByLabel('Multi-call lab',{exact:true}).selectOption(id);
      await page.getByLabel('Program language',{exact:true}).selectOption(language);
      await page.locator('summary').filter({hasText:'Worked solution'}).press('Enter');
      await button('Load solution').click();
      await page.locator('.program-trace button').nth(position-1).click();
      await expect(page.locator('.program-feedback')).toContainText(feedback);
      await page.locator(width>850?'.program-choice':'.program-run').evaluate(el=>el.scrollIntoView({block:'start'}));
      await page.mouse.move(0,0);
      await picture(name);
    }
    await close();
    await search.fill('GetProcessId in C++');
    await expect(page.locator('#search-results [role=option]').first()).toContainText('Multi-call lab · C/C++ · GetProcessId');
    await search.press('Enter');
    const lab=page.getByRole('dialog',{name:'Multi-call labs'});
    await expect(lab.getByLabel('Program language')).toHaveValue('c');
    await expect(lab.getByLabel('Call palette')).toHaveValue('readViewerPid');
    await lab.locator('.program-code .cm-content').waitFor();
    await button('Append call').click();
    await lab.getByLabel('Selected line',{exact:true}).selectOption('4');
    await button('Move line up').click();
    await button('Simulate program').click();
    await expect(lab.locator('.program-feedback')).toContainText('Goal reached on this run.');
    if(width>=1200)await lab.locator('.program-choice').evaluate(el=>el.scrollIntoView({block:'start'}));
    await picture('handle-program');
    await close();
    await search.fill('OpenProcess');
    await expect(page.locator('#search-results [role=option]').first()).toContainText('Open API lab');
    await search.press('Enter');
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.process-handles');
    await button('Helper · 7600').click();
    await page.locator('.lab-actions .primary').click();
    await button('Visualize result').click();
    const figure=page.locator('.launch-figure');
    await expect(figure.getByRole('status')).toContainText('ERROR_ACCESS_DENIED · 5');
    if(width>=1200)await page.locator('.pad-expand').click();
    if(width<1200)await expect(page.locator('.compact-simulation')).toBeInViewport();
    await expect(figure).toBeInViewport();
    await expect(figure.getByRole('button',{name:'Return',exact:true})).toBeInViewport();
    await picture('handle-response');
  }
  await page.evaluate(()=>{location.hash='#/article/workflow.windows?step=3';});
  const section=page.getByRole('combobox',{name:'Article section'});
  await section.selectOption('diagram');
  await expect(page.locator('.read-range [aria-pressed=true]')).toHaveText('3');
  await page.mouse.move(0,0);
  await picture('article-path');
  await button('Look up in article').click();
  const lookup=page.getByRole('dialog',{name:'Article lookup'});
  const field=lookup.getByRole('searchbox');
  await field.fill('nNumberOfBytesToRead');
  await expect(lookup.locator('#lookup-word')).toHaveText('nNumberOfBytesToRead');
  await page.mouse.move(0,0);
  await picture('article-lookup');
  await close();
  if(width>=1200){
    await button('Focus on the article').click();
    await section.selectOption('title');
    await section.selectOption('diagram');
    await page.mouse.move(0,0);
    await picture('article-focus');
  }
  await page.evaluate(()=>{location.hash='#/investigate/windows';});
  const question=page.getByRole('dialog',{name:'Investigations'});
  await expect(question.locator('#inv-title')).toContainText('256 bytes');
  await page.mouse.move(0,0);
  await picture('investigation');
  await question.getByRole('button',{name:'Predict the output'}).click();
  const predict=page.getByRole('dialog',{name:'Predict the output',exact:true});
  await predict.getByLabel('Language for prediction').selectOption('python');
  await page.mouse.move(0,0);
  await picture('predict');
  await predict.locator('fieldset button').filter({hasText:'96 of 256 bytes'}).click();
  await expect(predict.locator('.predict-result')).toBeFocused();
  if(width<780)await predict.locator('.predict-result').evaluate(el=>el.scrollIntoView({block:'start'}));
  await page.mouse.move(0,0);
  await picture('predict-feedback');
  await page.keyboard.press('Escape');
  await expect(question.getByRole('button',{name:'Predict the output'})).toBeFocused();
  await question.getByRole('button',{name:'Find a question'}).click();
  const query=question.getByRole('searchbox',{name:'Find an investigation'});
  await query.fill('ReadFile');
  await expect(question.locator('[data-question=windows]')).toBeVisible();
  await picture('investigation-list');
  await question.locator('[data-question=windows]').click();
  await question.getByRole('button',{name:'Open practice',exact:true}).click();
  await page.locator('.practice-input input').fill('97');
  await button('Simulate and check').click();
  await expect(page.locator('.practice-check')).toContainText('Goal reached');
  await close();
  await button('Return to investigation').click();
  await expect(question.locator('[data-goal=practice]')).toHaveAttribute('data-done','true');
  await question.locator('[data-goal=trace]').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.mouse.move(0,0);
  await picture('investigation-progress');
  await close();
  await page.keyboard.press('Control+k');
  const paste=page.getByRole('combobox',{name:'Search the atlas',exact:true});
  await paste.fill('#/investigate/windows');
  await expect(page.locator('.lookup-link')).toBeVisible();
  await page.mouse.move(0,0);
  await picture('link-preview');
  await paste.fill('');
  await paste.press('Escape');
  if(width<1200)await page.locator('.pane-switcher').getByRole('button',{name:'Simulator'}).click();
  await button('256 bytes').click();
  await button('Step through code').click();
  const steps=page.getByRole('dialog',{name:'Step through code'});
  await steps.locator('.step-rail button[data-kind=model]').click();
  if(width<780)await steps.locator('.step-code').evaluate(el=>el.scrollIntoView({block:'start'}));
  await page.mouse.move(0,0);
  await picture('step-values');
  await button('Next code step').click();
  await button('Map the call').click();
  await expect(steps.locator('.step-places [aria-current]')).toContainText('File system');
  await expect(steps.locator('.step-annotation')).toContainText('96 of 256 bytes');
  if(width<1050)await steps.locator('.step-map').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.mouse.move(0,0);
  await picture('step-path');
  await close();
  if(width>=1200){
    await button('Focus on the map').click();
    await page.locator('.map-player [data-visit="trace.windows.ntdll"]').click();
    await expect(page.locator('.mp-info')).toContainText('Enter a system service');
    await page.mouse.move(0,0);
    await picture('map-trace');
    await button('Restore panels').click();
    await button('Encyclopedia index').click();
  }else{
    await page.locator('#global-search').click();
    await paste.fill('');
    await page.locator('.search-guide').getByText('Browse encyclopedia index').click();
  }
  await button('Atlas').click();
  await button('Find a destination').click();
  await page.locator('.topic-finder').getByRole('searchbox').fill('usb');
  await page.mouse.move(0,0);
  await picture('finder');
}
try {
  const browser = await chromium.launch();
  try {
    for (const [label,width,height] of sizes) {
      if (names.length && !names.includes(label)) continue;
      const page = await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'});
      observe(page);
      await atlasViews(page,label,width);
      // Use a new storage context so the file-open review still begins
      // in its initial language with the original learning path.
      await page.context().close();
      const simulated=await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'});
      await resultViews(simulated,label,width);
      await simulated.context().close();
      const entry=await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'});
      await fileViews(entry,label);
      await entry.context().close();
    }
    await writeFile(join(folder,'visual-checks.json'),JSON.stringify({testedAt:new Date().toISOString(),
      chromium:browser.version(),local,atlas:catalog.digest,measurements,errors},null,2));
    if (errors.length) throw new Error([...new Set(errors)].join('\n'));
  } finally { await browser.close(); }
} finally { await server?.close(); }

async function resultViews(page:Page,label:string,width:number){
  observe(page);
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto(origin,{waitUntil:'networkidle'});
  if(width<1200)await page.locator('.pane-switcher').getByRole('button',{name:'Simulator'}).click();
  await button('256 bytes').click();
  await page.locator('.lab-actions .primary').click();
  await button('Follow reference trace').click();
  const trace=page.locator('#workpad .trace');
  await expect(trace.locator('.saved-result')).toContainText('96 of 256 bytes');
  const focus=trace.locator('.run-landmarks fieldset button').last();
  if(await focus.isVisible())await focus.click();
  else await trace.locator('.timeline button').nth(5).click();
  await expect(trace.locator('.narration h3')).toContainText('Reference · 06');
  await page.mouse.move(0,0);
  await capture(page,label+'-atlas-run-trace');
  await button('Open walkthrough').click();
  const walk=page.getByRole('dialog',{name:'Animation timeline'});
  await expect(walk.locator('.saved-result')).toContainText('96 of 256 bytes');
  await expect(walk.locator('.run-landmarks fieldset button').last()).toHaveAttribute('aria-current','step');
  if(width<851)await walk.locator('.run-landmarks').evaluate(el=>el.scrollIntoView({block:'end'}));
  await page.mouse.move(0,0);
  await capture(page,label+'-atlas-run-timeline');
  await walk.locator('.saved-result').click();
  await expect(page.locator('.model-readout')).toBeFocused();
}

async function fileViews(page:Page,label:string){
  observe(page);
  await page.goto(`${origin}#/file-open`,{waitUntil:'networkidle'});
  await page.locator('[data-content-digest]').waitFor({state:'attached'});
  await capture(page,label);
  if (label === 'desktop' || label === 'phone' || label === 'wide') {
    const click = (selector:string) => page.locator(selector).filter({visible:true}).first().click();
    if (label !== 'phone') {
      await click('[data-action=next]');
      await click('[data-action=next]');
      await click('[data-action=graph]');
      await page.locator('[data-view=graph]').waitFor();
      if (await page.locator('[data-action=expand]').getAttribute('aria-expanded') !== 'true') await click('[data-action=expand]');
      await capture(page, `${label}-graph`);
      await click('[data-action=layer]');
      await click('[data-action=simulation]');
    } else {
      await page.locator('.pane-switcher').getByRole('button',{name:'Trace', exact:true}).click();
      await page.locator('.timeline button').nth(5).click();
      await capture(page,'phone-trace');
      await page.getByRole('button',{name:'Simulator', exact:true}).first().click();
    }
    await page.locator('textarea.plain-editor, .cm-content').first().waitFor();
    await page.getByRole('button',{name:'Simulate file open',exact:true}).click();
    await capture(page,`${label}-simulator`);
    if (label === 'desktop') {
      await page.getByRole('button',{name:'Expand workbench'}).click();
      await page.getByRole('tab',{name:'Python',exact:true}).click();
      await page.getByRole('button',{name:'Exclusive',exact:true}).click();
      await page.getByRole('button',{name:'Simulate file open',exact:true}).click();
      await capture(page,'expanded');
      await page.getByRole('button',{name:'Restore workbench'}).click();
      await page.getByRole('link',{name:'Learn',exact:true}).click();
      await capture(page,'lesson');
    }
    if (label === 'wide') {
      await click('[data-action=trace]');
      await page.locator('.timeline button').nth(6).click();
      await capture(page,'handoff');
    }
  }
}

function observe(page:Page){
  page.setDefaultTimeout(20_000);
  page.setDefaultNavigationTimeout(45_000);
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0,200)); });
  page.on('pageerror', e => errors.push(e.message));
  page.on('request',request=>{
    if(!request.url().startsWith(origin)||request.method()!=='GET')errors.push('Unexpected request');
  });
}
