import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium, expect, type Locator, type Page } from '@playwright/test';
import { preview } from 'vite';
import catalog from '../../src/generated/windows/catalog.json' with {type:'json'};

// Run in a disposable Playwright browser only. The temporary extension has no
// permissions or content scripts. It sets and reads actual zoom on its own tab.
// See https://playwright.dev/docs/chrome-extensions and
// https://developer.chrome.com/docs/extensions/reference/api/tabs#method-setZoom
const root=resolve(import.meta.dirname,'../..');
const packaged=process.argv.includes('--local');
const base=join(root,'.tmp',packaged?'review-local':'review-preview');
const origin=packaged?'http://127.0.0.1:4173/':'http://127.0.0.1:4297/';
await mkdir(base,{recursive:true});
const extension=await mkdtemp(join(base,'tab-zoom-'));
await writeFile(join(extension,'manifest.json'),JSON.stringify({
  manifest_version:3,name:'Microsoftica tab zoom check',version:'1.0',background:{service_worker:'zoom.js'},
}));
await writeFile(join(extension,'zoom.js'),'chrome.runtime.onInstalled.addListener(()=>{});');

type BrowserTabs={
  query(opts:{active:true;currentWindow:true}):Promise<{id:number}[]>;
  setZoom(tab:number,scale:number):Promise<void>;
  getZoom(tab:number):Promise<number>;
};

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

async function practice(page:Page,width:number){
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
}

async function panes(page:Page){
  const grid=page.getByRole('dialog',{name:'Jump to pane'});
  const press=(key:string)=>page.keyboard.press(key);
  await press('Alt+j');
  await expect(grid).toBeVisible();
  const first=grid.locator('[data-jump=map]');
  const last=grid.locator('[data-jump=lesson]');
  await expect(first).toBeFocused();
  await visible(first);
  await press('End');
  await expect(last).toBeFocused();
  await visible(last);
  await press('Home');
  await visible(first);
  expect(await grid.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await press('4');
  const step=page.locator('#workpad .timeline [aria-current=step]');
  await expect(step).toBeFocused();
  await visible(step);
  await press('Alt+j');
  await expect(grid).toBeVisible();
  await press('7');
  const menu=page.locator('.read-place select');
  await expect(menu).toBeFocused();
  await visible(menu);
  await press('Alt+j');
  await expect(grid).toBeVisible();
  await press('6');
  const output=page.locator('#workpad .result');
  await expect(output).toBeFocused();
  await visible(output);
  await expect(output).toContainText('96 of 256 bytes read');
  await press('Alt+j');
  await expect(grid).toBeVisible();
  await press('3');
  const editor=page.locator('#workpad .cm-content, #workpad .plain-editor');
  await expect(editor).toBeFocused();
  await expect(editor).toBeInViewport();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
}

async function repair(page:Page){
  await page.goto(origin+'#/file-open');
  await page.reload();
  await expect.poll(()=>page.evaluate(()=>devicePixelRatio)).toBeCloseTo(4,3);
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
}

const server=packaged?null:await preview({root,preview:{host:'127.0.0.1',port:4297,strictPort:true}});
const measurements:unknown[]=[];
const errors:string[]=[];
try{
  for(const scale of [1,2,4]){
    const context=await chromium.launchPersistentContext('',{
      channel:'chromium',headless:true,viewport:{width:1366,height:768},deviceScaleFactor:1,reducedMotion:'reduce',
      args:['--disable-extensions-except='+extension,'--load-extension='+extension],
    });
    try{
      const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:10000});
      const page=context.pages()[0]??await context.newPage();
      page.setDefaultTimeout(12000);
      page.on('pageerror',error=>errors.push(error.message.slice(0,160)));
      page.on('request',request=>{
        if(!request.url().startsWith(origin)||request.method()!=='GET')errors.push('Unexpected request');
      });
      await page.goto(origin);
      await expect(page.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalog.digest);
      const applied=await worker.evaluate(async factor=>{
        const {tabs}=(globalThis as unknown as {chrome:{tabs:BrowserTabs}}).chrome;
        const [tab]=await tabs.query({active:true,currentWindow:true});
        await tabs.setZoom(tab.id,factor);
        return tabs.getZoom(tab.id);
      },scale);
      expect(applied).toBeCloseTo(scale,3);
      await expect.poll(()=>page.evaluate(()=>devicePixelRatio)).toBeCloseTo(scale,3);
      const viewport=await page.evaluate(()=>({
        width:innerWidth,height:innerHeight,dpr:devicePixelRatio,visualScale:visualViewport?.scale,
      }));
      expect(viewport.width).toBe(Math.floor(1366/scale));
      expect(viewport.height).toBe(Math.floor(768/scale));
      expect(viewport.visualScale).toBe(1);
      await practice(page,viewport.width);
      // Use Chromium's current composited viewport. A CSS clip specified
      // at the unzoomed size can capture the wrong area after a scroll.
      const session=await context.newCDPSession(page);
      const {data}=await session.send('Page.captureScreenshot',{format:'png'});
      const image=Buffer.from(data,'base64');
      expect(image.readUInt32BE(16)).toBe(1366);
      expect(image.readUInt32BE(20)).toBe(768);
      await writeFile(join(base,'keyboard-zoom-'+scale+'x.png'),image);
      await session.detach();
      await panes(page);
      if(scale===4)await repair(page);
      measurements.push({zoom:applied,...viewport,search:true,story:true,simulation:true,panes:true,diagnostic:scale===4?true:undefined,
        chromium:context.browser()?.version()});
      console.log('Verified keyboard actions at '+(scale*100)+'% zoom',viewport);
    }finally{await context.close();}
  }
  expect(errors).toEqual([]);
  await writeFile(join(base,'tab-zoom.json'),JSON.stringify({
    testedAt:new Date().toISOString(),packaged,digest:catalog.digest,measurements,errors,
  },null,2));
}finally{await server?.close();}
