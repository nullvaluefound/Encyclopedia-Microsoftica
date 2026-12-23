import { expect, test, type Page } from '@playwright/test';
import {startAtlas} from './navigation';

// A browser can include a dynamic import in its load event. We deliberately
// pause this import, so wait for DOMContentLoaded and the interactive map.
async function holdIndex(page:Page){
  let release=()=>{};
  const pending=new Promise<void>(done=>{release=done;});
  await page.route('**/assets/atlas-content-*.js',async route=>{
    await pending;
    await route.continue();
  });
  await page.addInitScript(()=>{
    const open=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(this:IDBFactory,...args:Parameters<IDBFactory['open']>){
      document.documentElement.dataset.touched='true';
      return open.apply(this,args);
    };
  });
  return release;
}

test('opening map works while the catalog loads and preserves a saved profile',async({context,page})=>{
  const prior=await context.newPage();
  await startAtlas(prior,'file-open');
  await prior.locator('#top .dossier .bookmark').click();
  await expect(prior.locator('.artifact').first()).toContainText('Saved locally');
  await prior.close();
  const release=await holdIndex(page);
  try{
    const entry=await page.goto('/',{waitUntil:'domcontentloaded'});
    const opening=page.locator('.opening');
    await expect(opening.locator('.diagram-node')).toHaveCount(27);
    // Lesson visuals share domain functions with the content verifier. That
    // must not make the interactive figure library a dependency of first paint.
    expect(entry?.ok()).toBe(true);
    expect(await entry?.text()).not.toContain('lesson-figures-');
    await opening.getByRole('navigation').getByRole('button').nth(3).click();
    await expect(opening.locator('.opening-step')).toContainText('Step 4');
    const node=opening.locator('[data-node-id="component.memory-manager"]');
    await node.press('Enter');
    await expect(node).toHaveAttribute('aria-pressed','true');
    expect(await page.locator('html').getAttribute('data-touched')).toBeNull();
  }finally{release();}
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows');
  await expect(page.locator('#top [data-node-id="component.memory-manager"]')).toBeFocused();
  await expect(page.locator('.context-strip .meta')).toContainText('Trace 4/');
  await expect(page).toHaveURL(/component\.memory-manager.*step=4/);
  await page.getByRole('button',{name:'Bookmarks',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('CreateFileW');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.locator('#top [data-node-id="component.memory-manager"]')).toHaveAttribute('aria-pressed','true');
});

test('Back and Forward span the opening file map, including clicks before the index arrives',async({page})=>{
  const release=await holdIndex(page);
  try{
    await page.goto('/#/file-open',{waitUntil:'domcontentloaded'});
    const opening=page.locator('.opening');
    const first=opening.locator('[data-node-id="component.ntdll"]');
    await first.click();
    await expect(page).toHaveURL(/component\.ntdll/);
    await opening.locator('[data-node-id="component.io-manager"]').click();
    await page.goBack({waitUntil:'domcontentloaded'});
    await expect(opening.locator('h2')).toHaveText('Ntdll');
    expect(await page.locator('html').getAttribute('data-touched')).toBeNull();
  }finally{release();}
  const heading=page.locator('#top #dossier-title');
  await expect(heading).toHaveText('Ntdll');
  await page.goBack();
  await expect(heading).toHaveText('CreateFileW');
  await page.goForward();
  await expect(heading).toHaveText('Ntdll');
  await page.goForward();
  await expect(heading).toHaveText('I/O Manager');
  expect(await page.evaluate(()=>Object.keys(history.state))).toEqual(['atlasEntry']);
});

test('opening the file map on a phone retains the user’s selected reading',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const release=await holdIndex(page);
  try{
    await page.goto('/#/file-open',{waitUntil:'domcontentloaded'});
    await page.locator('.opening [data-node-id="component.ntdll"]').click();
    await expect(page.locator('.opening-detail h2')).toBeInViewport();
    await expect(page.locator('.opening-detail h2')).toHaveText('Ntdll');
    expect(await page.locator('html').getAttribute('data-touched')).toBeNull();
  }finally{release();}
  await expect(page.locator('#top')).toHaveAttribute('data-pane','context');
  await expect(page.locator('#top #dossier-title')).toBeInViewport();
  await expect(page.locator('#top #dossier-title')).toBeFocused();
  await expect(page.locator('#top #dossier-title')).toHaveText('Ntdll');
});

test('a later navigation replaces an opening selection before the complete catalog loads',async({page})=>{
  const release=await holdIndex(page);
  try{
    await page.goto('/',{waitUntil:'domcontentloaded'});
    await page.locator('.opening [data-node-id="component.gpu"]').click();
    await page.evaluate(()=>{location.hash='#/article/workflow.virtualization';});
  }finally{release();}
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.virtualization');
  await expect(page.locator('.reading')).toBeVisible();
});

