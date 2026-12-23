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

async function home(page:Page,width:number,manual=false){
  test.setTimeout(65000);
  await page.setViewportSize({width,height:width>825?768:740});
  await page.emulateMedia({reducedMotion:manual?'reduce':'no-preference'});
  await page.addInitScript({path:axePath});
  await startAtlas(page);
  const lab=page.getByRole('dialog',{name:'Windows infrastructure'});
  const action=(name:string)=>lab.getByRole('button',{name,exact:true});
  const option=(name:string)=>lab.getByRole('combobox',{name,exact:true});
  const status=lab.getByRole('status');
  return {lab,action,option,status};
}



async function inspect(page:Page){
  const ui=page.getByRole('dialog');
  await expect(ui).toHaveCount(1);
  expect(await ui.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await ui.locator('button:visible,a:visible,select:visible,summary:visible').evaluateAll(list=>list.filter(el=>{
    const r=el.getBoundingClientRect();
    return Math.min(r.width,r.height)<43.98||el.scrollWidth-el.clientWidth>1;
  }).map(el=>el.getAttribute('aria-label')??el.textContent))).toEqual([]);
  await audit(page);
}

test('specific infrastructure searches open the requested case with keyboard selection',async({page})=>{
  const {lab,status}=await home(page,390,true);
  const search=page.locator('#global-search');
  for(const [query,label] of [['DNS cache hit','Cache hit'],['HTTP 503','Queue full'],['Hyper-V private switch','Private']] as const){
    await search.fill(query);
    const hit=page.locator('#search-results [role=option]').filter({hasText:'Office network · '+label});
    await expect(hit).toBeVisible();
    await hit.focus();
    await page.keyboard.press('Enter');
    await expect(status).toContainText(label+' · Step 1 of');
    await page.keyboard.press('Escape');
    await expect(lab).not.toBeVisible();
  }
});

for(const width of [1366,320]){
  test('office choices link scenarios, machines, sources and matching code at '+width,async({page})=>{
    const {lab,option,action,status}=await home(page,width,true);
    const search=page.locator('#global-search');
    await search.fill('Office network');
    const rows=page.locator('#search-results [role=option]');
    await expect(rows.filter({hasText:'Infrastructure · Office network'})).toHaveCount(12);
    await rows.filter({hasText:'Resolve a name'}).click();
    await expect(lab).toBeVisible();
    await expect(status).toContainText('Ask for addresses');
    await expect(action('Play')).toHaveCount(0);
    const devices=lab.locator('.office-floor button');
    await expect(devices).toHaveCount(16);
    await inspect(page);
    await devices.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(devices.nth(1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(status).toContainText('No usable cached answer');
    await action('Step').click();
    await expect(devices.nth(2)).toHaveAttribute('aria-pressed','true');
    await expect(status).toContainText('Reach the configured server');
    if(width===320){
      await action('Step details').click();
      await expect(lab.locator('.o-details')).toBeFocused();
    }
    await lab.locator('.o-inspect summary').click();
    await expect(lab.locator('.o-inspect a').first()).toHaveAttribute('href',/learn\.microsoft\.com/);
    await action('Compare').click();
    await expect(lab.locator('.o-case')).toHaveCount(2);
    await inspect(page);
    await lab.locator('.o-case').last().getByRole('button',{name:/Use the local answer/}).click();
    await expect(status).toContainText('Cache hit · Step 2 of 3');
    await expect(lab.getByRole('group',{name:'Office playback'})).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Receive two candidates');
    await action('Related code').click();
    await expect(lab.locator('.o-snippet pre')).toContainText('GetAddrInfoW');
    await option('Example language').selectOption('rust');
    await expect(lab.locator('.o-snippet strong')).toContainText('2 candidates');
    await inspect(page);
    await option('Office scenario').selectOption('web');
    await action('Queue full').click();
    await lab.locator('.o-panel nav button').last().click();
    await expect(status).toContainText('Read 503 successfully');
    await expect(lab.locator('.o-snippet strong')).toContainText('503');
    await expect(option('Example language')).toHaveValue('rust');
    await action('Open in editor').click();
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.web');
    await expect(page.locator('#workpad').getByRole('tab',{name:'Rust'})).toHaveAttribute('aria-selected','true');
    await page.locator('.lab-actions .primary').click();
    await expect(page.locator('.lab-result')).toContainText('503');
    await search.click();
    await page.getByRole('button',{name:'Explore infrastructure'}).click();
    await expect(status).toContainText('Read 503 successfully');
    await action('Map').click();
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.web');
    await expect(page.locator('#dossier-title')).toContainText(/HTTP status/i);
  });
}

test('playback stops for an inspection, saved notes and explicit draft decisions',async({page})=>{
  const {lab,action,status,option}=await home(page,1366);
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await button('Windows system view').first().click();
  await page.getByRole('dialog',{name:'Windows system view'}).getByRole('button',{name:'Infrastructure',exact:true}).click();
  await option('Office playback speed').selectOption('2');
  await action('Play').click();
  await expect(status).toContainText('No usable cached answer',{timeout:9000});
  await action('Add note').click();
  await expect(action('Play')).toBeVisible();
  await lab.locator('textarea').fill('Closest answer');
  await action('Bookmark').click();
  await action('Map').click();
  await expect(page.locator('#architecture-workspace')).toBeFocused();
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.dns');
  await button('Plain editor').click();
  const draft=page.locator('.plain-editor');
  await draft.fill('preserve my own draft');
  await page.locator('#dossier-tab').getByRole('button',{name:'Infrastructure',exact:true}).click();
  await expect(status).toContainText('No usable cached answer');
  await action('Edit note').click();
  await expect(lab.locator('textarea')).toHaveValue('Closest answer');
  await action('Related code').click();
  await action('Open in editor').click();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await button('Cancel').click();
  await expect(action('Open in editor')).toBeFocused();
  await action('Open in editor').click();
  await button('Open my draft').click();
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue('preserve my own draft');
  await button('Windows system view').first().click();
  await page.getByRole('dialog',{name:'Windows system view'}).getByRole('button',{name:'Infrastructure',exact:true}).click();
  await action('Related code').click();
  await action('Open in editor').click();
  await button('Replace with Any family').click();
  await expect(draft).toHaveValue(/GetAddrInfoW/);
  await button('Windows system view').first().click();
  await page.getByRole('dialog',{name:'Windows system view'}).getByRole('button',{name:'Infrastructure',exact:true}).click();
  await action('Back to system view').click();
  await page.getByRole('dialog',{name:'Windows system view'}).getByRole('button',{name:'Close',exact:true}).click();
  await expect(button('Windows system view').first()).toBeFocused();
});
