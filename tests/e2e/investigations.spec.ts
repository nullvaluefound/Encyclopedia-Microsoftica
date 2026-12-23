import {expect,test,type Page} from '@playwright/test';
import {startAtlas} from './navigation';
import {createRequire} from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
async function audit(page:Page){
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])]);
  });
  expect(issues).toEqual([]);
}

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const panel=(page:Page)=>page.getByRole('dialog',{name:'Investigations',exact:true});
const back=(page:Page)=>button(page,'Return to investigation');
async function fits(page:Page){
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect.poll(()=>panel(page).evaluate(scope=>{
    const bad=Array.from(scope.querySelectorAll('button,summary,input,select')).filter(n=>{
      const r=n.getBoundingClientRect();
      return n.getClientRects().length>0&&(Math.min(r.width,r.height)<43.9||n.scrollWidth>n.clientWidth+1&&n.tagName==='BUTTON');
    }).map(n=>(n.getAttribute('aria-label')??n.textContent)?.slice(0,80));
    if(scope.scrollWidth>scope.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1)bad.push('overflow');
    return bad;
  })).toEqual([]);
}

for(const width of [320,1366]){
  test('investigation follows a short read through all earned goals at '+width,async({page})=>{
    test.setTimeout(120000);
    const issues:string[]=[];
    page.on('pageerror',e=>issues.push(e.message));
    await page.addInitScript({path:axePath});
    await page.setViewportSize({width,height:width===320?660:768});
    await startAtlas(page);
    const go=async(name:string)=>button(page,name).click();
    await button(page,'Help').press('Enter');
    await page.getByRole('dialog',{name:'Workbench help'}).getByRole('button',{name:'Guided labs',exact:true}).click();
    await go('Investigations');
    const inv=panel(page);
    await expect(inv.locator('h3')).toContainText('256 bytes');
    await expect(inv.locator('.inv-count')).toHaveText('0 / 5 goals');
    await fits(page);await audit(page);
    await go('Go to goal 4 · The file cursor');
    await expect(inv.locator('[data-goal=program]')).toBeFocused();
    await go('Open practice');
    const field=page.locator('.practice-input input');
    await field.fill('96');
    await go('Simulate and check');
    await expect(page.locator('.practice-check')).toContainText('Try a different input');
    await field.fill('97');
    await go('Simulate and check');
    await expect(page.locator('.practice-check')).toContainText('Goal reached');
    await page.keyboard.press('Escape');
    await expect(back(page)).toHaveText(/1\/5/);
    await back(page).press('Enter');
    await expect(inv.locator('[data-next=true]')).toHaveAttribute('data-goal','trace');
    await go('Recall steps');
    const drill=page.locator('dialog[open] .drill');
    for(const name of ['Win32 API','NTDLL','System call boundary','I/O Manager','File system','Storage I/O','Disk']){
      await drill.getByRole('button',{name,exact:true}).press('Enter');
      await drill.getByRole('button',{name:name==='Disk'?'See results':'Next link',exact:true}).press('Enter');
    }
    await expect(drill.locator('h3')).toContainText('You recalled every connection');
    await page.keyboard.press('Escape');
    await expect(back(page)).toHaveText(/2\/5/);
    await back(page).click();await go('Open questions');
    const box=page.locator('.knowledge');
    await box.getByRole('radio',{name:'Ntdll.dll',exact:true}).check();
    await go('Check answer');
    await expect(box.getByRole('status')).toContainText('Correct');
    await back(page).click();
    await expect(inv.locator('[data-goal=lesson]')).toContainText('1 of 2 checks passed');
    await go('Open questions');
    await box.getByRole('radio',{name:/No, the data may already be cached/}).check();
    await go('Check answer');
    await expect(back(page)).toHaveText(/3\/5/);
    await go('Retry');
    const wrong=box.locator('label').filter({hasNotText:'the data may already be cached'}).getByRole('radio').first();
    await wrong.check();
    await go('Check answer');
    await expect(box).toContainText('Your earlier correct answer still counts.');
    await back(page).click();
    await expect(inv.locator('[data-goal=lesson]')).toContainText('1 to review');
    await expect(inv.locator('.inv-count')).toHaveText('3 / 5 goals');
    await go('Open program');
    const lab=page.getByRole('dialog',{name:'Multi-call labs'});
    await lab.locator('summary').filter({hasText:'Worked solution'}).click();
    await go('Load solution');await go('Simulate program');
    await expect(lab.locator('.program-goal')).toContainText('Goal met');
    await page.keyboard.press('Escape');
    await expect(back(page)).toHaveText(/4\/5/);
    await back(page).click();await go('Practice comparison');
    await page.locator('.practice-input select').selectOption('0x10000000');
    await go('Simulate and check');
    await expect(page.locator('.practice-check')).toContainText('Progress saved locally');
    await page.keyboard.press('Escape');
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.caching');
    await expect(back(page)).toHaveText(/5\/5/);
    await back(page).click();
    await expect(inv.getByRole('status')).toContainText('All goals met');
    await expect(inv.locator('[data-next=true]')).toHaveCount(0);
    await go('Find a question');
    const filter=inv.getByRole('combobox',{name:'Show investigations'});
    await filter.selectOption('review');
    await expect(inv.locator('[data-question=windows]')).toBeVisible();
    await filter.selectOption('done');
    await expect(inv.locator('[data-question=windows]')).toBeVisible();
    await fits(page);await audit(page);
    await page.keyboard.press('Escape');
    await expect(back(page)).toBeFocused();
    await page.reload({waitUntil:'commit'});
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.caching');
    await expect(back(page)).toHaveCount(0);
    await page.evaluate(()=>{location.hash='#/investigate/windows';});
    await expect(inv.locator('.inv-count')).toHaveText('5 / 5 goals');
    await expect(inv.locator('[data-goal=lesson]')).toContainText('1 to review');
    await go('Open practice');
    await expect(field).toHaveValue('32');
    await page.keyboard.press('Escape');
    await back(page).click();await go('Unpin');
    await page.keyboard.press('Escape');
    await expect(back(page)).toHaveCount(0);
    expect(issues).toEqual([]);
  });
}

