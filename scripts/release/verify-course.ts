import {strict as assert} from 'node:assert';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,expect,type Browser,type BrowserContext,type Page} from '@playwright/test';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {catalogIdentity,windowsCatalog} from '../../src/adapters/content/windows.ts';
import {createDirectory} from '../../src/domain/content/catalog.ts';
import {labLanguages,type Chapter,type Lab} from '../../src/domain/content/catalog-schema.ts';
import {readRegular} from './archive.ts';
import {hash} from './static-assets.ts';
import edition from './library.json' with {type:'json'};

const args=process.argv.slice(2);
const sample=args.includes('--sample');
const folders=args.filter(arg=>arg!=='--sample');
assert(folders.length<=1&&!folders.some(arg=>arg.startsWith('--')),'Use [--sample] [extracted library folder]');
const base=resolve(folders[0]??'releases');
const portable=edition.portable;
assert(/^Microsoftica-[0-9]+\.[0-9]+\.[0-9]+-Portable-[a-f0-9]{10}\.html$/.test(portable));
const checksums:Readonly<Record<string,string>>=edition.downloads;
assert.equal(edition.atlasDigest,catalogIdentity.digest);
assert.equal(edition.version,catalogIdentity.version);
assert.equal(staticContentManifest.status,'ready','Compile the file-open lesson first.');
const directory=createDirectory(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const catalog=directory.catalog;
assert(catalog);
const languages=[
  ['python','Python'],['c','C/C++'],['csharp','C#'],['rust','Rust'],['powershell','PowerShell'],
] as const;
type Language=typeof languages[number][0];
assert.deepEqual(languages.map(([id])=>id).sort(),[...labLanguages].sort());

// Open only the two release files whose identities the source distribution pins.
// The guide and editor have separate offline contexts, each discarded on exit.
async function checked(name:string){
  assert.equal(hash(await readRegular(join(base,name))),checksums[name],`Release mismatch in ${name}`);
  return pathToFileURL(join(base,name)).href;
}
const start=await checked('Start here.html');
const app=await checked(portable);
const issues:string[]=[];
const results={areas:0,desktop:0,phone:0,topics:0,presets:0,simulations:0};
const evidence:string[]=[];
async function offline(browser:Browser){
  const context=await browser.newContext({viewport:{width:1440,height:900},offline:true,reducedMotion:'reduce'});
  context.setDefaultTimeout(16000);
  context.on('page',page=>page.on('pageerror',e=>issues.push(e.name)));
  context.on('request',request=>{
    if(!/^(?:file|blob|data):/.test(request.url()))issues.push('Unexpected web request');
  });
  await context.route(/^https?:/i,route=>route.abort());
  return context;
}

async function checkGuide(context:BrowserContext){
  assert(catalog);
  const guide=await context.newPage();
  await guide.goto(start,{waitUntil:'load'});
  const areas=guide.locator('#directory details');
  await expect(areas).toHaveCount(catalog.contents.length);
  const visited=new Set<string>();
  for(const [n,area] of catalog.contents.entries()){
    const section=areas.nth(n);
    await expect(section).toHaveAttribute('id',`area-${area.id}`);
    if(!await section.evaluate(el=>(el as HTMLDetailsElement).open))await section.locator('summary').press('Enter');
    const links=section.locator('.question > a');
    const topics=area.sections.flatMap(s=>s.topics);
    await expect(links).toHaveCount(topics.length);
    for(const [i,id] of topics.entries()){
      assert(!visited.has(id),id);
      visited.add(id);
      const topic=directory.slices.get(`workflow.${id}`);
      assert(topic,id);
      const link=links.nth(i);
      const address=`#/investigate/${id}`;
      const question=catalog.articles[id].question;
      await expect(link).toHaveAttribute('href',portable+address);
      await expect(link).toHaveAttribute('target','_blank');
      await expect(link).toHaveAttribute('rel',/\bnoopener\b/);
      await expect(link.locator('small')).toHaveText(topic.label);
      await expect(link.locator('b')).toHaveText(question);
      await expect(link.locator('code')).toHaveText(topic.call);
      if(sample&&i!==0&&i!==topics.length-1)continue;
      const desktop=(n+i)%2===0;
      const size=desktop?{width:1366,height:768}:{width:390,height:844};
      await guide.setViewportSize(size);
      const [study]=await Promise.all([context.waitForEvent('page',{timeout:25000}),link.press('Enter')]);
      try{
        // A new tab can inherit the context's default size instead of the guide's.
        // Set and measure it on the destination itself.
        await study.setViewportSize(size);
        await expect(study.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalogIdentity.digest,{timeout:25000});
        const panel=study.getByRole('dialog',{name:'Investigations',exact:true});
        await expect(panel).toBeVisible();
        await expect(panel.locator('#inv-title')).toHaveText(question);
        await expect(panel).toContainText(`${topic.label} · ${topic.call}`);
        const actual=await panel.evaluate(async el=>{
          await document.fonts.ready;
          await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
          return {width:innerWidth,height:innerHeight,noOpener:!window.opener,
            fits:document.documentElement.scrollWidth<=innerWidth&&el.scrollWidth<=el.clientWidth+1};
        });
        assert.deepEqual(actual,{...size,noOpener:true,fits:true},id);
        if(desktop)results.desktop++;
        else results.phone++;
      }finally{await study.close();}
    }
    results.areas++;
    console.log(area.title,results.desktop+results.phone,'questions opened');
  }
  assert.deepEqual([...visited].sort(),[...directory.slices.keys()].map(id=>id.slice('workflow.'.length)).sort());
  if(!sample)assert.equal(results.desktop+results.phone,visited.size);
  assert.equal(context.pages().length,1);
  await guide.close();
}

async function choose(page:Page,title:string){
  const tab=page.locator('.editor-tabs').getByRole('tab',{name:title,exact:true});
  if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
  await expect(tab).toHaveAttribute('aria-selected','true');
  await expect(page.locator('.cm-content')).toBeVisible();
}

async function select(page:Page,id:string,fresh:boolean){
  const topic=`workflow.${id}`;
  const route=id==='file-open'?'#/file-open':`#/explore/${topic}?workflow=${topic}&view=layer.overview&step=1`;
  if(fresh)await page.goto(app+route,{timeout:35000,waitUntil:'load'});
  else await page.evaluate(dest=>{location.hash=dest;},route);
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id',topic);
  await expect(page.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalogIdentity.digest);
}

async function fileOpen(page:Page){
  await select(page,'file-open',true);
  await page.locator('[data-action=simulation]').click();
  const sharing=[['Share read','allowed by sharing'],['Exclusive','blocked while open']];
  for(const [key,name] of languages){
    await choose(page,name);
    for(const [choice,expected] of sharing){
      await page.getByRole('button',{name:choice,exact:true}).click();
      await page.getByRole('button',{name:'Simulate file open',exact:true}).click();
      await expect(page.locator('.sim-status')).toContainText(expected);
      evidence.push(JSON.stringify(['file-open',key,choice,expected]));
      results.simulations++;
    }
  }
  results.presets+=sharing.length;
  results.topics++;
}

// Build the expected text from the reviewed template independently of the editor.
function expectedText(lab:Lab,language:Language,argument:string){
  const text=lab.templates[language].replace('@value',()=>argument);
  const model=lab.calculation;
  return model&&'factor'in model?text.replace('@factor',String(model.factor.initial)):text;
}

async function chapter(page:Page,item:Chapter,fresh:boolean){
  const {id,lab}=item;
  await select(page,id,fresh);
  const presets=page.locator('.lab-output .options button');
  await expect(page.locator('.lab-call')).toContainText(lab.call);
  await expect(presets).toHaveCount(lab.options.length);
  await expect(page.locator('.editor-tabs [role=tab]')).toHaveCount(languages.length);
  const lines=page.locator('.cm-content .cm-line');
  const result=page.locator('.lab-result');
  for(const [language,title] of languages){
    await choose(page,title);
    for(const [index,option] of lab.options.entries()){
      const input=presets.nth(index);
      await expect(input).toHaveText(option.label);
      await input.click();
      await expect(input).toHaveAttribute('aria-pressed','true');
      const expected=expectedText(lab,language,option.value);
      await expect.poll(()=>lines.evaluateAll(nodes=>nodes.map(n=>n.textContent).join('\n'))).toBe(expected);
      await page.locator('.lab-actions .primary').click();
      await expect(result.locator('.call-outcome')).toHaveText(`${option.status} · ${option.output}`);
      await expect(result.locator('p')).toContainText(option.explanation);
      await expect(result.locator('.bar b')).toHaveText(option.value);
      evidence.push(JSON.stringify([id,language,index,option.value,hash(expected),option.status,option.output]));
      results.simulations++;
    }
  }
  assert(await result.evaluate(el=>document.documentElement.scrollWidth<=innerWidth&&
    el.scrollWidth<=el.clientWidth+1&&!!el.querySelector('button')),id);
  results.presets+=lab.options.length;
  results.topics++;
}

async function checkEditor(context:BrowserContext){
  assert(catalog);
  const startPage=await context.newPage();
  await fileOpen(startPage);
  await startPage.close();
  const items=catalog.chapters.filter(c=>!sample||['windows','heaps','directory','process-handles'].includes(c.id));
  // Preserve the language and edits across transitions inside a group, then release
  // the tab before its sequence of test clicks can exhaust the browser history.
  const batch=7;
  for(let at=0;at<items.length;at+=batch){
    const page=await context.newPage();
    try{
      for(const [offset,item] of items.slice(at,at+batch).entries()){
        try{await chapter(page,item,offset===0);}
        catch(error){throw new Error(`Check ${item.id} after ${results.simulations} simulations`,{cause:error});}
        if(results.topics%25===0)console.log(results.topics,'topics',results.simulations,'simulations');
      }
    }finally{await page.close();}
  }
  if(!sample)assert.equal(results.topics,directory.slices.size);
  assert.equal(results.simulations,results.presets*languages.length);
  assert.equal(evidence.length,results.simulations);
}

const browser=await chromium.launch();
try{
  const guideContext=await offline(browser);
  await checkGuide(guideContext);
  await guideContext.close();
  const editorContext=await offline(browser);
  await checkEditor(editorContext);
  await editorContext.close();
  assert.deepEqual(issues,[]);
  const report={sample,browser:browser.version(),digest:catalogIdentity.digest,portable:checksums[portable],
    guide:checksums['Start here.html'],results,issues,caseDigest:hash(evidence.join('\n'))};
  const dir=resolve('.tmp/review-library');
  await mkdir(dir,{recursive:true});
  await writeFile(join(dir,sample?'course-sample.json':'course.json'),`${JSON.stringify(report,null,2)}\n`);
  console.log(JSON.stringify(results));
}finally{await browser.close();}
