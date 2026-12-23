import {openPublished,startAtlas} from './navigation';
import {expect, test, type Locator, type Page} from '@playwright/test';

// CSS viewport equivalents for a 1366 × 768 window. Keep the manual
// browser-zoom and screen-reader passes separate from these reflow checks.
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const enter=(target:Locator)=>target.press('Enter');

async function visible(target:Locator){
  await expect(target).toBeInViewport();
  await expect.poll(()=>target.evaluate(node=>{
    const r=node.getBoundingClientRect();
    const x=r.left+Math.min(12,r.width/2);
    const y=r.top+Math.min(13,r.height/2);
    return r.left>=0&&r.right<=innerWidth+1&&r.top>=-1&&node.contains(document.elementFromPoint(x,y));
  })).toBe(true);
}

for(const zoom of [100,200,400]){
  test('fresh atlas, search, story decision and editor at '+zoom+'% reflow',async({page})=>{
    const width=Math.floor(1366*100/zoom);
    const height=Math.floor(768*100/zoom);
    await page.setViewportSize({width,height});
    await page.emulateMedia({reducedMotion:'reduce'});
    await startAtlas(page);
    const input=page.locator('#global-search');
    await expect(input).toBeVisible();
    expect(await page.evaluate(()=>window.scrollY)).toBe(0);
    await visible(input);
    await page.keyboard.press('Control+k');
    await input.fill('ntdll');
    for(let i=0;i<4;i++){
      if(i)await page.keyboard.press('ArrowDown');
      await expect(input).toHaveAttribute('aria-activedescendant','match-'+i);
      const option=page.locator('#match-'+i);
      await expect(option).toBeInViewport({ratio:0.98});
      await visible(input);
    }
    await input.press('Escape');
    const launcher=button(page,'Windows stories');
    await enter(launcher);
    await enter(page.locator('[data-story="open"]'));
    await page.keyboard.press('ArrowRight');
    const controls=page.locator('.story-controls');
    await expect(controls).toBeFocused();
    await visible(controls);
    await enter(page.locator('.story-stop').last());
    await page.keyboard.press('ArrowRight');
    const pick=page.locator('.story-options button').first();
    await expect(pick).toBeFocused();
    await visible(pick);
    await page.keyboard.press('Enter');
    await enter(page.locator('.story-stop').last());
    await enter(button(page,'Try the question'));
    const choice=page.getByRole('dialog').getByRole('radio').first();
    await expect(choice).toBeFocused();
    await expect(choice).toBeInViewport();
    expect(await page.locator('dialog[open]').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
    await expect(launcher).toBeFocused();
    if(width<1200)await enter(page.locator('.pane-switcher').getByRole('button',{name:'Simulator'}));
    await enter(page.locator('.options button').last());
    await enter(page.locator('.lab-actions .primary'));
    const result=page.locator('.lab-output');
    await expect(result).toContainText('96 of 256 bytes read');
    if(width<=720){
      await expect(result).toBeFocused();
      await visible(result);
      await expect(result.locator('.call-outcome')).toBeInViewport();
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBe(0);
  });
}

test('a compact shared entry lands at its heading and Map restores the selected component',async({page})=>{
  await page.setViewportSize({width:341,height:192});
  await openPublished(page, '/#/explore/component.ntdll?workflow=workflow.windows&view=layer.overview');
  const title=page.locator('#dossier-title');
  await expect(title).toHaveText('NTDLL.DLL');
  await expect(title).toBeFocused();
  await visible(title);
  await enter(button(page,'Map'));
  const selection=page.locator('.compact-layers [data-node-id="component.ntdll"]');
  await expect(selection).toHaveAttribute('aria-pressed','true');
  await expect(selection).toBeFocused();
  await visible(selection);
  await enter(selection);
  await expect(title).toBeFocused();
  await visible(title);
});

test('file-open output, diagnostic and correction keep keyboard focus visible in a stacked editor',async({page})=>{
  await page.setViewportSize({width:341,height:192});
  await startAtlas(page,'file-open');
  await enter(page.locator('.pane-switcher').getByRole('button',{name:'Simulator'}));
  await enter(button(page,'Simulate file open'));
  const output=page.locator('.simulator .result');
  await expect(output).toBeFocused();
  await visible(output);
  await expect(output.locator('.sim-status')).toBeInViewport();
  await enter(button(page,'Plain editor'));
  const editor=page.locator('textarea.plain-editor');
  await editor.fill('outside the teaching grammar');
  await editor.press('Control+Enter');
  await expect(output).toBeFocused();
  await expect(output.locator('[role=alert]')).toBeInViewport();
  await enter(output.getByRole('button',{name:/Focus issue/}));
  await expect(editor).toBeFocused();
  await expect(editor).toBeInViewport();
});

test('expanded traces keep the full argument, call, handoff and current stage together',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await startAtlas(page);
  await enter(page.locator('[data-action=trace]'));
  const preview=page.locator('.code-preview');
  await expect(preview.locator('[data-mapping=argument]')).toContainText('requested = 32');
  await enter(button(page,'Expand workbench'));
  const timeline=page.locator('.timeline');
  await enter(timeline.locator('button').nth(2));
  await expect(preview.locator('.code-line')).toHaveCount(6);
  await expect(page.locator('.trace-detail .handoff')).toContainText('NTDLL');
  await expect(timeline.locator('[aria-current] .trace-name')).toHaveText('NTDLL');
  await enter(page.locator('.trace-detail .transfer'));
  await expect(page.locator('#dossier-title')).toContainText('Enter a system service');
  await enter(timeline.locator('button').last());
  await expect(timeline.locator('[aria-current] .trace-name')).toBeInViewport();
  await expect(page.locator('.trace-detail .handoff')).toContainText('Complete');
  await enter(button(page,'Restore workbench'));
  await expect(page.locator('.trace-detail')).toHaveCount(0);
  await expect(preview.locator('.code-line')).toHaveCount(5);
});

test('Long lines leave the mapped token visible on resize',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await startAtlas(page,'file-open');
  await enter(page.locator('[data-action=simulation]'));
  await enter(button(page,'Plain editor'));
  const editor=page.locator('.plain-editor');
  const sample=await editor.inputValue();
  await editor.fill(sample.replace('GENERIC_READ',' '.repeat(180)+'GENERIC_READ'));
  await enter(page.locator('[data-action=trace]'));
  await enter(page.locator('.timeline button').nth(8));
  const token=page.locator('.code-preview [data-mapping] mark');
  await expect(token).toHaveText('GENERIC_READ');
  for(const width of [1440,1200,1920]){
    await page.setViewportSize({width,height:840});
    await expect.poll(()=>token.evaluate(node=>{
      const {left,right}=node.getBoundingClientRect();
      const area=node.parentElement?.getBoundingClientRect();
      if(!area)return false;
      return left>=area.left-1&&right<=area.right+1;
    })).toBe(true);
  }
  await enter(page.locator('.code-preview'));
  await expect(editor).toBeFocused();
  await expect.poll(()=>editor.evaluate(el=>{
    const field=el as HTMLTextAreaElement;
    return field.value.slice(field.selectionStart,field.selectionEnd);
  })).toBe('GENERIC_READ');
});

