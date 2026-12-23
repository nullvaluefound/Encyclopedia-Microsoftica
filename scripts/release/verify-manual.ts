import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit,expect,type Page} from '@playwright/test';
import {catalogIdentity} from '../../src/adapters/content/windows.ts';
import {manualPage} from './manual.ts';

const {html,screens,name,portable}=await manualPage();
const file=resolve('releases',process.argv.slice(2).find(key=>!key.startsWith('--'))??name);
assert.equal(await readFile(file,'utf8')===html,true,'Manual must match current build');
const sizes=[[1680,945],[1366,768],[1200,720],[921,765],[920,765],[919,765],[768,1024],[600,840],[390,844],[320,640],[655,375]] as const;
const apps=[
  {engine:chromium,channel:undefined},{engine:firefox,channel:undefined},{engine:webkit,channel:undefined},
  ...(process.argv.includes('--installed')?[{engine:chromium,channel:'msedge'},{engine:chromium,channel:'chrome'}]:[]),
];
const url=pathToFileURL(file).href;
const shotCount=screens.length;

async function audit(page:Page){
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>n.target)]);
  });
  assert.deepEqual(issues,[]);
}
async function layout(page:Page){
  const state=await page.evaluate(()=>{
    const issues:string[]=[];
    if(document.documentElement.scrollWidth>innerWidth)issues.push('page overflow');
    const open=document.querySelector('dialog[open]');
    if(open&&open.scrollWidth>open.clientWidth+1)issues.push('dialog overflow');
    for(const control of (open??document).querySelectorAll<HTMLElement>('button,select,input,summary,nav a,.action,.chapter,.image-open')){
      if(!control.getClientRects().length)continue;
      const rect=control.getBoundingClientRect();
      if(Math.min(rect.width,rect.height)<43.9||rect.left<0||rect.right>innerWidth+1||control.scrollWidth>control.clientWidth+1){
        issues.push([control.tagName,control.id,control.className,control.textContent?.slice(0,40),rect.width,rect.height].join(' '));
      }
    }
    return {width:innerWidth,issues};
  });
  assert.deepEqual(state.issues,[],'Manual layout at '+state.width+' · '+state.issues.slice(0,4).join(', '));
}
for(const {engine,channel} of apps){
  const browser=await engine.launch(channel?{channel}:{});
  try{
    const context=await browser.newContext();
    const errors:string[]=[];
    await context.route(/^https?:/,route=>{errors.push('Unexpected network access');return route.abort();});
    await context.addInitScript(()=>{
      document.addEventListener('securitypolicyviolation',e=>document.documentElement.setAttribute('data-policy-error',e.violatedDirective));
    });
    console.log('Checking',channel??engine.name());
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(18000);
    await page.addInitScript({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')});
    await page.goto(url,{waitUntil:'domcontentloaded'});
    const cards=page.locator('article.screen');
    const gallery=page.locator('#gallery');
    const viewer=page.locator('#viewer');
    const photo=page.locator('#photo');
    const search=page.locator('#search');
    const size=page.locator('#size');
    const menu=page.locator('.controls .menu');
    const list=page.locator('#contents');
    await expect(search).toBeVisible();
    await expect(cards).toHaveCount(shotCount);
    await expect(page.locator('a.illustration')).toHaveCount(shotCount);
    const failures=await page.evaluate(async()=>{
      const pictures=[...document.querySelectorAll<HTMLImageElement>('.volume img,.screen img')];
      const bad:string[]=[];
      for(let i=0;i<pictures.length;i+=12){
        const group=pictures.slice(i,i+12);
        for(const picture of group)picture.loading='eager';
        await Promise.all(group.map(async image=>{
          try{await image.decode();}catch{bad.push('decode '+image.alt);return;}
          if(image.naturalWidth!==Number(image.getAttribute('width'))||
            image.naturalHeight!==Number(image.getAttribute('height'))||!image.alt)bad.push(image.alt);
        }));
      }
      for(const item of document.querySelectorAll<HTMLAnchorElement>('.illustration')){
        const match=document.getElementById('screen-'+item.dataset.image)?.querySelector('img');
        if(!match||match.src!==item.href)bad.push('missing gallery item '+item.dataset.image);
      }
      for(const item of document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')){
        if(!document.getElementById(item.hash.slice(1)))bad.push('missing section '+item.hash);
      }
      return bad;
    });
    assert.deepEqual(failures,[]);
    await audit(page);
    const activities=await page.locator('.launch a').evaluateAll(list=>[...new Set(list.map(a=>a.getAttribute('href')))]);
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      await page.waitForFunction(w=>innerWidth===w,width);
      await layout(page);
      if(width<=920){
        await expect(menu).toBeVisible();
        await menu.press('Enter');
        await expect(list).toBeVisible();
        await expect(list.locator('button')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(list).toBeHidden();
        await expect(menu).toBeFocused();
        await menu.click();
      }
      if(width>920)await expect(menu).toBeHidden();
      const link=list.locator('a[href="#2-predict-a-short-read"]');
      await expect(link.locator('span')).toHaveText('02');
      await link.press('Enter');
      await expect(page.locator('[id="2-predict-a-short-read"] > h2')).toBeFocused();
      if(width<=920)await expect(list).toBeHidden();
      await page.keyboard.press('Control+k');
      await expect(search).toBeFocused();
      await search.fill('very-unlikely-no-match');
      await expect(page.locator('#search-result')).toContainText('No matches');
      await search.fill('socket queue');
      await expect(page.locator('#hits a').first()).toHaveAttribute('href','#screen-Peek');
      await layout(page);
      await search.press('Enter');
      await expect(page.locator('#screen-Peek a.image-open')).toBeFocused();
      await expect(search).toHaveValue('');
      await size.selectOption('Phone');
      await expect(page.locator('.screen:not([data-size=Phone]):visible')).toHaveCount(0);
      const phone=page.locator('.screen[data-size=Phone]').first().locator('.image-open');
      await phone.press('Enter');
      await expect(viewer).toBeVisible();
      await expect(page.locator('#position')).toContainText('Phone');
      await layout(page);
      await page.locator('#zoom').press('Enter');
      await expect(page.locator('#stage')).toBeFocused();
      // An enlarged portrait can fit across a desktop, but still needs vertical panning.
      await expect.poll(()=>page.locator('#stage').evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
      await page.keyboard.press('ArrowDown');
      await expect.poll(()=>page.locator('#stage').evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
      if(width<=600){
        await page.keyboard.press('ArrowRight');
        await expect.poll(()=>page.locator('#stage').evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
      }
      await page.locator('#zoom').press('Enter');
      await page.keyboard.press('ArrowRight');
      await expect(page.locator('#position')).toContainText('2 /');
      await page.keyboard.press('Escape');
      await expect(phone).toBeFocused();
      await size.selectOption('');
      await layout(page);
    }
    await page.setViewportSize({width:1366,height:768});
    await search.fill('windows');
    await page.locator('#more').click();
    await expect(page.locator('#hits a').nth(12)).toBeFocused();
    await audit(page);
    await page.keyboard.press('Escape');
    await expect(gallery).toBeVisible();
    const first=page.locator('a.illustration').first();
    await first.press('Enter');
    await expect(viewer).toBeVisible();
    await audit(page);
    await page.locator('#zoom').click();
    await page.keyboard.press('ArrowRight');
    await expect.poll(()=>page.locator('#stage').evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
    await page.locator('#zoom').click();
    const rows=await cards.locator('img').evaluateAll(images=>images.map(i=>[i.getAttribute('src')??'',(i as HTMLImageElement).alt]));
    for(const [index,[path,alt]] of rows.entries()){
      assert(path&&alt);
      await expect(photo).toHaveAttribute('alt',alt);
      assert.equal(await photo.evaluate(el=>(el as HTMLImageElement).src),new URL(path,url).href);
      await expect(page.locator('#position')).toContainText((index+1)+' / '+rows.length);
      await photo.evaluate(img=>(img as HTMLImageElement).decode());
      await page.keyboard.press('ArrowRight');
    }
    await expect(photo).toHaveAttribute('alt',rows[0][1]);
    await page.locator('#exit').click();
    await expect(first).toBeFocused();
    // Clipboard access is stubbed. Never overwrite the operator's own clipboard.
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied');}}});
    });
    const copy=page.locator('.launch .address').first();
    await copy.press('Enter');
    await expect(page.locator('#fragment')).toHaveValue('#/timeline/windows.ntdll.handoff');
    await page.locator('#copy-fragment').click();
    await expect(page.locator('#copied')).toContainText('Ctrl+C');
    await expect(page.locator('#fragment')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(copy).toBeFocused();
    for(const href of activities){
      assert(href);
      assert(href.startsWith(portable+'#/'));
      const launch=page.locator('.launch a[href="'+href+'"]').first();
      const [opened]=await Promise.all([context.waitForEvent('page'),launch.press('Enter')]);
      try{
        await expect(opened.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalogIdentity.digest,{timeout:16000});
        await opened.getByRole('button',{name:'Local activity link'}).click();
        await expect(opened.getByRole('textbox',{name:'Activity fragment'})).toHaveValue(href.slice(portable.length));
        await expect(opened.locator('[data-policy-error]')).toHaveCount(0);
      }finally{await opened.close();}
    }
    await expect(page.locator('[data-policy-error]')).toHaveCount(0);
    assert.deepEqual(errors,[]);
    console.log(channel??engine.name(),browser.version(),JSON.stringify({widths:sizes.length,screens:rows.length,activities:activities.length,issues:errors.length}));
  }finally{await browser.close();}
}