test('choose a question, enter an office stop and return through an article with a private draft',async({page})=>{
  test.setTimeout(90000);
  await page.addInitScript({path:axePath});
  await startAtlas(page);
  await button(page,'Plain editor').click();
  const editor=page.locator('#workpad .plain-editor');
  const draft=(await editor.inputValue())+' private-draft';
  await editor.fill(draft);
  await button(page,'Read article').click();
  await button(page,'Investigate this question').click();
  const inv=panel(page);
  await button(page,'Find a question').click();
  const query=inv.getByRole('searchbox',{name:'Find an investigation'});
  await expect(query).toBeFocused();
  await query.fill('zz-no-match-at-all');
  await button(page,'Show all investigations').click();
  await expect(query).toBeFocused();
  await query.fill('GetAddrInfoW DNS');
  await inv.locator('[data-question=dns]').click();
  await expect(inv.locator('h3')).toBeFocused();
  await expect(inv.locator('.inv-count')).toHaveText('0 / 4 goals');
  await page.setViewportSize({width:320,height:300});
  await fits(page);await audit(page);
  await inv.getByRole('button',{name:/Resolve a name.*Server needed/}).click();
  await expect(page.locator('.o-read h4')).toHaveText('Ask for addresses');
  await page.keyboard.press('Escape');
  await back(page).click();
  await inv.getByRole('button',{name:/Follow a socket connection/}).click();
  await expect(page.locator('.story-caption h3')).toHaveText('Collect address candidates');
  await page.keyboard.press('Escape');
  await back(page).click();
  await button(page,'Article & diagram').click();
  await expect(page.locator('#reading-title')).toContainText('address candidates');
  await back(page).click();await button(page,'Call guide').click();
  await expect(page.locator('#api-title')).toHaveText('GetAddrInfoW');
  await back(page).click();
  await button(page,'Find a question').click();
  await query.fill('SetFilePointerEx');
  await inv.locator('[data-question=windows]').click();
  await button(page,'Open practice').click();
  await expect(page.getByRole('alert')).toContainText('recognized example');
  await button(page,'Validate draft').click();
  await expect(editor).toHaveValue(draft);
  await expect(back(page)).toHaveText(/0\/5/);
});