test('Preview fix removes extra padding, keeps a typed value and requires explicit acceptance',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await startAtlas(page);
  await enter(page.locator('.pane-switcher').getByRole('button',{name:'Simulator'}));
  await enter(button(page,'Plain editor'));
  const editor=page.locator('.plain-editor');
  const sample=await editor.inputValue();
  const draft=sample.replace('requested = 32','requested =  97  ');
  await editor.fill(draft);
  await editor.press('Control+Enter');
  const notice=page.locator('#diagnostic');
  await expect(notice).toContainText('Extra spacing');
  const preview=button(page,'Preview fix');
  await enter(preview);
  await expect(page.locator('.input-notice')).toContainText('extra spaces or tabs');
  await expect(page.locator('.edit-preview mark')).toHaveText(['97','97']);
  await page.keyboard.press('Escape');
  await expect(preview).toBeFocused();
  await expect(editor).toHaveValue(draft);
  await enter(preview);
  await enter(button(page,'Apply and simulate'));
  await expect(editor).toHaveValue(sample.replace('requested = 32','requested = 97'));
  await expect(page.locator('.lab-result')).toContainText('96 of 97');
  await editor.fill(draft+'extra()');
  await editor.press('Control+Enter');
  await expect(notice).toBeVisible();
  await expect(preview).toHaveCount(0);
  await expect(page.locator('.lab-result')).toHaveCount(0);
});

