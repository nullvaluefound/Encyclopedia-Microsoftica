import {openAtlasPage} from './browser-entry.ts';
import {strict as assert} from 'node:assert';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium,firefox,webkit} from '@playwright/test';
import {preview} from 'vite';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {createAtlas,atlasFor} from '../../src/domain/atlas.ts';
import {labLanguages} from '../../src/domain/content/catalog-schema.ts';
import {sceneId,scenes} from '../../src/domain/stories.ts';
import {experimentNames} from '../../src/domain/experiments.ts';
import {readActivity,activityHash,type Activity} from '../../src/application/activity-link.ts';
import {predictionSet} from '../../src/application/prediction.ts';
import {watchPath} from '../../src/application/program-watch.ts';
import {runProgram,listing} from '../../src/domain/simulation/program.ts';

const local=process.argv.includes('--local');
const engine=process.argv.find(s=>s==='chromium'||s==='firefox'||s==='webkit')??'chromium';
const quick=process.argv.includes('--sample');
const part=process.argv.find(s=>s.startsWith('--only='))?.slice(7);
if(part&&!['investigate','article','timeline','system','task','story','office','program','example','experiment'].includes(part))throw Error('Unknown selection');
const port=4296;
const folder=resolve('.tmp',local?'review-local':'review-preview');
await mkdir(folder,{recursive:true});
if(staticContentManifest.status!=='ready')throw Error('Compile the content first');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const data=root.directory.catalog;
if(!data)throw Error('Missing catalog');

type Level=Activity['type']|'article';
type Location={
  kind:Level;topic:string;hash:string;selector:string;details:string;fragment?:string;caption?:string;
  predictions?:{value:string;output:string;explanation:string;status:string;text:Record<string,string>}[];
  events?:{title:string;summary:string;name:string}[];
  program?:{language:string;id:string;fields:{name:string;steps:string[];changes:number[]}[];count:number};
};
const groups=new Map<Level,Location[]>();
function add(row:Location){
  const records=groups.get(row.kind)??[];
  records.push(row);
  groups.set(row.kind,records);
}
function activity(value:Activity,selector:string,details:string,prog?:Location['program']){
  const fragment=activityHash(value);
  const dest=readActivity(root.directory,fragment);
  assert(dest);
  const row:Location={kind:value.type,topic:dest.topic,hash:'#/explore/'+dest.component+'?',fragment,caption:dest.caption,selector,details,...(prog?{program:prog}:{})};
  if(value.type==='investigate'){
    const path=atlasFor(root,dest.topic);
    const round=predictionSet(path,'python');assert(round);
    const all=labLanguages.map(language=>({language,cases:predictionSet(path,language)?.cases}));
    row.predictions=[round.first,...round.cases.filter(c=>c!==round.first)].map(({value,output,explanation,status})=>({
      value,output,explanation,status,text:Object.fromEntries(all.map(entry=>{
        const item=entry.cases?.find(c=>c.value===value);
        assert(item&&item.output===output);
        return [entry.language,item.text];
      }))
    }));
  }
  add(row);
}

