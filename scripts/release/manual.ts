import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readActivity} from '../../src/application/activity-link.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {createAtlas} from '../../src/domain/atlas.ts';
import {portablePage} from './portable.ts';
import {hash} from './static-assets.ts';
import {text} from './start.ts';
import descriptions from './manual/screens.json' with {type:'json'};

const root=resolve(import.meta.dirname,'../..');
const base=join(root,'releases');
const read=async(name:string)=>(await readFile(join(import.meta.dirname,name),'utf8')).replaceAll('\r\n','\n').trimEnd();
const grant=(s:string)=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
const external=' target="_blank" rel="noopener noreferrer"';

function documentText(name:string){
  // These frozen manuscript files refer to the numbered offline release media.
  // The GitHub reader guides link directly to the web edition instead.
  // GFM heading IDs are also the permanent entry points in the printed guides.
  const html=execFileSync('pandoc',['--from=gfm','--to=html5','--wrap=none','--syntax-highlighting=none',
    '--section-divs','--sandbox',join(import.meta.dirname,'manual',name+'.txt')],{encoding:'utf8'}).replaceAll('\r\n','\n').trim();
  assert(!/<(?:style|script|audio|video|form|object|iframe|embed)\b|\b(?:srcset|style|on\w+)=/i.test(html),'Unexpected markup');
  return html.replaceAll('../releases/','').replaceAll('workbench.md#','#').replaceAll('visual-guide.md#','#')
    .replaceAll('deployment.md#local-edition','Start%20here.html#local');
}

