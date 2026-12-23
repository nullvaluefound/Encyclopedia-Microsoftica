import {strict as assert} from 'node:assert';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit,expect} from '@playwright/test';
import {facilitatorPage} from './facilitator.ts';
import {fields,optionalFlags,snapshot,decode} from './facilitator/model.js';

const {html,name,identity}=await facilitatorPage();
const preview=process.argv.includes('--preview');
const file=resolve(preview?'.tmp':'releases',preview?'preview-facilitator.html':name);
const output=resolve('.tmp','review-facilitator');
await mkdir(output,{recursive:true});
if(preview)await writeFile(file,html);
assert.equal(await readFile(file,'utf8')===html,true,'Workbook must match current build');
const sizes=[[1680,945],[1366,768],[1200,720],[920,765],[768,1024],[600,840],[390,844],[320,640],[640,320]];
const apps=[
  {engine:chromium},{engine:firefox},{engine:webkit},
  ...(process.argv.includes('--installed')?[{engine:chromium,channel:'msedge'},{engine:chromium,channel:'chrome'}]:[]),
];
const url=pathToFileURL(file).href;
const setup=(tier,group=0)=>({tier,group,...Object.fromEntries(fields(tier).map(({id})=>[id,0]))});
const forms=Array.from({length:8},(_,i)=>({...setup(0,i%2),orient:1,evidence:1,boundary:Number(i<6)}));
const checks=Array.from({length:12},(_,i)=>({...setup(1,i%2),trace:60,elapsed:160,actions:2,back:1,benefit:1,post0:1,
  post1:Number(i<6),post2:Number(i>=6),['flag'+optionalFlags.indexOf('Adjusted timing')]:Number(i===0)}));
const full=[...forms,...checks];

