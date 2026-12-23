import {lookupLink} from '../../src/application/link-preview.ts';
import {expect,it} from 'vitest';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {labLanguages} from '../../src/domain/content/catalog-schema.ts';
import {experimentNames} from '../../src/domain/experiments.ts';
import {sceneId,scenes} from '../../src/domain/stories.ts';
import {atlasFor,createAtlas} from '../../src/domain/atlas.ts';
import {activityHash,readActivity,localAddress,type Activity} from '../../src/application/activity-link.ts';
import {hashFor,parseHash} from '../../src/application/navigation.ts';
import {start,reduce} from '../../src/application/workbench.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const data=root.directory.catalog;
if(!data)throw Error('Missing Windows catalog');
const choices:Activity[]=[];
for(const id of root.directory.slices.keys()){
  const path=atlasFor(root,id);
  choices.push({type:'investigate',id:id.slice(9)});
  for(const node of path.nodes)choices.push({type:'system',component:node.id,topic:id.slice(9)});
  for(const e of path.events)for(const style of ['sequence','handoff'] as const)choices.push({type:'timeline',event:e.id,style});
}
for(const item of data.stories)for(const s of scenes(item)){
  for(const type of ['story','task'] as const)choices.push({type,scene:sceneId(item,s)});
}
for(const entry of data.infrastructure)for(const variant of [0,1] as const){
  for(const s of entry.variants[variant].steps)choices.push({type:'office',id:entry.id,variant,component:s.component});
}
for(const id of experimentNames)choices.push({type:'experiment',id});
for(const language of labLanguages){
  for(const lab of data.programs)choices.push({type:'program',id:lab.id,language});
  for(const sample of data.listings)choices.push({type:'example',id:sample.topic,language});
}

it('resolves each named activity to one published view, leaving only a normal route in study and history',()=>{
  const hashes=new Set<string>();
  const issues:string[]=[];
  for(const choice of choices){
    const hash=activityHash(choice);
    hashes.add(hash);
    const dest=readActivity(root.directory,hash);
    const result=parseHash(root,hash);
    const preview=lookupLink(root,hash,'');
    if(!preview?.ok||preview.route.visit?.type!==choice.type||preview.caption!==dest?.caption)issues.push(hash+' search');
    if(!dest?.caption||!result.ok||result.visit?.type!==choice.type){
      issues.push(hash);continue;
    }
    const path=atlasFor(root,dest.topic);
    const {value}=result;
    const subject=path.indexed.get(value.selectedId);
    if(subject?.kind!=='component'||subject.id!==dest.component||!path.workflow.eventIds.includes(value.traceId))issues.push(hash+' context');
    if(dest.trace&&value.traceId!==dest.trace)issues.push(hash+' step');
    if('visit' in value||!hashFor(root,value).startsWith('#/explore/'))issues.push(hash+' leaked');
  }
  expect(issues.slice(0,8)).toEqual([]);
  expect(hashes.size).toBe(choices.length);
  expect(hashes.size).toBeGreaterThan(10000);
},25000);

it('rejects extra fields, unknown roles, partial or crossed identities and unsafe locations',()=>{
  const invalid=[
    '#/investigate/constructor','#/investigate/windows.rust','#/investigate/mystery',
    '#/experiment/constructor','#/experiment/pen.foo','#/experiment/__proto__','#/experiment/Cpu',
    '#/system/windows.missing','#/system/windows.ntdll.extra','#/story/open','#/story/open.dialogs.no-such',
    '#/task/open..x','#/program/text.sql','#/program/text.c.int','#/example/windows.cs',
    '#/office/lookup.c.resolver','#/office/lookup.b.dns-zone','#/office/lookup.a.dns-zone.extra',
    '#/timeline/windows.win32.speed','#/timeline/windows.io-manager.sequence?theme=dark',
    '#/timeline/file-open.ntdll.handoff','#/example/file-open.python?draft=secret',
    '#/story/'+('x'.repeat(300)),'#/experiment/%70en','#/program/text.c\n',
  ];
  for(const option of choices.filter((_,i)=>i%307===0)){
    const h=activityHash(option);
    invalid.push(h+'?code=x',h+'#private',h+' ',h+'/room',h+'.extra',h+'&mode=1');
  }
  for(const hash of invalid){
    expect(readActivity(root.directory,hash),hash).toBeUndefined();
    expect(parseHash(root,hash).ok,hash).toBe(false);
  }
  const first=activityHash({type:'program',id:'text',language:'c'});
  expect(localAddress(new URL('file:///C:/private/My%20notes/portable.html?sensitive=1#personal'),first)).toBe(first);
  expect(localAddress(new URL('http://user:key@127.0.0.1:4173/reader/?token=ABC#draft'),first))
    .toBe('http://127.0.0.1:4173/reader/'+first);
});

it('keeps existing edits in this tab when entering an activity and restores them on return',()=>{
  const initial=start(root);
  const draft=reduce(root,initial,{type:'edit',text:'private-new-text'});
  const route=parseHash(root,'#/timeline/file-open.02-createfilew.sequence');
  const later=reduce(root,draft,{type:'location',route});
  expect(later.study.context).toMatchObject({pane:'trace',traceId:'trace.file-open.02-createfilew',selectedId:'component.createfilew'});
  expect(JSON.stringify(later.study)).not.toMatch(/private-new-text|initialSequence|"visit"/);
  const restored=reduce(root,later,{type:'history',context:draft.study.context});
  expect(restored.draft).toBe('private-new-text');
});

it('accepts local search links only when a complete address belongs to this copy or the user pasted a fragment',()=>{
  const host='http://127.0.0.1:4173/atlas/';
  for(const query of ['ReadFile','What is an IRP?', 'C:/Windows/System32/ntdll.dll','C#','//server/samples/a.dll']){
    expect(lookupLink(root,query,host)).toBeUndefined();
  }
  const invalid=[
    'https://elsewhere.invalid/#/article/workflow.windows',
    'http://127.0.0.1:4173/atlas/other/#/article/workflow.windows',
    'file:///C:/class/sample.html#/article/workflow.windows',
    'data:text/html,hello#/example/windows.python','javascript:now()#/example/windows.python',
    '//other.invalid/#/api/workflow.windows',host+'?x=#/article/workflow.windows',
    host+'#/program/windows.rust?code=private','#/missing','#/article/workflow.windows?step=0',
    '#/article/workflow.windows?step=2&step=1','#/explore/'+'x'.repeat(2300),
  ];
  for(const query of invalid)expect(lookupLink(root,query,host)?.ok,query).toBe(false);
  const fragment='#/timeline/windows.ntdll.sequence';
  const preview=lookupLink(root,fragment,'');
  expect(preview).toMatchObject({ok:true,kind:'Animation timeline'});
  expect(lookupLink(root,host+fragment,host)).toEqual(preview);
  expect(lookupLink(root,host+fragment,'')?.ok).toBe(false);
  expect(lookupLink(root,'  '+fragment+'  ','')).toEqual(preview);
  for(const id of root.directory.slices.keys()){
    const path=atlasFor(root,id);
    const view=start(path).study.context;
    const article=hashFor(path,{...view,route:'article'});
    const link=lookupLink(root,host+article,host);
    if(!link?.ok||!link.caption||link.kind!=='Article'||hashFor(root,link.route.value)!==article)throw Error(id);
  }
});