for(const file of [true,false]){
  test('expanded and compact handoffs survive desktop to phone changes for '+(file?'file open':'the atlas'),async({page})=>{
    await page.setViewportSize({width:1440,height:900});
    await openPublished(page, file?'/#/file-open':'/');
    await enter(page.locator('[data-action=trace]'));
    const row=page.locator('.handoff');
    const link=row.locator('.transfer');
    const active=page.locator('.timeline button[aria-current]');
    const title=file?'CreateFileW':'Win32 API';
    for(const expanded of [true,false]){
      await enter(button(page,expanded?'Expand workbench':'Restore workbench'));
      if(expanded)await expect(link).toBeVisible();
      await page.setViewportSize({width:390,height:844});
      await enter(page.locator('.pane-switcher').getByRole('button',{name:'Trace',exact:true}));
      await expect(row).toHaveCount(1);
      await expect(row).toBeVisible();
      await expect(row).toContainText(title);
      await expect(active).toHaveAttribute('aria-label',/^1 ·/);
      await enter(link);
      await expect(page.locator('#dossier-title')).toBeVisible();
      await enter(page.locator('.pane-switcher').getByRole('button',{name:'Trace',exact:true}));
      await page.setViewportSize({width:1440,height:900});
      await expect(page.locator('.code-preview')).toBeVisible();
    }
  });
}

for(const width of [320,390]){
  test('multi-call output stays in view while the editor follows playback at '+width,async({page})=>{
    await page.setViewportSize({width,height:width===320?640:844});
    await startAtlas(page);
    await page.locator('.pane-switcher').getByRole('button',{name:'Simulator'}).click();
    await page.locator('#workpad .program-open').click();
    const editor=page.locator('.program-code .cm-content');
    await expect(editor).toBeVisible();
    const result=page.getByRole('region',{name:'Program output'});
    const read=page.locator('.program-feedback code');
    const back=button(page,'Back to editor');
    await button(page,'Simulate program').click();
    await expect(read).toContainText('3 of 6 bytes');
    await expect(result).toBeFocused();
    await visible(back);
    await visible(read);
    await button(page,'Previous call').click();
    await visible(back);
    await visible(read);
    await button(page,'Next call').click();
    await visible(read);
    await back.click();
    await expect(page.getByLabel('Program language')).toBeFocused();
    await visible(button(page,'Simulate program'));
    await editor.press('Control+Home');
    for(let i=0;i<9;i++)await page.keyboard.press('Enter');
    await editor.press('Control+Enter');
    await expect(result).toBeFocused();
    await expect(read).toContainText('3 of 6 bytes');
    await expect.poll(()=>page.locator('.program-code .cm-scroller').evaluate(node=>node.scrollTop)).toBeGreaterThan(0);
    await visible(read);
    await back.click();
    await editor.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('invalid');
    await editor.press('Control+Enter');
    await visible(button(page,'Focus issue'));
    await button(page,'Focus issue').click();
    await expect(editor).toBeFocused();
    await expect(page.locator('.cm-issue').first()).toBeInViewport();
  });
}

test('shortcut rows fit in full on laptops and paging keeps the same selection',async({page})=>{
  await startAtlas(page);
  const rail=page.locator('.rail-topics');
  const first=rail.getByRole('link',{name:'Explore',exact:true});
  const last=rail.locator('[data-topic="workflow.file-open"]');
  const rows=async()=>expect.poll(()=>rail.evaluate(container=>{
    const box=container.getBoundingClientRect();
    return [...container.children].filter(item=>{
      const rect=item.getBoundingClientRect();
      if(rect.height<43.99)return true;
      return rect.bottom>box.top+3&&rect.top<box.bottom-3&&(rect.top<box.top-0.4||rect.bottom>box.bottom+0.4);
    }).map(item=>item.textContent);
  })).toEqual([]);
  for(const [width,height] of [[1200,680],[1200,800],[1440,900],[1680,945],[1920,1080]] as const){
    await page.setViewportSize({width,height});
    await expect(first).toBeInViewport({ratio:0.99});
    await rows();
    if(width<1920){
      await button(page,'More topic shortcuts').click();
      await expect(last).toBeInViewport({ratio:0.99});
      await rows();
      await button(page,'Earlier topic shortcuts').click();
      await expect(first).toBeInViewport({ratio:0.99});
      await rows();
    }
    await expect(first).toHaveAttribute('aria-current','page');
  }
});