const selectors={cpu:'.cpu-lab',pen:'.pen-board',messages:'.window-loop',memory:'.vp-lab',io:'.rr-lab'};
for(const id of experimentNames)activity({type:'experiment',id},selectors[id],'');
for(const language of labLanguages){
  for(const p of data.programs){
    const run=runProgram(p,language,listing(p,language,p.starter),catalogIdentity.digest);
    assert(run.ok);
    activity({type:'program',id:p.id,language},'.program-goal',p.goal,
      {language,id:p.id,fields:watchPath(p,run).fields,count:run.timeline.length});
  }
  for(const example of data.listings)activity({type:'example',id:example.topic,language},
    '.listing-page:has(.listing-code[data-language="'+language+'"]) .listing-head h3',example.title);
}
for(const entry of data.infrastructure)for(const variant of [0,1] as const){
  for(const s of entry.variants[variant].steps)
    activity({type:'office',id:entry.id,variant,component:s.component},'.o-read h4',s.heading);
}
for(const story of data.stories)for(const s of scenes(story)){
  const scene=sceneId(story,s);
  activity({type:'story',scene},'.story-caption h3',s.label);
  activity({type:'task',scene},'.pc-task h3',s.label);
}
for(const topic of root.directory.slices.keys()){
  const path=atlasFor(root,topic);
  const article=data.articles[topic.slice(9)];assert(article);
  activity({type:'investigate',id:topic.slice(9)},'.investigation[data-investigation="'+topic.slice(9)+'"] #inv-title',article.question);
  add({kind:'article',topic,hash:'#/article/'+topic,selector:'.read-diagram',details:'',
    events:path.events.map(e=>({title:e.title,summary:e.summary,name:path.node(e.componentId).title}))});
  for(const node of path.nodes)
    activity({type:'system',topic:topic.slice(9),component:node.id},'.pc-details .pc-reading b',node.title);
  for(const event of path.events)for(const style of ['sequence','handoff'] as const)
    activity({type:'timeline',event:event.id,style},'.walk-body[data-chart="'+(style==='sequence')+'"] .walk-caption h3',event.title);
}
const base='http://127.0.0.1:'+(local?4173:port)+'/';
const sizes=[[320,640],[390,844],[768,1024],[851,670],[1199,810],[1200,720],[1366,768],[1680,945]] as const;
const server=local?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}});
const browser=await ({chromium,firefox,webkit})[engine].launch();
const issues:string[]=[];
const totals={visits:0,links:0,stops:0,watches:0,breakpoints:0,predictions:0,listings:0,controls:0};
const rows:{kind:Level;width:number;height:number;visits:number;links:number;stops:number;watches:number;breakpoints:number;predictions:number;listings:number;controls:number}[]=[];
const label='activities-'+engine+(part?'-'+part:'')+(quick?'-sample':'');
async function report(){
  await writeFile(resolve(folder,label+'.json'),JSON.stringify({engine,digest:catalogIdentity.digest,local,quick,part,sizes,totals,rows,issues},null,2)+'\n');
}
try{
  for(const [kind,locations] of groups){
    if(part&&part!==kind)continue;
    // Use fresh pages in short batches to keep below per-page browser
    // history quotas even when every view opens in quick succession.
    const batch=kind==='article'?4:24;
    const work=quick?Array.from(new Set(Array.from({length:Math.min(kind==='article'?10:16,locations.length)},
      (_,i)=>locations[Math.floor(i*(locations.length-1)/(Math.min(kind==='article'?10:16,locations.length)-1))] as Location))):locations;
    for(let from=0;from<work.length;from+=batch){
      const [wide,tall]=sizes[(from/batch)%sizes.length]??sizes[0];
      const page=await browser.newPage({viewport:{width:wide,height:tall},reducedMotion:'reduce'});
      page.setDefaultTimeout(16000);
      page.setDefaultNavigationTimeout(45_000);
      page.on('pageerror',error=>issues.push(kind+' '+from+' '+error.message.slice(0,140)));
      page.on('request',req=>{if(!req.url().startsWith(base))issues.push(kind+' outside origin');});
      try{
        const chunk=work.slice(from,from+batch);
        const first=chunk[0];
        assert(first);
        await openAtlasPage(page,base+(first.fragment??first.hash),catalogIdentity.digest);
        const batchResult=await page.evaluate(async({chunk,base})=>{
          let item=chunk[0];
          const issues=new Set<string>();
          const counts={visits:0,links:0,stops:0,watches:0,breakpoints:0,predictions:0,listings:0,controls:0};
          function issue(reason:string){
            if(issues.size<20)issues.add((item?.fragment??item?.hash)+' '+reason);
          }
          const frame=()=>new Promise<void>(done=>requestAnimationFrame(()=>done()));
          const flush=async()=>{await Promise.resolve();await Promise.resolve();};
          const find=(selector:string)=>document.querySelector<HTMLElement>(selector);
          const modal=()=>find('dialog[open]');
          const read=(selector:string)=>{
            const node=find(selector);
            if(!node)throw Error('Missing '+selector);
            return node;
          };
          async function until(test:()=>boolean,label:string){
            const start=performance.now();
            while(!test()){
              await frame();
              if(performance.now()-start>10000)throw Error('Could not open '+label+' · '+location.hash.slice(0,80)+' · '+find('#top')?.dataset.topicId+' · '+modal()?.querySelector('h2')?.textContent);
            }
          }
          function size(el:HTMLElement){
            const b=el.getBoundingClientRect();
            if(Math.min(b.width,b.height)<43.93)issue('target '+(el.getAttribute('aria-label')??el.textContent)?.slice(0,42));
            if(el.scrollWidth-el.clientWidth>1)issue('crop '+el.tagName+' '+(el.getAttribute('aria-label')??el.textContent)?.slice(0,40));
            counts.controls++;
          }
          function layout(){
            const dialog=modal();
            if(!dialog||dialog.scrollWidth-dialog.clientWidth>1)issue('dialog overflow');
          }
          async function press(selector:string){read(selector).click();await flush();}
          for(const [index,row] of chunk.entries()){
            item=row;
            try{
              const last=index?modal():null;
              if(index)location.hash=row.fragment??row.hash;
              await until(()=>!!find(row.selector)&&find('#top')?.dataset.topicId===row.topic&&
                (row.kind==='article'?!modal():!!modal()&&last!==modal()&&!!find('dialog[open] .activity-link-button'))&&
                location.hash.startsWith(row.hash),row.selector);
              if(document.querySelectorAll('main').length!==1||document.querySelectorAll('#top').length!==1)issue('duplicate shell');
              if(!read(row.selector).textContent?.includes(row.details))issue('text mismatch');
              if(document.documentElement.scrollWidth-innerWidth>1)issue('page overflow');
              counts.visits++;
              if(row.events){
                const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('.read-range button'));
                if(buttons.length!==row.events.length)issue('step count');
                const viewport=read('.read-columns');
                await frame();
                for(const [i,event] of row.events.entries()){
                  const b=buttons[i];if(!b)throw Error('Missing step '+i);
                  b.click();
                  await flush();
                  if(!b.isConnected||b.getAttribute('aria-pressed')!=='true')issue('step '+i);
                  if(read('.read-caption > b').textContent!==event.title||read('.read-caption p').textContent!==event.summary||
                    read('.read-caption button:first-child').textContent!==event.name)issue('caption '+i);
                  const bb=b.getBoundingClientRect(),vv=viewport.getBoundingClientRect();
                  if(bb.left<vv.left-1||bb.right>vv.right+1)issue('pan '+i);
                  if(document.querySelectorAll('.read-wire[data-past=true]').length!==i)issue('wire '+i);
                  for(const c of document.querySelectorAll<HTMLElement>('.read-caption button,.read-transport button,.read-transport select'))
                    if(c.getClientRects().length)size(c);
                  size(b);
                  counts.stops++;
                }
                continue;
              }
              layout();
              const trigger='dialog[open] .activity-link-button';
              size(read(trigger));
              await press(trigger);
              const field=read('.activity-address input') as HTMLInputElement;
              if(field.value!==base+row.fragment)issue('mismatched link');
              if(field!==document.activeElement||field.selectionStart!==0||field.selectionEnd!==field.value.length)issue('selection');
              if(read('.activity-address h3').textContent!==row.caption)issue('caption');
              if(document.querySelectorAll('dialog[open]').length!==1)issue('nested modal');
              layout();
              await press('dialog[open] > .bar button[aria-label=Close]');
              if(read(trigger)!==document.activeElement)issue('return focus '+document.activeElement?.tagName+' '+(document.activeElement?.getAttribute('aria-label')??document.activeElement?.textContent)?.slice(0,36));
              counts.links++;
              if(row.kind==='investigate'){
                const goals=Array.from(document.querySelectorAll('.inv-goals > li'));
                if(goals.length!==4&&goals.length!==5)issue('investigation goals');
                const targets=document.querySelectorAll<HTMLElement>('.investigation :is(button,summary)');
                for(const el of targets)if(el.getClientRects().length)size(el);
                const cases=row.predictions;
                if(!cases?.length)throw Error('No prediction data');
                await press('.predict-open');
                const select=(key:string)=>read('.predict [aria-label="'+key+' for prediction"]') as HTMLSelectElement;
                const change=async(key:string,value:string)=>{
                  const field=select(key);
                  if(field.value===value)return;
                  field.value=value;
                  field.dispatchEvent(new Event('change',{bubbles:true}));
                  await flush();
                };
                const input=select('Input');
                if(cases.length!==input.options.length||input.value!==cases[0]?.value)issue('initial prediction');
                const languages=Array.from(select('Language').options,o=>o.value);
                if(languages.length!==5)issue('language count');
                const round=read('.predict');
                const dialog=round.closest('dialog');
                for(const c of cases){
                  await change('Input',c.value);
                  const options=Array.from(round.querySelectorAll<HTMLButtonElement>('fieldset button'));
                  const matches=options.filter(b=>b.querySelector('code')?.textContent===c.output);
                  if(matches.length!==1||options.length!==cases.length)throw Error('Prediction choices '+c.value);
                  for(const b of options)size(b);
                  for(const language of languages){
                    await change('Language',language);
                    const lines=Array.from(round.querySelectorAll('.predict-code pre .guide-line code'),n=>n.textContent).join('\n');
                    if(lines!==c.text[language])issue('listing '+language+' '+c.value+' '+JSON.stringify(lines).slice(0,80));
                    const words=round.querySelectorAll('.guide-line [class^=syntax-]');
                    if([...words].some(el=>getComputedStyle(el).display!=='inline'))issue('word wrapping '+language);
                    if(round.scrollWidth-round.clientWidth>1)issue('code width '+language);
                    counts.listings++;
                  }
                  matches[0]?.click();await flush();
                  if(!find('.predict-result[data-correct=true]')||!find('.predict-diagram .trial-figure > *')||
                    read('#prediction-observed code').textContent!==c.status+' · '+c.output||
                    read('#prediction-observed p').textContent!==c.explanation)issue('wrong feedback '+c.value);
                  const layoutNodes=round.querySelectorAll<HTMLElement>('.predict-code pre,.trial-figure,.predict-top,.predict-result,.predict-diagram,.predict-grid');
                  for(const node of layoutNodes)if(node.scrollWidth-node.clientWidth>1)issue('prediction crop '+node.className+' '+c.value);
                  if(!dialog||dialog.scrollWidth-dialog.clientWidth>1||round.scrollWidth-round.clientWidth>1)issue('prediction overflow '+c.value);
                  for(const el of round.querySelectorAll<HTMLElement>('.predict-result button,select,.predict-diagram :is(button,input,summary)'))if(el.getClientRects().length)size(el);
                  counts.predictions++;
                }
                await until(()=>document.activeElement===find('.predict-result'),'prediction feedback');
                if(!read('.predict-progress b').textContent?.startsWith(cases.length+' of '+cases.length))issue('prediction progress');
                await press('dialog[open]:has(> .predict) > .bar button[aria-label=Close]');
                if(read('.predict-open')!==document.activeElement)issue('return to investigation');
              }
              if(row.program){
                const p=row.program;
                const select=(selector:string)=>read(selector) as HTMLSelectElement;
                if(select('.program-choice select').value!==p.id||
                  select('[aria-label="Program language"]').value!==p.language)issue('language');
                await press('.dbg-open');
                layout();
                const values=select('.dbg-watch select');
                if(values.options.length!==p.fields.length)issue('watch count');
                for(const [i,f] of p.fields.entries()){
                  values.value=String(i);values.dispatchEvent(new Event('change',{bubbles:true}));
                  await flush();
                  const points=Array.from(document.querySelectorAll<HTMLElement>('.dbg-strip button'));
                  if(values.options[i]?.textContent!==f.name||points.length!==p.count+1)issue('field '+i);
                  for(const [j,x] of points.entries()){
                    if(x.querySelector('b')?.textContent!==f.steps[j]||x.dataset.changed!==String(f.changes.includes(j)))issue('watch '+i+' step '+j);
                    size(x);
                  }
                  counts.watches++;
                }
                const stops=Array.from(document.querySelectorAll<HTMLButtonElement>('.dbg-break'));
                if(stops.length!==p.count)issue('breakpoint count');
                for(const s of stops){s.click();await flush();}
                for(let i=0;i<p.count;i++){
                  if(!read('.dbg-live').textContent?.startsWith('Breakpoint')||
                    read('.dbg-strip button[aria-current=step]')!==document.querySelectorAll('.dbg-strip button')[i])issue('stop '+i);
                  await press('.dbg-keypad button[title^="Continue"]');
                  layout();
                  for(const node of document.querySelectorAll<HTMLElement>('.lab-debug :is(button,select,summary)')){
                    if(node.getClientRects().length)size(node);
                  }
                  counts.breakpoints++;
                }
                if(!read('.dbg-live').textContent?.startsWith('End of program'))issue('incomplete');
                await press('dialog[open] > .bar button[aria-label=Close]');
                if(read('.dbg-open')!==document.activeElement)issue('focus after debugging');
                if(!read('.program-choice b').textContent?.startsWith('0 /'))issue('awarded credit');
              }
            }catch(e){issue(e instanceof Error?e.message:'screen failure');break;}
          }
          return {counts,issues:[...issues]};
        },{chunk,base});
        for(const k of Object.keys(totals) as (keyof typeof totals)[])totals[k]+=batchResult.counts[k];
        issues.push(...batchResult.issues);
        rows.push({kind,width:wide,height:tall,...batchResult.counts});
        if(batchResult.issues.length)console.log(kind,from,wide,batchResult.issues.slice(0,2));
        if(from+batch>=work.length||from%(batch*10)===0)console.log(engine,kind,from,totals.visits,'visits',issues.length,'issues');
        if(batchResult.issues.length||issues.length)break;
      }finally{await page.context().close();}
    }
    await report();
    if(issues.length)break;
  }
}finally{
  await browser.close();server?.httpServer.close();
}
assert.deepEqual(issues,[]);
assert.equal(totals.visits,rows.reduce((n,row)=>n+row.visits,0));
if(!quick){
  const expected=[...groups].filter(([kind])=>!part||part===kind).reduce((sum,[,group])=>sum+group.length,0);
  assert.equal(totals.visits,expected);
}
console.log(engine,JSON.stringify(totals));
