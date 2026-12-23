import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readActivity} from '../../src/application/activity-link.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {createAtlas} from '../../src/domain/atlas.ts';
import {fieldCourse} from './field-course.ts';
import {portablePage} from './portable.ts';
import {hash} from './static-assets.ts';

const root=resolve(import.meta.dirname,'../..');
const base=resolve(root,'releases');
export const text=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const grant=(s:string)=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
const numberTime=(s:string)=>s.split(':').reduce((t,n)=>t*60+Number(n),0);
const clock=(t:number)=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');

// Derive both the native player track and time links from the shipped VTT.
// Local file URLs do not consistently allow loading a sidecar track.
export function parseCues(source:string){
  const [header,...cues]=source.trim().replaceAll('\r\n','\n').split(/\n\n+/);
  assert.equal(header,'WEBVTT');
  const range='(\\d{2}:[0-5]\\d:[0-5]\\d\\.\\d{3})';
  const pattern=new RegExp('^'+range+' --> '+range+'$');
  let previous=0;
  return cues.map(body=>{
    const [times,...lines]=body.split('\n');
    const [,a,b]=pattern.exec(times??'')??[];
    const caption=lines.join(' ').trim();
    assert(a&&b&&caption,'Invalid caption');
    const start=numberTime(a),stop=numberTime(b);
    assert(start>=previous&&stop>start,'Overlapping or reversed captions');
    previous=stop;
    return {start,stop,caption};
  });
}

export async function startPage(){
  const {version,digest}=await portablePage();
  const portable='Microsoftica-'+version+'-Portable-'+digest.slice(0,10)+'.html';
  assert.equal(hash(await readFile(join(base,portable))),digest,'Use the portable build from this compilation');
  if(staticContentManifest.status!=='ready')throw Error('Missing original file-open content');
  const atlas=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
  const {directory}=atlas;
  const data=directory.catalog;
  assert(data);
  const title='Microsoftica-Atlas-'+version;
  const captions=await readFile(join(base,title+'-Tour.vtt'),'utf8');
  const cues=parseCues(captions);
  const names=[
    [0,'Inspect NTDLL'],[3,'Follow the call'],[5,'Compare two reads'],
    [10,'Try Rust'],[11,'Move the file cursor'],[16,'Follow a story'],[20,'Review progress'],
  ] as const;
  assert.equal(cues.length,22,'Review chapter starts against the new narration');
  const chapters=names.map(([i,name])=>{
    const item=cues[i];
    assert(item);
    return '<button type="button" disabled data-at="'+item.start+'"><time datetime="PT'+item.start+'S">'+clock(item.start)+'</time>'+text(name)+'</button>';
  }).join('\n');
  const transcript=cues.map(({start,stop,caption})=>
    '<li data-start="'+start+'" data-stop="'+stop+'"><button type="button" disabled data-at="'+start+
    '" aria-label="Play at '+clock(start)+'">'+clock(start)+'</button><span>'+text(caption)+'</span></li>').join('\n');
  const options=data.contents.map(({id,title})=>'<option value="area-'+text(id)+'">'+text(title)+'</option>').join('');
  const listed=new Set<string>();
  const questions=data.contents.map(area=>{
    const links=area.sections.flatMap(section=>section.topics.map(id=>{
      const topic=directory.slices.get('workflow.'+id);
      const question=data.articles[id]?.question;
      assert(topic&&question&&!listed.has(id));
      listed.add(id);
      return '<div class="question"><a data-name="'+text(section.title+' '+id)+'" href="'+portable+'#/investigate/'+id+
        '" target="_blank" rel="noopener"><small>'+text(topic.label)+'</small> <b>'+text(question)+'</b> <code>'+text(topic.call)+'</code></a>'+
        '<button type="button" hidden class="address" aria-label="Copy link for '+text(topic.label)+'">Copy link</button></div>';
    }));
    return '<details id="area-'+text(area.id)+'" data-title="'+text(area.title)+'"><summary><small>'+links.length+'</small>'+
      text(area.title)+'</summary><div class="topic-list">'+links.join('\n')+'</div></details>';
  }).join('\n');
  assert.equal(listed.size,directory.slices.size);
  const read=async(file:string)=>(await readFile(resolve(import.meta.dirname,'start',file),'utf8')).replaceAll('\r\n','\n').trimEnd();
  const styles=await read('styles.css'),script=(await read('address.js'))+'\n\n'+await read('viewer.js');
  assert(!/<\/style/i.test(styles)&&!/<\/script/i.test(script));
  const fields:Record<string,string>={
    ...fieldCourse(atlas,portable,text),
    ADDRESS:await read('address.html'),
    ICON:'data:image/svg+xml;base64,'+(await readFile(join(root,'public/atlas.svg'))).toString('base64'),
    POLICY:["default-src 'none'",'script-src '+grant(script),'style-src '+grant(styles),
      "img-src 'self' file: data:","media-src 'self' file: data:","base-uri 'none'","form-action 'none'","connect-src 'none'"].join('; '),
    VTT:'data:text/vtt;base64,'+Buffer.from(captions).toString('base64'),
    VERSION:version,BASE:title,PORTABLE:portable,TOTAL:String(listed.size),EXAMPLES:String(data.listings.length),
    STYLES:styles,SCRIPT:script,DIRECTORY:questions,OPTIONS:options,CHAPTERS:chapters,TRANSCRIPT:transcript,
  };
  const html=(await read('index.html')).replace('/*$STYLES*/','$STYLES').replace(/\$([A-Z]+)/g,(_,key:string)=>{
    const value=fields[key];
    if(!value)throw Error('Unknown or empty start page value '+key);
    return value;
  })+'\n';
  const files=new Set<string>();
  for(const [,ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
    if(!ref||ref.startsWith('data:image/svg+xml;base64,')||ref===fields.VTT)continue;
    const [file]=ref.split('#');
    if(!file){
      assert(html.includes('id="'+ref.slice(1)+'"'),'Missing section '+ref);
      continue;
    }
    assert(/^Microsoftica-[a-zA-Z0-9.\-]+$/.test(file));
    if(ref!==file)assert(file===portable&&readActivity(directory,ref.slice(file.length)),'Unresolved destination '+ref);
    files.add(file);
  }
  for(const file of files){
    const data=await readFile(join(base,file));
    if(file.endsWith('.png'))assert.equal(data.toString('hex',0,8),'89504e470d0a1a0a');
    if(file.endsWith('.zip'))assert.equal(data.toString('hex',0,4),'504b0304');
    if(file.endsWith('.pdf'))assert.equal(data.toString('ascii',0,5),'%PDF-');
    if(file.endsWith('.mp4'))assert.equal(data.toString('ascii',4,8),'ftyp');
  }
  return {html,files:[...files],portable,data};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const {html,files}=await startPage();
  const file=join(base,'Start here.html');
  try{await writeFile(file,html,{flag:'wx'});}
  catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  assert.equal(hash(await readFile(file)),hash(html),'Keep the previous copy separately before updating Start here.html');
  console.log('Start here.html · '+hash(html)+'\n'+files.join('\n'));
}
