import {expect,test,type Page} from '@playwright/test';
import {openPublished,startAtlas} from './navigation';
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

const entries=[
  ['investigate/windows','Investigations','#inv-title'],
  ['story/open.dialogs.filter-list','Windows stories','.story-player'],
  ['office/lookup.a.dns-zone','Windows infrastructure','.o-read'],
  ['office/lookup.b.addr-list','Windows infrastructure','.o-read'],
  ['task/open.dialogs.filter-list','Windows system view','.pc-details'],
  ['system/windows.ntdll','Windows system view','.pc-details'],
  ['experiment/cpu','Interactive experiments','.cpu-lab'],
  ['experiment/pen','Interactive experiments','.pen-board'],
  ['experiment/io','Interactive experiments','.rr-lab'],
  ['experiment/messages','Interactive experiments','.window-loop'],
  ['experiment/memory','Interactive experiments','.vp-lab'],
  ['program/text.rust','Multi-call labs','.program-goal'],
  ['example/file-open.csharp','Complete examples','.listing-code[data-language=csharp]'],
  ['timeline/windows.ntdll.handoff','Animation timeline','.walk-stage'],
  ['timeline/file-open.02-createfilew.sequence','Animation timeline','.walk-body[data-chart=true]'],
] as const;

const address=(page:Page,fragment:string)=>page.evaluate(item=>{location.hash='#/'+item;},fragment);
const action=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});

for(const width of [320,1366]){
  test('published activity addresses travel between diagrams and return focus at '+width,async({page})=>{
    test.setTimeout(115000);
    await page.setViewportSize({width,height:width===320?640:768});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.addInitScript({path:axePath});
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
      writeText:async()=>{throw Error('The browser is offline.');},
    }}));
    const errors:string[]=[];
    page.on('pageerror',error=>errors.push(error.message));
    await startAtlas(page);
    for(const [path,title,selector] of entries){
      await address(page,path);
      const dialog=page.getByRole('dialog',{name:title,exact:true});
      await expect(dialog.locator(selector).first(),path).toBeVisible();
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      await expect(page.locator('main')).toHaveCount(1);
      await expect(page.locator('#study-inspector')).toHaveCount(1);
      await expect(page).toHaveURL(/#\/explore\//);
      const trigger=action(page,'Local activity link');
      await expect(trigger).toBeVisible();
      expect(await trigger.evaluate(el=>{
        const b=el.getBoundingClientRect();
        const point=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
        return b.width>=43.9&&b.height>=43.9&&b.left>=0&&b.right<=innerWidth&&!!point&&el.contains(point);
      }),path).toBe(true);
      await trigger.click();
      const field=page.getByRole('textbox',{name:'Activity address'});
      await expect(field).toBeFocused();
      const expected=new URL(page.url()).origin+'/#/'+path;
      await expect(field).toHaveValue(expected);
      expect(await field.evaluate((input:HTMLInputElement)=>input.selectionEnd===input.value.length&&input.selectionStart===0)).toBe(true);
      if(path==='office/lookup.a.dns-zone'){
        await action(page,'Copy address').click();
        await expect(page.getByRole('status')).toContainText('Copy the selected text');
        await expect(field).toBeFocused();
        await audit(page);
      }
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
      expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth),path).toBeLessThanOrEqual(1);
    }
    await action(page,'Close').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.trace-position')).toContainText('2/15');
    expect(errors).toEqual([]);
  });
}

test('fresh links use the requested language and a local draft survives changes, Back and invalid addresses',async({page})=>{
  test.setTimeout(65_000);
  const requests:string[]=[];
  page.on('request',req=>{if(req.url().includes('my-draft-17'))requests.push(req.url());});
  await openPublished(page, '/#/example/windows.rust');
  const dialog=page.getByRole('dialog',{name:'Complete examples',exact:true});
  await expect(dialog.locator('.listing-code')).toHaveAttribute('data-language','rust');
  await page.evaluate(()=>history.replaceState(history.state,'','/?unused=private'+location.hash));
  await dialog.getByRole('button',{name:'Python',exact:true}).click();
  await action(page,'Local activity link').click();
  const field=page.getByRole('textbox',{name:'Activity address'});
  await expect(field).toHaveValue(new URL(page.url()).origin+'/#/example/windows.python');
  await page.keyboard.press('Escape');
  await action(page,'Close').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const first=page.url();
  await address(page,'program/text.c');
  await expect(page.getByLabel('Program language',{exact:true})).toHaveValue('c');
  const editor=page.locator('.program-code .cm-content');
  await expect(editor).toBeVisible();
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText('my-draft-17');
  await expect(editor).toContainText('my-draft-17');
  await action(page,'Local activity link').click();
  await expect(field).toHaveValue(new URL(page.url()).origin+'/#/program/text.c');
  await page.keyboard.press('Escape');
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(first);
  await address(page,'program/text.powershell');
  await expect(page.getByLabel('Program language',{exact:true})).toHaveValue('c');
  await expect(editor).toContainText('my-draft-17');
  await address(page,'program/text.powershell?x=invalid');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Unavailable');
  await address(page,'program/text.powershell');
  await expect(editor).toContainText('my-draft-17');
  expect(requests).toEqual([]);
  expect(await page.evaluate(()=>JSON.stringify(history.state))).not.toMatch(/my-draft-17|program|powershell/);
});

test('a direct link pauses the running timeline and captures the visible step and style',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await openPublished(page, '/#/timeline/windows.ntdll.sequence');
  const panel=page.getByRole('dialog',{name:'Animation timeline'});
  await expect(panel.locator('.walk-body')).toHaveAttribute('data-chart','true');
  await expect(page.locator('.trace-position')).toContainText('3/8');
  await panel.getByRole('button',{name:'Handoff',exact:true}).click();
  await panel.getByRole('button',{name:'Play',exact:true}).click();
  await expect(panel.getByRole('button',{name:'Pause',exact:true})).toBeVisible();
  await action(page,'Local activity link').click();
  const url=await page.getByRole('textbox',{name:'Activity address'}).inputValue();
  expect(url).toContain('#/timeline/windows.');
  expect(url).toMatch(/\.handoff$/);
  await page.keyboard.press('Escape');
  await expect(panel.getByRole('button',{name:'Play',exact:true})).toBeVisible();
  await panel.getByRole('button',{name:'Next',exact:true}).click();
  await action(page,'Local activity link').click();
  await expect(page.getByRole('textbox',{name:'Activity address'})).not.toHaveValue(url);
});

test('browser navigation also leaves manually opened activities',async({page})=>{
  await startAtlas(page);
  await action(page,'Read article').click();
  await expect(page).toHaveURL(/#\/article\//);
  await action(page,'Windows system view').click();
  await expect(action(page,'Local activity link')).toBeVisible();
  await page.locator('.pc-office').click();
  await expect(page.locator('.office-floor')).toBeVisible();
  await expect(page.locator('main')).toHaveCount(1);
  await action(page,'Back to system view').click();
  await expect(page.locator('.pc-scene')).toBeVisible();
  await expect(page.locator('main')).toHaveCount(1);
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#architecture-workspace')).toBeVisible();
  await action(page,'Windows stories').click();
  await page.locator('[data-story="open"]').click();
  await expect(action(page,'Local activity link')).toBeVisible();
  await address(page,'story/open.unknown-place');
  await expect(page.getByRole('alert')).toContainText('Unavailable');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