const exercises:Record<string,[string,string][]>={
  '1-follow-a-call-into-windows':[['timeline/windows.ntdll.handoff','Inspect NTDLL']],
  '2-predict-a-short-read':[['investigate/windows','Predict a read']],
  '3-carry-state-between-calls':[['program/windows.python','The file cursor']],
  '4-start-with-a-return-value':[['investigate/registry','Inspect the Registry value']],
  '5-fix-the-order-of-two-calls':[['program/process-handles.c','Edit the process calls'],['program/lifetime.python','Wait for a child']],
  '6-follow-a-lookup-through-the-office':[['office/lookup.a.dns-server','Find the DNS server'],['office/web.b.app-pool','Try a full queue']],
  '7-make-a-drawing-from-calls':[['experiment/pen','Draw on the grid']],
  '8-send-a-key-to-a-window':[['experiment/messages','Send window messages']],
  '9-race-a-pending-read-against-cancellation':[['experiment/io','Try the read race']],
  '10-compare-complete-windows-programs':[['example/windows.rust','ReadFile in Rust'],['example/unc-compare.c','Compare UNC roots']],
  'where-to-go-next':[['system/windows.ntdll','Inspect the workstation'],['story/open.dialogs.filter-list','Open a document']],
  'change-a-schedule-or-a-memory-range':[['experiment/cpu','Schedule threads'],['experiment/memory','Touch a page']],
  'file-open-scenario':[['timeline/file-open.02-createfilew.sequence','Inspect CreateFileW']],
  'inspect-an-edited-sequence':[['program/windows-ui.c','Map a window call']],
  'try-the-same-questions-with-other-resources':[['program/caching.python','File sharing'],['program/memory.rust','Memory regions'],
    ['program/registry.powershell','Registry query'],['program/stream-reads.csharp','Socket queue']],
};
export async function manualPage(){
  if(staticContentManifest.status!=='ready')throw Error('Compile the file-open pack');
  const atlas=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
  const {version,digest}=await portablePage();
  const portable='Microsoftica-'+version+'-Portable-'+digest.slice(0,10)+'.html';
  assert.equal(hash(await readFile(join(base,portable))),digest);
  const title='Microsoftica-Atlas-'+version;
  const activity=(address:string,label:string)=>{
    assert(readActivity(atlas.directory,'#/'+address),'Unknown activity '+address);
    return '<span class="launch"><a class="action" href="'+portable+'#/'+text(address)+'"'+external+'>'+text(label)+
      ' <span aria-hidden="true">↗</span></a><button type="button" hidden class="address" aria-label="Copy link for '+
      text(label)+'">Copy link</button></span>';
  };
  const used=new Set<string>();
  const screens=new Map<string,{id:string;name:string;caption:string;destination?:string;w:number;h:number}>();
  for(const [id,name,caption,destination] of descriptions){
    assert(id&&name&&caption&&/^[a-zA-Z0-9-]+$/.test(id));
    const file=title+(id==='Home'?'':'-'+id)+'.png';
    const image=await readFile(join(base,file));
    assert.equal(image.toString('hex',0,8),'89504e470d0a1a0a');
    const w=image.readUInt32BE(16),h=image.readUInt32BE(20);
    assert(w>=320&&h>=320&&!screens.has(file));
    screens.set(file,{id,name,caption,destination,w,h});
  }

  const group=(id:string,tag:string,order:string[])=>{
    const tiles=order.map(code=>{
      const file=title+(code==='Home'?'':'-'+code)+'.png';
      const info=screens.get(file);assert(info&&!used.has(file),file);
      used.add(file);
      const {name,caption,destination,w,h}=info;
      const size=w<600?'Phone':w<1600?'Laptop':'Desktop';
      return '<article id="screen-'+text(code)+'" data-size="'+size+'" class="screen">'+
        '<a class="image-open" href="'+file+'" aria-label="Enlarge '+text(name)+' · '+size+'">'+
        '<span class="art"><img src="'+file+'" alt="'+text(caption)+'" loading="lazy" width="'+w+'" height="'+h+'"></span>'+
        '<div><small>'+size+' · '+w+' × '+h+'</small><h3>'+text(name)+'</h3><p>'+text(caption)+'</p></div></a>'+
        (destination?activity(destination,'Try in atlas'):'<a class="chapter">Read this section</a>')+'</article>';
    });
    return '<section class="collection" id="'+id+'"><h2>'+tag+'</h2><div class="tiles">'+tiles.join('\n')+'</div></section>';
  };
  const groups=[
    ['map','The Windows map','Home Phone Daylight Index Graph Matrix Links Phone-links Trace-links Find-route Phone-find-route'],
    ['paths','Play a path','Trace Phone-trace Timeline Full-map Laptop-map Article Article-workbench Phone-article Lookup Phone-lookup'],
    ['questions','Investigate a question','Question Phone-question Investigation Investigations Phone-investigation Phone-question-plan Predict Phone-predict Feedback Phone-feedback Link-preview Phone-link-preview'],
    ['code','One call in code','Code Phone-code Related-code Comparison Results Step-values Phone-step-values Call-path Phone-call-path Run-timeline Laptop-run Phone-run Phone-run-timeline'],
    ['debug','Programs and debugging','Program Phone-program Debugger Phone-debugger Phone-watch Compare-runs Phone-compare Call-map Phone-call-map Debug-window'],
    ['resources','Handle and resource lifetimes','Handles Handle-response Phone-handles Process-wait Phone-process-wait Sharing Phone-sharing Reservation Phone-reservation Setting Phone-setting Peek Phone-peek'],
    ['systems','A workstation and its network','System Phone-system System-task Phone-task Infrastructure Infrastructure-code Infrastructure-compare Infrastructure-IIS Phone-infrastructure'],
    ['graphics','Windows and drawing','Drawing Phone-drawing Drawing-edit Phone-drawing-code Window Phone-window Window-key Phone-key Window-paint Window-drawn Phone-window-drawn'],
    ['race','Processor, memory and I/O','CPU Phone-CPU Memory Phone-memory Overlapped-read Phone-overlapped-read Read-complete'],
    ['examples','Complete Windows programs','Build-files Phone-files Example Phone-example Languages Phone-languages Example-evidence Phone-example-evidence'],
    ['stories','Step through a story','Stories Story Story-detail Story-launch Phone-story-launch Story-note'],
    ['study','Study and recovery','Activity Phone-activity Saved Phone-saved Saved-route Phone-route Route-guide Progress Phone-progress Phone-help'],
  ] as const;
  const chapters=new Map<string,string>();
  const files=new Set<string>(screens.keys());
  const contents:string[]=[];
  const link=(id:string,name:string,number:string)=>'<a href="#'+id+'"><span>'+number+'</span>'+name+'</a>';
  function book(label:string,slug:string,part:string){
    let current=slug;
    let count=0;
    const links:string[]=[];
    const pages=part.slice(part.indexOf('\n')+1,part.lastIndexOf('</section>'))
      .replace(/^<h1>[^<]+<\/h1>\n/,'')
      .replace(/<section id="([a-z0-9-]+)" class="level(\d)">\n<h(\d)>(.*?)<\/h\d>|<img src="([^"]+)" alt="([^"]*)"[^>]*>|<a href="([^"]+)">/g,
        (whole,id,level,heading,name,image,alt,href)=>{
          if(id){
            assert(level===heading);
            current=id;
            if(level==='2'){
              const number=/^(\d+)\./.exec(name)?.[1];
              const code=number?number.padStart(2,'0'):slug==='workbench'?'R'+(++count):id==='watch-the-walkthrough'?'▷':'→';
              links.push(link(id,name.replace(/^\d+\.\s*/,''),code));
            }
            const launchers=exercises[id];
            return whole+(launchers?'<div class="practice">'+launchers.map(([a,t])=>activity(a,t)).join('')+'</div>':'');
          }
          if(href?.startsWith('http://127.0.0.1:4173/#/')){
            const address=href.slice('http://127.0.0.1:4173/'.length);
            return '<a href="'+portable+address+'"'+external+'>';
          }
          const file=image??href;
          if(screens.has(file)){
            const record=screens.get(file);assert(record);
            chapters.set(file,current);
            const opening='<a class="illustration" data-image="'+record.id+'" href="'+file+'">';
            return image?opening+'<img src="'+file+'" width="'+record.w+'" height="'+record.h+'" loading="lazy" alt="'+alt+'"></a>':opening;
          }
          if(image)throw Error('Unexpected image '+image);
          if(file===portable||file.startsWith('https://'))return '<a href="'+file+'"'+external+'>';
          return whole;
        });
    contents.push('<div><h2>'+label+'</h2>'+links.join('')+'</div>');
    return '<section id="'+slug+'-text" class="volume">'+pages+'</section>';
  }
  const intro=documentText('visual-guide');
  const guide=book('Walkthroughs','first-session',intro);
  const reference=book('Reference','workbench',documentText('workbench')
    .replace('Open these examples with the local server running.','In this manual the examples below open fresh tabs in the portable edition.'));
  const gallery=groups.map(([tag,label,items])=>group('screens-'+tag,label,items.split(' '))).join('\n')
    .replace(/<article id="screen-([^"]+)"([\s\S]*?)<\/article>/g,(element,id)=>{
      const file=title+(id==='Home'?'':'-'+id)+'.png';
      const chapter=chapters.get(file);
      assert(chapter,'Screen is missing from the guide '+id);
      return element.replace('<a class="chapter">','<a href="#'+chapter+'" class="chapter">')
        .replace('aria-label="Copy link for Try in atlas"','aria-label="Copy link for '+text(screens.get(file)?.name??id)+'"');
    });
  assert.equal(used.size,screens.size);
  assert.equal(chapters.size,screens.size);
  contents.push('<div><h2>Screen gallery</h2>'+groups.map(([id,name],i)=>link('screens-'+id,name,'G'+(i+1))).join('')+'</div>');
  const styles=await read('manual/reader.css'),script=await read('start/address.js')+'\n\n'+await read('manual/reader.js');
  assert(!/<\/style/i.test(styles)&&!/<\/script/i.test(script));
  const fields:Record<string,string>={
    ICON:'data:image/svg+xml;base64,'+(await readFile(join(root,'public/atlas.svg'))).toString('base64'),
    POLICY:["default-src 'none'",'script-src '+grant(script),'style-src '+grant(styles),
      "img-src 'self' file: data:","base-uri 'none'","form-action 'none'","connect-src 'none'"].join('; '),
    STYLES:styles,SCRIPT:script,VERSION:version,PORTABLE:portable,ADDRESS:await read('start/address.html'),
    GUIDE:guide,REFERENCE:reference,GALLERY:gallery,NAV:contents.join('\n'),SIZE:String(screens.size),
  };
  const html=(await read('manual/index.html')).replace('/*$STYLES*/','$STYLES').replace(/\$([A-Z]+)/g,(_,key:string)=>{
    const value=fields[key];assert(value,key);
    return value;
  })+'\n';
  const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size,'Duplicate section identifier');
  for(const id of Object.keys(exercises))assert(ids.includes(id),'Absent exercise '+id);
  for(const [,ref] of html.matchAll(/\s(?:src|href)="([^"]+)"/g)){
    assert(ref);
    if(ref.startsWith('data:image/svg+xml;base64,')||ref.startsWith('https://learn.microsoft.com/'))continue;
    const [file,anchor]=ref.split('#');
    if(!file){
      assert(ids.includes(anchor),'Missing section '+ref);
      continue;
    }
    assert(/^(?:Microsoftica-[A-Za-z0-9.\-]+|Start%20here.html)$/.test(file),file);
    if(file===portable&&anchor&&!readActivity(atlas.directory,'#'+anchor)){
      assert(/^\/(explore|api|learn|article|file-open)(\/|$)/.test(anchor),'Unexpected destination '+anchor);
    }
    if(file!=='Start%20here.html')files.add(file);
  }
  for(const file of files)if(!screens.has(file))await readFile(join(base,file));
  return {html,files:[...files],portable,name:title+'-Manual.html',screens:[...screens.keys()]};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const {html,name,screens}=await manualPage();
  const file=join(base,name);
  try{await writeFile(file,html,{flag:'wx'});}
  catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  assert.equal(hash(await readFile(file)),hash(html),'Preserve the earlier manual separately before updating');
  console.log(name+' · '+screens.length+' images · '+hash(html));
}
