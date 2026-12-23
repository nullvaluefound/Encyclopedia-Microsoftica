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
const stepper=(page:Page)=>page.getByRole('dialog',{name:'Step through code'});
const map=(page:Page)=>page.getByRole('region',{name:'Call on the reference path'});
const places=(page:Page)=>map(page).locator('.step-places button');
const current=(page:Page)=>map(page).locator('[aria-current]');

async function inFrame(page:Page){
  await expect.poll(()=>stepper(page).evaluate(node=>{
    const failures:string[]=[];
    for(const [outer,inner] of [['.step-rail','[aria-current]'],['.step-places','[aria-current]'],['.guide-excerpt','[data-current=true] mark']] as const){
      const box=node.querySelector(outer)?.getBoundingClientRect();
      const hit=node.querySelector(outer+' '+inner)?.getBoundingClientRect();
      if(!box||!hit||hit.left<box.left-1||hit.right>box.right+1||hit.top<box.top-1||hit.bottom>box.bottom+1)failures.push(outer);
    }
    if(node.scrollWidth>node.clientWidth+1)failures.push('dialog overflow');
    for(const el of node.querySelectorAll<HTMLElement>('button,select')){
      if(el.getClientRects().length&&(el.scrollWidth-el.clientWidth>1||Math.min(el.offsetWidth,el.offsetHeight)<44)){
        failures.push(el.getAttribute('aria-label')??el.textContent??el.tagName);
      }
    }
    return failures;
  })).toEqual([]);
}

test('resize keeps the active code, value and both paths aligned, then opens the exact reference stop',async({page})=>{
  await page.addInitScript({path:axePath});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:1366,height:768});
  await startAtlas(page);
  await button(page,'Plain editor').click();
  const editor=page.locator('.plain-editor');
  const draft=(await editor.inputValue()).replace('32','257');
  await editor.fill(draft);
  await button(page,'Step through code').click();
  await button(page,'Map the call').press('Enter');
  await expect(places(page)).toHaveCount(8);
  await expect(current(page)).toHaveAccessibleName('Reference stop 2 · Win32 API · Call');
  await expect(map(page)).toContainText('Result focus at 6');
  await inFrame(page);
  await places(page).last().press('Home');
  await expect(places(page).first()).toBeFocused();
  await places(page).first().press('ArrowRight');
  await expect(places(page).nth(1)).toBeFocused();
  await expect(map(page)).toContainText('Follow the user-mode path');
  await places(page).nth(1).press('End');
  await expect(current(page)).toContainText('Disk');
  await expect(stepper(page).locator('.step-annotation code')).toHaveText('257');
  await button(page,'Skip to call').click();
  await expect(current(page)).toContainText('Win32 API');
  await button(page,'Skip to result').click();
  await expect(stepper(page).locator('.step-annotation')).toContainText('96 of 257 bytes');
  await expect(current(page)).toHaveAccessibleName('Reference stop 6 · File system · Result focus');
  await inFrame(page);
  await audit(page);
  for(const width of [320,390,768,1366,320]){
    await page.setViewportSize({width,height:640});
    await inFrame(page);
  }
  await map(page).evaluate(el=>el.scrollIntoView({block:'nearest'}));
  await expect(stepper(page).getByRole('button',{name:'Close',exact:true})).toBeInViewport({ratio:0.98});
  await audit(page);
  await current(page).press('ArrowLeft');
  await expect(places(page).nth(4)).toBeFocused();
  await inFrame(page);
  await button(page,'Open stop 5 in trace').press('Enter');
  await expect(stepper(page)).toHaveCount(0);
  await expect(page.locator('.trace .timeline button[aria-current]')).toHaveAccessibleName(/^5 · Interpret the read/);
  await page.locator('.pane-switcher button').nth(3).click();
  await expect(editor).toHaveValue(draft);
});

test('long stops use actual lesson events and repeated components have separate evidence',async({page})=>{
  await page.addInitScript({path:axePath});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:320,height:640});
  await startAtlas(page,'file-open');
  await page.locator('.pane-switcher button').nth(3).click();
  await button(page,'Step through code').click();
  const codes=stepper(page).locator('.step-rail button');
  await codes.first().press('End');
  await button(page,'Map the call').click();
  await expect(places(page)).toHaveCount(15);
  await expect(codes.last()).toHaveAttribute('aria-current','step');
  await inFrame(page);
  await places(page).nth(6).click();
  await expect(map(page)).toContainText('I/O Manager handles NtCreateFile');
  await places(page).nth(9).click();
  await expect(map(page)).toContainText('The I/O Manager prepares the open');
  await inFrame(page);
  await page.setViewportSize({width:1280,height:840});
  await inFrame(page);
  await audit(page);
  await button(page,'Stop evidence').press('Enter');
  await expect(stepper(page)).toHaveCount(0);
  await expect(page.locator('.dossier')).toContainText('The I/O Manager prepares the open');
  await expect(page.locator('.dossier .citation a').first()).toHaveAttribute('href',/^https:\/\/learn\.microsoft\.com\//);
});

test('playing to a result follows the outcome and manual path inspection pauses playback',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:1366,height:825});
  await startAtlas(page);
  await button(page,'96 bytes').click();
  await button(page,'Step through code').click();
  await button(page,'Map the call').click();
  await expect(current(page)).toContainText('Win32 API');
  await button(page,'Play code steps').click();
  await places(page).nth(2).click();
  await expect(button(page,'Play code steps')).toBeVisible();
  await expect(current(page)).toContainText('NTDLL');
  await stepper(page).locator('.step-rail [data-kind=model]').click();
  await stepper(page).getByLabel('Code step speed').selectOption('2');
  await button(page,'Play code steps').click();
  await expect(current(page)).toContainText('I/O Manager');
  await expect(button(page,'Replay code steps')).toBeVisible();
  await button(page,'Hide path').press('Enter');
  await expect(map(page)).toHaveCount(0);
  await button(page,'Map the call').press('Enter');
  await expect(current(page)).toContainText('I/O Manager');
  await page.keyboard.press('Escape');
  await expect(button(page,'Step through code')).toBeFocused();
});