test('index download failure leaves storage untouched and shows recovery instructions',async({page})=>{
  await page.route('**/assets/atlas-content-*.js',route=>route.abort('failed'));
  await page.addInitScript(()=>{
    const open=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(this:IDBFactory,...args:Parameters<IDBFactory['open']>){
      document.documentElement.dataset.touched='true';
      return open.apply(this,args);
    };
  });
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Atlas unavailable'})).toBeVisible();
  await expect(page.locator('.shell')).toHaveCount(0);
  expect(await page.locator('html').getAttribute('data-touched')).toBeNull();
});

for(const where of ['home','file-open','program']){
  test('typing while the editor downloads preserves focus, selection and text in '+where,async({page})=>{
    await page.setViewportSize({width:1440,height:900});
    let release=()=>{};
    const paused=new Promise<void>(done=>{release=done;});
    const path=/\/assets\/Editor-.*\.js$/;
    const response=page.waitForResponse(path);
    await page.route(path,async route=>{
      await paused;
      await route.continue();
    });
    await page.goto(where==='file-open'?'/#/file-open':'/',{waitUntil:'domcontentloaded'});
    const program=where==='program';
    const input=page.locator(program?'dialog .program-code textarea':'#workpad textarea.plain-editor');
    const button=(name:string)=>page.getByRole('button',{name,exact:true});
    let draft='';
    const replacement=where==='home'?'97':program?'read':'report.txt';
    const original=where==='home'?'32':program?'ReadFile':'notes.txt';
    let start=0;
    try{
      if(where==='file-open')await page.locator('[data-action=simulation]').click();
      if(program)await page.locator('#workpad .program-open').click();
      await expect(input).toBeVisible();
      const sample=await input.inputValue();
      start=sample.indexOf(original);
      expect(start).toBeGreaterThanOrEqual(0);
      draft=sample.replace(original,replacement);
      await input.focus();
      await input.evaluate((el,range)=>{
        (el as HTMLTextAreaElement).setSelectionRange(range.start,range.end);
      },{start,end:start+original.length});
      await page.keyboard.insertText(replacement);
      await expect(input).toHaveValue(draft);
      await input.press('Shift+ArrowLeft');
    }finally{release();}
    await (await response).finished();
    // Wait for the upgrade outside the active field as proof of module delivery.
    if(program)await expect(page.locator('#workpad .cm-content')).toBeAttached();
    else await expect(button('Enhanced editor')).toBeVisible();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(draft);
    expect(await input.evaluate(el=>{
      const field=el as HTMLTextAreaElement;
      return [field.selectionStart,field.selectionEnd];
    })).toEqual([start+replacement.length-1,start+replacement.length]);
    if(program){
      await input.press('Control+z');
      await expect(input).toHaveValue(/ReadFile/);
      await page.keyboard.press('Escape');
    }else{
      await input.press('Control+Enter');
      await expect(page.locator('#workpad .result')).toContainText(where==='home'?'96 of 97':'allowed by sharing');
      await button('Enhanced editor').click();
      await expect(page.locator('.cm-content')).toContainText(replacement);
    }
  });
}

test('deep links show verification in progress and ignore unverified content until handoff',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:320,height:568});
  const release=await holdIndex(page);
  try{
    await page.goto('/#/explore/workflow.thread-owner',{waitUntil:'domcontentloaded'});
    const loading=page.locator('.atlas-load');
    await expect(loading.getByRole('heading')).toHaveText('Opening the Windows atlas');
    await expect(loading.getByRole('status')).toHaveText('Loading the topic index…');
    expect(await loading.evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0);
    expect(await loading.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    await expect(page.locator('#top, .opening, .dossier, .simulator')).toHaveCount(0);
    expect(await page.locator('html').getAttribute('data-touched')).toBeNull();
    await page.evaluate(()=>{location.hash='#/explore/workflow.binary-type';});
  }finally{release();}
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.binary-type');
  await expect(page.locator('.atlas-load')).toHaveCount(0);
});

test('retry keeps the deep link and recovers after the interrupted transfer',async({page})=>{
  const refreshed:string[]=[];
  page.on('request',req=>{
    if(req.resourceType()==='fetch')refreshed.push(req.url());
  });
  await page.route('**/assets/atlas-content-*.js',route=>route.fulfill({status:503,headers:{'cache-control':'no-store'},body:'Unavailable'}),{times:1});
  await page.goto('/#/explore/workflow.unicode');
  await expect(page.getByRole('heading',{name:'Atlas unavailable'})).toBeVisible();
  await page.getByRole('button',{name:'Try again'}).press('Enter');
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.unicode');
  const origin=new URL(page.url()).origin;
  for(const request of refreshed){
    expect(new URL(request).origin).toBe(origin);
    expect(request.slice(origin.length)).toMatch(/^\/assets\/atlas-content-[\w-]+\.js$/);
  }
  expect(refreshed.length).toBeLessThanOrEqual(1);
  await expect(page).toHaveURL(/#\/explore\/workflow\.unicode/);
  await expect(page.locator('.atlas-load')).toHaveCount(0);
});