test('search opens the selected investigation and transfers to an experiment, source program or lesson',async({page})=>{
  test.setTimeout(80000);
  await startAtlas(page);
  const query=page.locator('#global-search');
  const first=page.locator('#search-results [role=option]').first();
  async function open(term:string){
    await query.fill('investigate '+term);
    await expect(first).toContainText('Investigation');
    await query.press('Enter');
    await expect(panel(page)).toBeVisible();
  }
  await open('ReadFile');
  await expect(panel(page).locator('#inv-title')).toContainText('256 bytes');
  await panel(page).getByRole('button',{name:/Complete example/}).click();
  await expect(page.locator('.listing-head')).toContainText('ReadFile');
  await page.keyboard.press('Escape');
  await query.click();
  await page.locator('.search-guide').getByRole('button',{name:'Resume investigation'}).click();
  await expect(panel(page).locator('#inv-title')).toContainText('256 bytes');
  await button(page,'Unpin').click();await page.keyboard.press('Escape');
  await open('memory');
  await expect(panel(page).locator('.investigation')).toHaveAttribute('data-investigation','memory');
  await panel(page).getByRole('button',{name:/Experiment.*Virtual memory/}).click();
  await expect(page.locator('.vp-lab')).toBeVisible();
  await page.keyboard.press('Escape');
  await back(page).click();
  await button(page,'Open questions').click();
  await expect(page.locator('#learning-preview')).toBeVisible();
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.memory');
  await query.fill('ReadFile');
  await expect(first).toContainText('Open API lab');
});

test('a new focus target wins over a scheduled lesson jump',async({page})=>{
  await startAtlas(page);
  await page.evaluate(()=>{location.hash='#/investigate/memory';});
  await expect(panel(page).locator('#inv-title')).toBeVisible();
  await page.evaluate(async()=>{
    const go=document.querySelector<HTMLButtonElement>('[data-goal=lesson] button');
    if(!go)throw Error('Missing lesson');
    go.click();
    await Promise.resolve();
    document.getElementById('global-search')?.focus();
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
  });
  await expect(page.locator('#learning-preview')).toBeVisible();
  await expect(page.locator('#global-search')).toBeFocused();
  await page.keyboard.type('Investigate a slow app');
  const top=page.locator('#search-results [role=option]').first();
  await expect(top).toContainText('Windows story');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog',{name:'Windows stories'})).toBeVisible();
});

test('unpinning leaves the keyboard by the map title, even at high zoom',async({page})=>{
  test.setTimeout(60000);
  await startAtlas(page);
  for(const [width,height] of [[1366,768],[320,300],[320,640]] as const){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>{location.hash='#/investigate/windows';});
    await button(page,'Pin question').press('Enter');
    await page.keyboard.press('Escape');
    await back(page).press('Enter');
    await panel(page).locator('.inv-strip button').last().press('Enter');
    await expect(panel(page).locator('[data-goal=transfer]')).toBeFocused();
    await page.keyboard.press('Tab');
    const go=button(page,'Practice comparison');
    await expect(go).toBeFocused();
    await expect.poll(()=>go.evaluate(e=>{
      const r=e.getBoundingClientRect();
      return e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    })).toBe(true);
    await button(page,'Unpin').press('Enter');
    await page.keyboard.press('Escape');
    await expect(back(page)).toHaveCount(0);
    await expect(page.locator('.crumbs .read-topic')).toBeFocused();
  }
});
