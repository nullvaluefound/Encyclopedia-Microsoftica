import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,expect,firefox,webkit,type Locator} from '@playwright/test';
import {startPage} from './start.ts';
import {catalogIdentity} from '../../src/adapters/content/windows.ts';

const {html,data:windowsCatalog}=await startPage();
const source=resolve('releases',process.argv.slice(2).find(arg=>!arg.startsWith('--'))??'Start here.html');
assert.equal((await readFile(source,'utf8'))===html,true,'Guide differs from generated output');
const url=pathToFileURL(source).href;
const sizes=[[1680,945],[1366,768],[1200,720],[1024,768],[900,650],[768,1024],[600,932],[390,844],[320,640]] as const;
const apps=[
  {engine:chromium,channel:undefined},{engine:firefox,channel:undefined},{engine:webkit,channel:undefined},
  ...(process.argv.includes('--installed')?[{engine:chromium,channel:'msedge'},{engine:chromium,channel:'chrome'}]:[]),
];
for(const {engine,channel} of apps){
  const browser=await engine.launch(channel?{channel}:{});
  try{
    const context=await browser.newContext();
    const issues:string[]=[];
    await context.route(/^https?:/,route=>{issues.push('External request');return route.abort();});
    await context.addInitScript(()=>{
      document.addEventListener('securitypolicyviolation',e=>document.documentElement.setAttribute('data-policy-error',e.violatedDirective));
    });
    const page=await context.newPage();
    page.on('pageerror',error=>issues.push(error.message));
    page.setDefaultTimeout(14000);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await expect(page.locator('#find')).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0))).toBe(true);
    const all=page.locator('#directory details');
    await expect(all).toHaveCount(windowsCatalog.contents.length);
    await expect(all.locator('a')).toHaveCount(Object.keys(windowsCatalog.articles).length);
    const video=page.locator('video');
    await expect.poll(()=>video.evaluate((v:HTMLVideoElement)=>v.textTracks[0]?.cues?.length),{timeout:12000}).toBe(22);
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      const result=await page.evaluate(()=>{
        const small=[...document.querySelectorAll<HTMLElement>('button,a,summary,input,select')].flatMap(item=>{
          const bounds=item.getBoundingClientRect();
          if(!item.getClientRects().length||item.classList.contains('skip'))return [];
          return Math.min(bounds.width,bounds.height)<43.9||item.clientWidth>0&&item.scrollWidth>item.clientWidth+1?[item.textContent?.slice(0,50)]:[];
        });
        return {small,overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.deepEqual(result,{small:[],overflow:false},'Check the guide at '+width);
    }
    const testLinks=async(trigger:Locator,request:string,success=false)=>{
      await trigger.press('Enter');
      const address=page.locator('#address');
      const fragment=address.locator('#fragment');
      await expect(address).toBeVisible();
      await expect(fragment).toHaveValue(request);
      await expect(fragment).toBeFocused();
      await expect.poll(()=>fragment.evaluate((el:HTMLInputElement)=>[el.selectionStart,el.selectionEnd])).toEqual([0,request.length]);
      await page.evaluate(success=>{
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(value:string)=>{
          if(!success)throw Error('Not available');
          document.documentElement.setAttribute('data-sample',value);
        }}});
      },success);
      await page.locator('#copy-fragment').press('Enter');
      if(success){
        await expect(page.locator('html')).toHaveAttribute('data-sample',request);
        await expect(page.locator('#copied')).toContainText('Copied');
      }else{
        await expect(page.locator('#copied')).toContainText('Ctrl+C');
        await expect(fragment).toBeFocused();
      }
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    };
    const here=page.locator('.lesson:visible');
    const lessons=page.locator('.lesson');
    const answers=here.locator('.answers button');
    await expect(page.getByRole('link',{name:'Get PDF',exact:true})).toHaveAttribute('href','Microsoftica-Atlas-'+catalogIdentity.version+'-Worksheets.pdf');
    const courseKeys=page.locator('#worksheets .solution');
    const printed=page.locator('#worksheets ol');
    await expect(lessons).toHaveCount(windowsCatalog.contents.length);
    await expect(courseKeys).toHaveCount(10);
    await expect(printed).toHaveCount(10);
    await expect(page.locator('#tally')).toHaveText('0 of 10 correct');
    await answers.first().press('Enter');
    await expect(here.locator('.feedback')).toBeFocused();
    await expect(here.locator('.verdict')).toHaveText('Compare the inputs');
    await here.locator('.again').press('Enter');
    await expect(answers.first()).toBeFocused();
    await answers.first().click();
    await here.locator('.page-actions button').last().click();
    await expect(here.locator('h3')).toBeFocused();
    await page.locator('#course-review').click();
    await expect(here).toHaveAttribute('data-unit','windows');
    await expect(answers.first()).toBeFocused();
    for(let i=0;i<10;i++){
      const [width,height]=sizes[(i+2)%sizes.length];
      await page.setViewportSize({width,height});
      const id=await lessons.nth(i).getAttribute('data-unit');assert(id);
      if(width>900){
        const button=page.locator('.list [data-show="'+id+'"]');
        await expect(button).toBeVisible();
        await button.focus();
        await expect(button).toBeFocused();
        await button.press('Enter');
      }else{
        await expect(page.locator('#which')).toBeVisible();
        await page.selectOption('#which',id);
      }
      await expect(here).toHaveAttribute('data-unit',id);
      const position=Number(await here.getAttribute('data-answer'));
      const sample=answers.nth(position);
      const output=await sample.locator('code').textContent();assert(output);
      await expect(here.locator('.feedback')).toBeHidden();
      assert.equal(await printed.nth(i).locator('li').nth(position).textContent(),output);
      assert.equal(await courseKeys.nth(i).locator('code').textContent(),output);
      const practice=windowsCatalog.practice[id];
      assert(practice);
      const response=page.locator('#worksheets .sheet article').nth(10+i).locator('p').last();
      await expect(response).toContainText(' = '+practice.answer+'. '+practice.why);
      assert((await courseKeys.nth(i).locator('b').textContent())?.startsWith(String.fromCharCode(65+position)+' · '));
      await sample.press('Enter');
      await expect(here.locator('.feedback')).toBeFocused();
      await expect(here.locator('.verdict')).toHaveText('Correct');
      await expect(here.locator('.solution code')).toHaveText(output);
      await expect(page.locator('#tally')).toHaveText((i+1)+' of 10 correct');
      for(const step of await here.locator('.stop').all()){
        await step.press('Enter');
        await expect(step).toHaveAttribute('aria-pressed','true');
        const detail=here.locator('.stop-text:visible');
        await expect(detail).toHaveCount(1);
        await expect(detail).toHaveAttribute('data-order',String(await step.getAttribute('data-order')));
        await expect(detail.locator('a')).toHaveAttribute('href',new RegExp('#/timeline/'+id+'\\.'));
      }
      const link=here.locator('.open-activity').first();
      await testLinks(link.locator('button'),'#/investigate/'+id,i%2===0);
      await expect.poll(()=>here.evaluate(node=>Array.from(node.querySelectorAll<HTMLElement>('button,a,select,.case,.stops,.try,.feedback'))
        .filter(n=>n.getClientRects().length&&(n.clientWidth&&n.scrollWidth-n.clientWidth>1||
          n.matches('button,a,select')&&Math.min(n.offsetWidth,n.offsetHeight)<44))
        .map(n=>[n.tagName,n.className,n.textContent?.slice(0,26)]))).toEqual([]);
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    await expect(page.locator('#course-review')).toBeDisabled();
    await expect(page.locator('.lesson[data-result=correct]')).toHaveCount(10);
    await here.locator('.page-actions button').last().press('Enter');
    await expect(here).toHaveAttribute('data-unit','windows');
    await expect(here.locator('.verdict')).toHaveText('Correct');
    await page.setViewportSize({width:320,height:640});
    for(const area of windowsCatalog.contents){
      await page.selectOption('#subject','area-'+area.id);
      await expect(page.locator('#directory details[open] a:visible')).toHaveCount(area.sections.flatMap(s=>s.topics).length);
    }
    await page.locator('#reset').click();
    const find=page.locator('#find');
    await expect(find).toBeFocused();
    await find.fill('no-local-matches');
    await expect(page.locator('#count')).toContainText('No questions');
    await find.fill('ReadFile');
    await expect(page.locator('#first-match')).toHaveAttribute('href',/#\/investigate\/windows$/);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const open=async(target:Locator,fragment?:string)=>{
      const [opened]=await Promise.all([context.waitForEvent('page'),target.press('Enter')]);
      try{
        await expect(opened.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalogIdentity.digest,{timeout:12000});
        if(fragment){
          await opened.getByRole('button',{name:'Local activity link'}).click();
          await expect(opened.getByRole('textbox',{name:'Activity fragment'})).toHaveValue('#/'+fragment);
        }
      }finally{await opened.close();}
    };
    const quick=page.locator('#first-match + button');
    const row=page.locator('.question:visible .address').first();
    await testLinks(quick,'#/investigate/windows',false);
    await testLinks(row,'#/investigate/windows',true);
    // Consecutive keyboard activations must not let a pending dialog
    // close event restore focus to the previous link.
    for(let i=0;i<12;i++){
      const opener=i%2?row:quick;
      await opener.press('Enter');
      await expect(page.locator('#fragment')).toBeFocused();
      if(i%4<2)await page.keyboard.press('Escape');
      else await page.locator('#dismiss').press('Enter');
      await expect(opener).toBeFocused();
    }
    await open(find,'investigate/windows');
    await open(here.locator('.stop-text:visible a'),'timeline/windows.file-system-driver.handoff');
    await open(here.locator('.try a').nth(1),'program/windows.python');
    await page.locator('#reset').click();
    await page.setViewportSize({width:1366,height:768});
    await open(page.locator('#home .primary'));
    await open(page.locator('#cover'),'timeline/windows.ntdll.handoff');
    for(const [i,part] of ['program/windows.python','experiment/pen','office/lookup.a.dns-zone'].entries()){
      await open(page.locator('.tile').nth(i),part);
    }
    const verifyVideo=async(item:Locator)=>{
      const start=Number(await item.getAttribute('data-at'));
      await item.press('Enter');
      await expect.poll(()=>video.evaluate((v:HTMLVideoElement)=>v.currentTime),{timeout:12000}).toBeGreaterThan(start);
      const value=await video.evaluate((v:HTMLVideoElement)=>{v.pause();return v.currentTime;});
      assert(Math.abs(value-start)<5);
      const expected=await page.locator('#transcript li[data-start="'+start+'"] span').textContent();
      assert(expected);
      await expect(page.locator('#now')).toHaveText(expected);
    };
    for(const chapter of await page.locator('#chapters button').all())await verifyVideo(chapter);
    await page.locator('#tour summary').press('Enter');
    await verifyVideo(page.locator('#transcript li button').nth(1));
    await expect(page.locator('html')).not.toHaveAttribute('data-policy-error',/.+/);
    assert.deepEqual(issues,[]);
    console.log(channel??engine.name(),'· verified 9 widths, 10 subjects, 10 lessons, 30 diagram stops, 12 fragment transfers, 8 portable tabs, 7 chapter starts, 22 timed captions and transcript navigation');
  }finally{await browser.close();}
}
