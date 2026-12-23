import {expect,test,type Page} from '@playwright/test';
import {startAtlas} from './navigation';
import {createRequire} from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function audit(page:Page) {
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]);
  });
  expect(issues).toEqual([]);
}


test.describe('Local question lookup',()=>{
  test.use({hasTouch:true});
  for(const [width,height] of [[1366,768],[390,844],[320,240]] as const){
    test('connects exact workbench labels, section names and code previews at '+width,async({page})=>{
      test.setTimeout(90000);
      await page.setViewportSize({width,height});
      await page.addInitScript({path:axePath});
      await startAtlas(page);
      const ask=page.getByRole('combobox',{name:'Search the atlas'});
      const first=page.locator('#search-results [role=option]').first();
      const title=first.locator('.lookup-title');
      const top=page.locator('#top');
      await expect(top).toHaveAttribute('data-topic-id','workflow.windows',{timeout:15000});
      for(const label of ['Interactive diagrams','Animation timeline','Guided labs','Saved notes','Bookmarks','Learning progress']){
        await page.keyboard.press('Control+k');
        await expect(ask).toBeFocused();
        await ask.fill('Open '+label);
        await expect(title).toHaveText(label);
        if(label==='Interactive diagrams'){
          await audit(page);
          const intent=page.locator('.lookup-intent');
          await intent.click();
          await expect(page.locator('#search-results [role=option]').filter({hasText:'Workbench'})).toHaveCount(0);
          await intent.click();
          await expect(title).toHaveText(label);
        }
        await ask.press('Enter');
        await expect(page.getByRole('dialog',{name:label==='Interactive diagrams'?'Encyclopedia index':label,exact:true})).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('dialog[open]')).toHaveCount(0);
        await expect(ask).toBeFocused();
      }
      await ask.fill('Topics in Thread scheduling and accounting');
      await expect(page.locator('.lookup-intent')).toContainText('Section · Thread scheduling and accounting');
      await expect(title).toContainText('Find the process that owns a thread');
      await ask.fill('Explain IIS bindings');
      await ask.press('Enter');
      await expect(top).toHaveAttribute('data-topic-id','workflow.iis-bindings');
      await ask.fill('How do I interact with the Windows Registry in Python?');
      await expect(first).toContainText('Code preview · Python');
      await ask.press('Enter');
      await expect(top).toHaveAttribute('data-topic-id','workflow.registry');
      await expect(page.locator('.dossier')).toContainText('Python · RegGetValueW');
      expect(page.url()).not.toMatch(/Open|Explain|Python|interact/);
    });
  }
  for(const [width,height] of [[1366,768],[390,844],[320,240]] as const){
    test('offers a local comparison, keeps exact words, filters by type and accepts a correction at '+width,async({page})=>{
      test.setTimeout(70000);
      await page.setViewportSize({width,height});
      await page.addInitScript({path:axePath});
      await startAtlas(page);
      const top=page.locator('#top');
      await expect(top).toHaveAttribute('data-topic-id','workflow.windows',{timeout:15000});
      const ask=page.getByRole('combobox',{name:'Search the atlas'});
      const items=page.locator('#search-results [role=option]');
      const popup=page.locator('.search-pop');
      const intent=popup.locator('.lookup-intent');
      await ask.press('Control+k');
      const phrase=button(page,'User mode vs kernel mode');
      if(width===390)await phrase.tap();
      else await phrase.press('Enter');
      await expect(ask).toHaveValue('User mode vs kernel mode');
      await expect(ask).toBeFocused();
      await expect(intent).toContainText('Compare');
      await expect(items).toHaveCount(2);
      await expect(items.first().locator('.lookup-title')).toHaveText('User mode');
      await expect(items.last().locator('.lookup-title')).toHaveText('Kernel mode');
      await expect(items.first()).toContainText('processor mode');
      await expect(items.last()).toContainText('protected resources');
      if(width===390)await audit(page);
      await ask.press('ArrowDown');
      await expect(items.last()).toHaveAttribute('aria-selected','true');
      await expect(items.last()).toBeInViewport();
      await ask.press('ArrowUp');
      await expect(items.first()).toBeInViewport();
      await ask.fill('What is Active Directory?');
      await expect(items.first()).toContainText('Active Directory Domain Services');
      await expect(items.first()).toContainText('network objects');
      await expect(items.last()).toContainText('directory hierarchy');
      await ask.press('Alt+ArrowDown');
      await popup.getByRole('button',{name:/^Maps · /}).click();
      await expect(items).toHaveCount(1);
      await expect(items.first()).toContainText('directory hierarchy');
      await ask.fill('What is ntdll.dll?');
      await expect(popup.locator('.lookup-head')).toContainText('No matches in this filter');
      await button(page,'Clear search filters').press('Enter');
      await expect(items.first()).toContainText('NTDLL.DLL');
      await intent.press('Enter');
      await expect(ask).toHaveValue('What is ntdll.dll?');
      await expect(popup.locator('.lookup-head')).toContainText('No matches in the Windows atlas');
      await expect(items).toHaveCount(0);
      await expect(intent).toContainText('Use question');
      await intent.press('Enter');
      await expect(items.first()).toContainText('Windows services');
      await ask.fill('Which header declares ReadFile?');
      await expect(items).toHaveCount(2);
      await expect(items.first()).toContainText('fileapi.h');
      await expect(items.last()).toContainText('windows.h');
      await ask.press('Enter');
      const file=page.locator('.module-detail');
      await expect(file.locator('h3')).toHaveText('fileapi.h');
      await expect(file.locator('.module-call').first()).toHaveAttribute('data-call','ReadFile');
      await page.keyboard.press('Escape');
      await expect(ask).toBeFocused();
      await ask.fill('CretaeFileW');
      await expect(ask).toHaveValue('CretaeFileW');
      await expect(items).toHaveCount(0);
      const correction=popup.locator('.lookup-suggestions').getByRole('button',{name:'CreateFileW'});
      await expect(correction).toBeVisible();
      if(width===390)await audit(page);
      if(width===390)await correction.tap();
      else await correction.press('Enter');
      await expect(ask).toBeFocused();
      await expect(ask).toHaveValue('CreateFileW');
      await expect(items.first()).toContainText('Open API lab');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
      await ask.press('Enter');
      await expect(top).toHaveAttribute('data-topic-id','workflow.file-open');
      expect(page.url()).not.toContain('Cretae');
    });
  }

  for(const plain of [true,false]){
    test('a new search after opening the '+(plain?'plain':'enhanced')+' editor owns the next input',async({page})=>{
      await page.setViewportSize({width:1440,height:900});
      await startAtlas(page,'file-open');
      await page.locator('[data-action=simulation]').click();
      await expect(page.locator('.cm-content')).toBeVisible();
      if(plain)await button(page,'Plain editor').click();
      const search=page.locator('#global-search');
      const editor=page.locator(plain?'.plain-editor':'.cm-content');
      await search.fill('How does Windows read a file?');
      await expect(page.locator('#search-results [role=option]').first()).toContainText('Open API lab');
      // Re-enter search as soon as the route is visible, before the next
      // paint. A delayed editor focus would type this query into the draft.
      await page.evaluate(()=>{
        const top=document.getElementById('top');
        const input=document.querySelector<HTMLInputElement>('#global-search');
        if(!top||!input)throw new Error('Missing workspace');
        const watch=new MutationObserver(()=>{
          if(top.dataset.topicId!=='workflow.windows')return;
          watch.disconnect();
          queueMicrotask(()=>{input.focus();input.select();});
        });
        watch.observe(top,{attributeFilter:['data-topic-id']});
      });
      await search.press('Enter');
      await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows');
      await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      await expect(search).toBeFocused();
      const documentText=()=>editor.evaluate(element=>element instanceof HTMLTextAreaElement?element.value:element.textContent);
      const original=await documentText();
      await page.keyboard.insertText('Why did I get ERROR_MORE_DATA?');
      await expect(page.locator('#search-results [role=option]').first()).toContainText('Lab results');
      expect(await documentText()).toEqual(original);
      await search.fill('How does Windows read a file?');
      await search.press('Enter');
      await expect(editor).toBeFocused();
      expect(await documentText()).toEqual(original);
    });
  }

  test('language questions land in code previews without changing the live draft',async({page})=>{
    await page.setViewportSize({width:1440,height:900});
    await startAtlas(page);
    await button(page,'Plain editor').click();
    const editor=page.locator('.plain-editor');
    const before=(await editor.inputValue()).replace('32\n','317\n');
    expect(before).toContain('317');
    await editor.fill(before);
    const ask=page.locator('#global-search');
    await ask.fill('How do I read a file in Rust?');
    await expect(page.locator('.lookup-intent')).toContainText('ReadFile · Rust');
    const first=page.locator('#search-results [role=option]').first();
    await expect(first).toContainText('Code preview · Rust');
    await ask.press('Enter');
    await expect(page.locator('.dossier')).toContainText('Rust · ReadFile');
    await expect(editor).toHaveValue(before);
    await ask.fill('How do I open a file in C++?');
    await expect(first).toContainText('Code preview · C/C++');
    await expect(first).toContainText('File open');
    await ask.press('Enter');
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.file-open');
    await expect(page.locator('.dossier')).toContainText('C/C++');
    await ask.fill('How does Windows read a file?');
    await ask.press('Enter');
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows');
    await expect(editor).toHaveValue(before);
    await ask.fill('Why did I get ERROR_MORE_DATA?');
    await expect(first).toContainText('Lab results');
    await ask.press('Enter');
    await expect(page.locator('dialog[open]')).toContainText('ERROR_MORE_DATA');
    await page.keyboard.press('Escape');
    await expect(editor).toHaveValue(before);
    expect(page.url()).not.toMatch(/How|Why|317|ERROR_MORE_DATA/);
  });
});
