import {openPublished} from './navigation';
import {expect,test,type Page} from '@playwright/test';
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


async function launch(page:Page,lab:string){
  await openPublished(page, '/#/program/'+lab+'.python');
  await expect(page.locator('.program-code .cm-content')).toBeVisible();
  await expect(page.getByLabel('Multi-call lab',{exact:true})).toHaveValue(lab);
}

const action=(p:Page,name:string)=>p.getByRole('button',{name,exact:true});
for(const width of [320,1366]){
  test('debugging watches changes and returns to the next editable line at '+width,async({page})=>{
    test.setTimeout(55_000);
    await page.setViewportSize({width,height:width===320?640:768});
    await page.addInitScript({path:axePath});
    await page.emulateMedia({reducedMotion:'reduce'});
    await launch(page,'windows');
    const act=(name:string)=>action(page,name);
    const editor=page.getByLabel('Program editor',{exact:true});
    const lab=page.getByRole('dialog',{name:'Multi-call labs',exact:true});
    await lab.locator('summary').filter({hasText:'Worked solution'}).press('Enter');
    await act('Load solution').press('Enter');
    const before=await editor.innerText();
    await act('Debug').press('Enter');
    const dialog=page.getByRole('dialog',{name:'Simulation debugger'});
    const status=dialog.getByRole('status');
    await expect(dialog).toContainText('Simulation only');
    await expect(status).toContainText('Before line 1');
    await expect(act('Play')).toHaveCount(0);
    const watch=page.getByLabel('Watch value',{exact:true});
    const strip=dialog.locator('.dbg-strip');
    await expect(strip.locator('button')).toHaveCount(4);
    await expect(strip.locator('[data-changed=true]')).toHaveCount(2);
    await expect(dialog.locator('.dbg-code[aria-current=step]')).toContainText('SetFilePointerEx');
    if(width===320){
      await act('Calls').click();
      await expect(act('Clear breakpoints (0)')).toBeFocused();
    }
    await act('Breakpoint before line 3').press('Enter');
    await act('Breakpoint before line 2').press('Enter');
    await expect(act('Clear breakpoints (2)')).toBeVisible();
    await audit(page);
    await act('Continue').press('Enter');
    await expect(status).toContainText('Breakpoint');
    await expect(status).toContainText('Before line 2');
    await expect(status).toContainText('File offset · 9');
    await expect(dialog.locator('.dbg-outcome')).toContainText('offset 9');
    await act('Continue').press('Enter');
    await expect(status).toContainText('Before line 3');
    await expect(strip.locator('[aria-current=step]')).toContainText('12');
    await expect(act('Next change')).toHaveAttribute('aria-disabled','true');
    await watch.selectOption({label:'Bytes returned'});
    await expect(act('Next change')).toHaveAttribute('aria-disabled','false');
    await act('Next change').click();
    await expect(status).toContainText('End of program');
    await expect(dialog.locator('.dbg-outcome')).toContainText('0 of 1 bytes');
    await expect(dialog.locator('tbody [data-changed=true]')).toHaveCount(2);
    await act('Before the last change').click();
    await expect(status).toContainText('Before line 3');
    await act('Step back').click();
    await expect(status).toContainText('Before line 2');
    await act('Step').click();
    await act('Clear breakpoints (2)').click();
    await expect(status).toContainText('Paused');
    await act('Restart debugging').click();
    await expect(status).toContainText('Before line 1');
    await act('Before line 3 · ReadFile').click();
    await expect(status).toContainText('Before line 3');
    await act('Edit line 3').press('Enter');
    await expect(editor).toBeFocused();
    await expect(page.getByLabel('Selected line',{exact:true})).toHaveValue('3');
    await expect(lab.locator('.program-choice')).toContainText('0 /');
    expect(await editor.innerText()).toBe(before);
    await act('Debug').press('Enter');
    await expect(act('Clear breakpoints (0)')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(act('Debug')).toBeFocused();
    await act('Simulate program').click();
    await expect(lab.locator('.program-choice')).toContainText('1 /');
    await expect(page.locator('dialog[open]')).toHaveCount(1);
  });
}

test('debugger pauses at breakpoints and makes halted suffixes unreachable',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await launch(page,'com');
  const editor=page.getByLabel('Program editor',{exact:true});
  const act=(name:string)=>action(page,name);
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText('ignored');
  await expect(act('Debug')).toBeDisabled();
  await page.keyboard.press('Control+a');
  const lines=['','ole32.CoInitializeEx(None, 2)','','ole32.CoUninitialize()','ole32.CoUninitialize()','ole32.CoInitializeEx(None, 0)'];
  for(const [i,line] of lines.entries()){
    if(i>0)await page.keyboard.press('Enter');
    if(line)await page.keyboard.insertText(line);
  }
  await expect(editor.locator('.cm-line')).toHaveText(lines);
  await act('Debug').press('Enter');
  const dialog=page.getByRole('dialog',{name:'Simulation debugger'});
  const status=dialog.getByRole('status');
  await expect(status).toContainText('Before line 2');
  await expect(act('Breakpoint before line 6')).toBeDisabled();
  await expect(dialog.locator('.dbg-source .warning')).toContainText('One later call is unreachable');
  await act('Breakpoint before line 4').click();
  await page.getByLabel('Debugger speed').selectOption('2');
  await act('Play').click();
  await expect(act('Pause')).toBeVisible();
  await expect(status).toContainText('Breakpoint');
  await expect(status).toContainText('Before line 4');
  await expect(act('Play')).toBeVisible();
  await act('Play').click();
  await expect(status).toContainText('Stopped');
  await expect(dialog.locator('.dbg-code[aria-current=step]')).toContainText('Stopped before cleanup');
  await expect(dialog.locator('.dbg-outcome')).toContainText('Remove this line');
  await expect(act('Step')).toHaveAttribute('aria-disabled','true');
  await act('Edit line 5').click();
  await expect(editor).toBeFocused();
  await expect(page.getByLabel('Selected line',{exact:true})).toHaveValue('5');
});
