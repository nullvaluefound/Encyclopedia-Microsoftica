import {strict as assert} from 'node:assert';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {lstat, mkdir, readFile, readdir} from 'node:fs/promises';
import {extname, join, resolve} from 'node:path';
import {chromium, expect, type Page} from '@playwright/test';
import {publicSite, repository, sitePath} from '../../config/pages.ts';
import catalog from '../../src/generated/windows/catalog.json' with {type:'json'};

const root=resolve(import.meta.dirname,'../..');
const output=join(root,'dist-pages');
const capture=process.argv.includes('--capture');
const live=process.argv.includes('--live');
const shots=join(root,'docs/screenshots');
const contentTypes:Record<string,string>={
  '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.txt':'text/plain', '.svg':'image/svg+xml',
};
const files=new Map<string,Buffer>();
const required=['.nojekyll','LICENSE.txt','THIRD-PARTY-NOTICES.txt','atlas.svg','index.html'];
for(const file of await readdir(output,{recursive:true})){
  const name=file.replaceAll('\\','/');
  if(name==='assets'){
    assert((await lstat(join(output,name))).isDirectory());
    continue;
  }
  assert(required.includes(name)||/^assets\/[\w.-]+-[\w-]{8,}\.(?:css|js)$/.test(name),'Unexpected file '+name);
  const path=join(output,name);
  const stat=await lstat(path);
  assert(stat.isFile()&&stat.size<2*1024*1024&&(stat.size||name==='.nojekyll'));
  files.set(sitePath+name,await readFile(path));
}
for(const name of required)assert(files.has(sitePath+name),'Missing '+name);
assert.deepEqual(files.get(sitePath+'LICENSE.txt'),await readFile(join(root,'LICENSE')));
const html=files.get(sitePath+'index.html')?.toString();
assert(html);
assert(html.indexOf('Content-Security-Policy')>0&&html.indexOf('Content-Security-Policy')<html.indexOf('<script'));
assert(!/unsafe-(?:eval|inline)|frame-ancestors/.test(html));
assert(html.includes('href="'+publicSite+'"'));
for(const [,path] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g))assert(files.has(path),'Missing '+path);

