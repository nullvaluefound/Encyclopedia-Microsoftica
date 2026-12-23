import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalogIdentity} from '../../src/adapters/content/windows.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {publishCopy,readRegular} from './archive.ts';
import {hash} from './static-assets.ts';

const root=resolve(import.meta.dirname,'../..');
const encode=(text:string)=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const digest=(src:string)=>"'sha256-"+createHash('sha256').update(src).digest('base64')+"'";
const local=(name:string)=>readRegular(join(import.meta.dirname,'facilitator',name))
  .then(b=>b.toString('utf8').trimEnd().replaceAll('\r\n','\n'));

// Parse the frozen local protocol once. Both the reference and the response
// forms use those same five matched questions, in the same order.
function worksheet(raw:string){
  const content:string[]=[];
  const rubric:string[][]=[];
  for(const segment of raw.trim().split(/\n\n+/)){
    const lines=segment.split('\n');
    if(segment.startsWith('# ')){
      assert.equal(segment,'# File-open learning study · protocol 1');
    }else if(segment.startsWith('## '))content.push('<h3>'+encode(segment.slice(3))+'</h3>');
    else if(segment.startsWith('| A | B |')){
      assert.equal(lines.length,7);
      for(const row of lines.slice(2)){
        const parts=row.split('|').slice(1,-1).map(s=>s.trim());
        assert(parts.length===3&&parts.every(Boolean));
        rubric.push(parts);
      }
      content.push('<div role="region" aria-label="Question forms" class="scroll" tabindex="0">'+
        '<table><caption>Matched forms</caption><thead><tr><th scope="col">A</th><th scope="col">B</th><th scope="col">One point requires</th></tr></thead><tbody>'+
        rubric.map(row=>'<tr>'+row.map(c=>'<td>'+encode(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>');
    }else if(/^(1\. |- )/.test(segment)){
      const tag=segment.startsWith('-')?'ul':'ol';
      content.push('<'+tag+'>'+lines.map(l=>'<li>'+encode(l.replace(/^(\d+\. |- )/,''))+'</li>').join('')+'</'+tag+'>');
    }else content.push('<p>'+encode(segment)+'</p>');
  }
  assert.equal(rubric.length,5);
  return {protocol:content.join('\n'),rubric};
}

export async function facilitatorPage(){
  if(staticContentManifest.status!=='ready')throw Error('Compile the file-open pack');
  const manifest=staticContentManifest.manifest;
  const raw=(await readRegular(join(root,'docs/pilot-protocol.md'))).toString('utf8').trimEnd().replaceAll('\r\n','\n');
  const {protocol,rubric}=worksheet(raw);
  const identity={protocol:hash(raw),version:catalogIdentity.version,atlas:catalogIdentity.digest,
    pack:manifest.pack.version,manifest:manifest.digest};
  const app=[
    'const identity='+JSON.stringify(identity)+';', 'const rubric='+JSON.stringify(rubric)+';',
    await local('model.js'),await local('record.js'),
  ].join('\n');
  const style=await local('facilitator.css');
  assert(!/<\/(?:style|script)|<!--/i.test(app+style));
  const policy=[
    "default-src 'none'","base-uri 'none'","connect-src 'none'","form-action 'none'","object-src 'none'",
    "img-src data:",'script-src '+digest(app),'style-src '+digest(style),
  ].join('; ');
  const values:Record<string,string>={
    POLICY:policy,CSS:style,APP:app,VERSION:identity.version,ATLAS:identity.atlas,DIGEST:identity.manifest,
    PACK:identity.pack,PROTOCOL:protocol,ICON:'data:image/svg+xml;base64,'+(await readRegular(join(root,'public/atlas.svg'))).toString('base64'),
  };
  const html=(await local('index.html')).replace(/(?:\/\*)?\$([A-Z]+)(?:\*\/)?/g,(_,key:string)=>{
    const value=values[key];assert(value);return value;
  })+'\n';
  assert(html.includes('<script type="module">'+app+'</script>')&&html.includes('<style>'+style+'</style>'));
  return {name:'Microsoftica-Facilitator-'+identity.version+'.html',html,identity};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const {name,html}=await facilitatorPage();
  const base=join(root,'releases');
  await mkdir(base,{recursive:true});
  const sha256=await publishCopy(join(base,name),Buffer.from(html));
  console.log(JSON.stringify({name,bytes:Buffer.byteLength(html),sha256}));
}