async function audit(page,label){
  const issues=await page.evaluate(async()=>{
    const {violations}=await window.axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary.slice(0,220)])]);
  });
  if(issues.length)console.log(label,JSON.stringify(issues).slice(0,550));
  assert.deepEqual(issues,[]);
}
async function checkLayout(page,label,capture){
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    const issues=await page.evaluate(()=>{
      const failures=[];
      if(document.documentElement.scrollWidth>innerWidth)failures.push('page overflow');
      for(const el of document.querySelectorAll('button,summary,select,input:not([type="checkbox"]),label.check')){
        if(!el.getClientRects().length)continue;
        const rect=el.getBoundingClientRect();
        if(rect.height<43.9||rect.width<43.9)failures.push(el.outerHTML.slice(0,70)+' target');
        if(!el.closest('.scroll')&&(rect.left<0||rect.right>innerWidth+1))failures.push(el.outerHTML.slice(0,70)+' spills');
        if(el.tagName==='BUTTON'&&el.scrollHeight>el.clientHeight+1)failures.push(el.innerText+' cropped');
      }
      return failures;
    });
    if(issues.length)console.log(width,label,issues.slice(0,4));
    assert.deepEqual(issues,[]);
    if(capture&&[1366,320].includes(width)){
      await page.screenshot({path:resolve(output,label+'-'+width+'.png'),fullPage:true});
    }
  }
  await page.setViewportSize({width:1366,height:768});
}
for(const {engine,channel} of apps){
  if(process.argv.includes('--fast')&&engine!==chromium)continue;
  const browser=await engine.launch(channel?{channel}:{});
  const label=channel??engine.name();
  console.log('Checking',label,browser.version());
  try{
    const context=await browser.newContext({acceptDownloads:true});
    const issues=[];
    await context.route(/^https?:/,route=>{issues.push('External request');return route.abort();});
    await context.addInitScript(()=>{
      document.addEventListener('securitypolicyviolation',e=>document.documentElement.setAttribute('data-policy-error',e.violatedDirective));
    });
    const page=await context.newPage();
    await page.addInitScript({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')});
    page.on('pageerror',error=>{issues.push(error.message);console.log(error.message);});
    page.setDefaultTimeout(9000);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    const buttons=name=>page.getByRole('button',{name,exact:true});
    const press=async name=>buttons(name).press('Enter');
    const field=key=>page.locator('[name="'+key+'"]');
    const set=(name,value=1)=>field(name).selectOption(String(value));
    const number=(name,n)=>field(name).fill(String(n));
    const check=key=>field(key).check();
    const load=async data=>{
      await expect(page.locator('#import')).toBeEnabled();
      await page.locator('#file').setInputFiles({name:'study.json',mimeType:'application/json',buffer:Buffer.from(data)});
    };
    const capture=engine===chromium&&!channel;
    const verify=async state=>{
      await checkLayout(page,state,capture);
      await audit(page,state);
    };
    await expect(buttons('Prepare FD01')).toBeVisible();
    await expect(page.locator('#export')).toBeDisabled();
    await verify('blank');
    await press('Protocol & key');
    await expect(page.locator('#protocol table tbody tr')).toHaveCount(5);
    await verify('protocol');
    await press('Record a session');
    await press('Prepare FD01');
    await verify('formative');
    await press('Record session');
    await expect(field('consent')).toBeFocused();
    await check('consent');await set('proxy',0);
    for(const key of ['orient','evidence','boundary'])await set(key);
    await number('retries',0);await set('help',0);await set('attempt',0);
    await check('flag0');await check('agree');
    await press('Record session');
    await expect(page.locator('#totals')).toContainText('1/1 · 100%');
    await load('{invalid');
    await expect(page.locator('#status')).toContainText('unchanged');
    await load(snapshot({...identity,version:'wrong'},full));
    await expect(page.locator('#status')).toContainText('unchanged');
    await expect(page.locator('#totals')).toContainText('FD01');
    await load(snapshot(identity,forms));
    await expect(page.locator('#confirm')).toBeVisible();
    await page.locator('#confirm').getByRole('button',{name:'Cancel'}).press('Enter');
    await expect(page.locator('#status')).toContainText('Import cancelled');
    await expect(page.locator('#totals')).toContainText('1/1 · 100%');
    await load(snapshot(identity,forms));
    await expect(page.locator('#accept')).toBeVisible();
    await page.locator('#accept').press('Enter');
    await expect(page.locator('#totals')).toContainText('6/8 · 75%');
    await press('Record a session');
    await press('Prepare CD01');
    await verify('comparative');
    await expect(page.locator('#assignment')).toContainText('Reference first');
    await check('consent');await set('baseline',0);
    await set('lookup0',0);await set('lookup1',3);
    await number('elapsed0',60);await number('elapsed1',300);
    const task=page.locator('fieldset').filter({hasText:'Guided journey'});
    await task.getByRole('button',{name:'Start',exact:true}).press('Enter');
    await task.getByRole('button',{name:'Mark trace start'}).press('Enter');
    await task.getByRole('button',{name:'Pause'}).press('Enter');
    await task.getByRole('button',{name:'Use time'}).press('Enter');
    assert(Number(await field('elapsed').inputValue())>0);
    assert(await field('trace').inputValue()!=='');
    await number('elapsed',120);await number('trace',30);await number('actions',2);
    for(const key of ['first','loop','help','attempt','agreement'])await set(key,0);
    for(const key of ['back','benefit','resume','credit','confidence'])await set(key);
    for(let i=0;i<5;i++){await set('pre'+i,0);await set('post'+i,Number(i<3));}
    await number('retries',0);await check('agree');
    await number('trace',130);
    await press('Record session');
    await expect(page.locator('#error')).toContainText('trace start');
    await number('trace',30);
    await press('Record session');
    await expect(page.locator('#totals')).toContainText('+60 pp');
    const [download]=await Promise.all([page.waitForEvent('download'),press('Export workbook')]);
    const result=decode(identity,await readFile(await download.path(),'utf8'));
    assert.equal(result.length,9);assert.equal(result[8].elapsed,120);
    await load(snapshot(identity,full));
    await expect(page.locator('#accept')).toBeVisible();
    await page.locator('#accept').press('Enter');
    await expect(page.locator('#totals')).toContainText('Submit findings for independent review');
    await verify('results');
    await page.emulateMedia({media:'print'});
    await expect(page.locator('#report')).toBeVisible();
    await expect(page.locator('#session')).toBeHidden();
    await expect(page.locator('#protocol')).toBeHidden();
    await expect(page.locator('#totals table').first()).toBeVisible();
    await expect(page.locator('#totals button').first()).toBeHidden();
    await page.emulateMedia({media:'screen'});
    await press('Review CD01');
    await check('consent');await check('agree');await check('flag'+optionalFlags.indexOf('Accessibility'));
    await press('Save correction');await expect(page.locator('#accept')).toBeVisible();
    await page.locator('#accept').press('Enter');
    await expect(page.locator('#totals')).toContainText('Stop and remediate');
    await press('Record a session');
    await expect(buttons('Prepare CD07')).toHaveCount(0);
    await press('Clear workbook');
    await expect(page.locator('#accept')).toBeVisible();
    await page.locator('#accept').press('Enter');
    await expect(buttons('Prepare FD01')).toBeVisible();
    await expect(page.locator('#export')).toBeDisabled();
    await expect(page.locator('html')).not.toHaveAttribute('data-policy-error',/.+/);
    await expect(page.locator('#reportTitle')).toHaveText('Study results');
    assert.deepEqual(issues,[]);
    console.log(label,'passed',JSON.stringify({screens:5,widths:sizes.length,audits:5,syntheticRecords:20,issues:0}));
  }finally{await browser.close();}
}