// Serve the exact project prefix. Never map an incoming path to the file system.
const server=createServer((req,res)=>{
  const url=req.url===sitePath?sitePath+'index.html':req.url??'';
  const body=files.get(url);
  if(!body){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':(contentTypes[extname(url)]??'application/octet-stream')+'; charset=utf-8'});
  res.end(body);
});
let site=publicSite;
if(!live){
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const address=server.address();
  assert(address&&typeof address!=='string');
  site='http://127.0.0.1:'+address.port+sitePath;
}
const issues:string[]=[];
async function picture(page:Page,name:string){
  await page.mouse.move(0,0);
  await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  assert(overflow<=0,'Horizontal overflow in '+name);
  if(capture)await page.screenshot({path:join(shots,name+'.png'),animations:'disabled',caret:'hide'});
  console.log(name,await page.title());
}

async function check(){
  if(capture)await mkdir(shots,{recursive:true});
  const browser=await chromium.launch();
  try{
    const context=await browser.newContext({viewport:{width:1680,height:945},locale:'en-US',
      reducedMotion:'reduce',serviceWorkers:'block'});
    await context.route('**/*',async route=>{
      const req=route.request();
      if(req.url().startsWith(site)&&req.method()==='GET'){await route.continue();return;}
      issues.push('Unexpected request '+req.url());
      await route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(live?60000:15000);
    page.on('pageerror',error=>issues.push(error.message));
    page.on('console',msg=>{if(msg.type()==='error')issues.push(msg.text());});
    page.on('response',response=>{if(response.status()>=400)issues.push(response.status()+' '+response.url());});
    const button=(name:string)=>page.getByRole('button',{name,exact:true});
    async function open(fragment=''){
      await page.goto(site+fragment,{waitUntil:'networkidle'});
      await expect(page.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalog.digest);
      await expect(page.locator('.shell .brand img')).toHaveJSProperty('complete',true);
      assert(await page.locator('.shell .brand img').evaluate(el=>(el as HTMLImageElement).naturalWidth>0));
    }
    await open();
    await page.locator('.cm-content').waitFor();
    await button('256 bytes').click();
    await page.locator('.lab-actions .primary').click();
    await expect(page.locator('.lab-result')).toContainText('96 of 256 bytes');
    await picture(page,'atlas');
    await page.locator('.animate-result').click();
    await page.locator('.trial-stages button').last().click();
    await expect(page.locator('.trial-answer').first()).toContainText('96 of 256');
    await page.keyboard.press('Escape');
    await button('Windows system view').click();
    await expect(page.locator('.pc-scene')).toBeVisible();
    await picture(page,'system');
    await page.locator('.pc-office').click();
    const office=page.getByRole('dialog',{name:'Windows infrastructure'});
    await office.locator('.o-panel nav button').nth(2).click();
    await office.evaluate(el=>el.scrollTo(0,0));
    await picture(page,'network');
    await open('#/program/windows.python');
    await page.locator('.program-code .cm-content').waitFor();
    await button('Simulate program').click();
    await expect(page.locator('.program-feedback')).toContainText('3 of 6 bytes');
    await picture(page,'python');
    await button('Debug').click();
    await button('Breakpoint before line 3').click();
    await button('Continue').click();
    await expect(page.getByRole('dialog',{name:'Simulation debugger'}).getByRole('status')).toContainText('File offset · 9');
    await picture(page,'debugger');
    await open('#/timeline/windows.ntdll.handoff');
    await expect(page.getByRole('dialog',{name:'Animation timeline'})).toBeVisible();
    await picture(page,'timeline');
    await open('#/investigate/windows');
    await expect(page.locator('#inv-title')).toContainText('256 bytes');
    await picture(page,'investigation');
    await page.keyboard.press('Escape');
    await page.locator('#global-search').fill('User mode vs kernel mode');
    await expect(page.locator('.lookup-summary')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:390,height:844});
    await open('#/system/windows.ntdll');
    await expect(page.locator('.pc-scene')).toBeVisible();
    await picture(page,'mobile');
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:1366,height:800});
    await page.locator('.portable-storage').click();
    await expect(page.getByRole('dialog')).toContainText('Web edition');
    await page.keyboard.press('Escape');
    await button('Help').click();
    await expect(page.getByRole('link',{name:'Source on GitHub'})).toHaveAttribute('href',repository);
    await expect(page.getByRole('link',{name:'MIT license'})).toHaveAttribute('href',sitePath+'LICENSE.txt');
    await expect(page.getByRole('link',{name:'Third-party licenses'})).toHaveAttribute('href',sitePath+'THIRD-PARTY-NOTICES.txt');
    await page.keyboard.press('Escape');
    await page.locator('[data-action=graph]').click();
    await page.locator('.graph-node').first().waitFor();
    await page.locator('.dossier .bookmark').click();
    await page.locator('.dossier').getByRole('button',{name:'Add note',exact:true}).click();
    const sample='A synthetic study note for the export check';
    await page.locator('.dossier textarea').fill(sample);
    const storage=page.locator('.portable-storage');
    await expect(storage).toHaveAttribute('data-changed','true');
    await storage.click();
    const download=page.waitForEvent('download');
    await button('Export JSON').click();
    const backup=await download;
    assert.equal(backup.suggestedFilename(),'microsoftica-learning.json');
    const data=await readFile(await backup.path());
    assert(data.includes(sample));
    await button('I saved this backup').click();
    await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();
    await page.reload({waitUntil:'networkidle'});
    await expect(page.locator('.dossier .bookmark')).toHaveAttribute('aria-pressed','false');
    await storage.click();
    const dialog=page.getByRole('dialog');
    await dialog.locator('input[type=file]').setInputFiles({name:'study.json',mimeType:'application/json',buffer:data});
    await button('Confirm import').click();
    await expect(dialog).toContainText('Updated the session in this tab only.');
    await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();
    await expect(page.locator('.dossier .bookmark')).toHaveAttribute('aria-pressed','true');
    await page.locator('.dossier').getByRole('button',{name:'Edit note',exact:true}).click();
    await expect(page.locator('.dossier textarea')).toHaveValue(sample);
    assert.deepEqual(await page.evaluate(async()=>[localStorage.length,sessionStorage.length,(await indexedDB.databases()).length]),[0,0,0]);
    assert.deepEqual(issues,[]);
    console.log('Verified',site,files.size,'files');
  }finally{
    await browser.close();
  }
}
try{await check();}finally{server.close();}
