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
  const lab=page.getByRole('dialog',{name:'Interactive experiments'});
  const action=(name:string)=>lab.getByRole('button',{name,exact:true});
  const option=(name:string)=>lab.getByRole('combobox',{name,exact:true});
  const status=lab.getByRole('status');
  return {lab,action,option,status};
}


for(const width of [1366,320]){
  test('find every experiment through search and work in the window without replacing an invalid draft at '+width,async({page})=>{
    const {lab,option,action,status}=await home(page,width,true);
    const search=page.locator('#global-search');
    const rows=page.locator('#search-results [role=option]');
    const panel=page.getByRole('dialog',{name:'Multi-call labs'});
    const input=panel.getByLabel('Multi-call lab',{exact:true});
    await page.keyboard.press('Control+k');
    await page.getByRole('button',{name:'Interactive experiments',exact:true}).click();
    await expect(search).toBeFocused();
    await expect(rows).toHaveCount(5);
    for(const [query,key] of [['drawing board','pen'],['read race','io'],['memory lab','memory'],['CPU lab','cpu'],['window message lab','messages']] as const){
      await search.fill(query);
      await expect(rows.first()).toContainText('Interactive experiment');
      await search.press('Enter');
      await expect(option('Experiment')).toHaveValue(key);
      await expect(status).toHaveCount(1);
      if(key!=='messages'){
        await page.keyboard.press('Escape');
        await expect(search).toBeFocused();
      }
    }
    const head=lab.locator('.loop-head');
    await expect(head).toContainText('Starter');
    await action('Key B').press('Enter');
    await action('Finish event').press('Enter');
    await expect(lab.locator('.loop-client text')).toHaveText('b');
    await expect.poll(()=>lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    await audit(page);
    await action('Open window program').click();
    await expect(input).toHaveValue('windows-ui');
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    const clear=panel.getByRole('button',{name:'Clear',exact:true});
    await clear.click();
    await expect(clear).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(search).toBeFocused();
    await search.fill('window experiment');
    await search.press('Enter');
    await expect(lab).toContainText('This experiment uses the starter');
    await action('Open window program').click();
    await expect(input).toHaveValue('windows-ui');
    await expect(clear).toBeDisabled();
    await panel.getByRole('button',{name:'Undo',exact:true}).click();
    await expect(clear).toBeEnabled();
    await page.keyboard.press('Escape');
    await search.fill('window experiment');
    await search.press('Enter');
    await expect(head).toContainText('Draft preview');
    await lab.locator('.loop-notes summary').click();
    await action('Translate a key').click();
    await expect(input).toHaveValue('keyboard');
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(search).toBeFocused();
  });
}
