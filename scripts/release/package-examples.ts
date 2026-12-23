import {archive,publishCopy} from './archive.ts';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { createDirectory } from '../../src/domain/content/catalog.ts';
import { labLanguages } from '../../src/domain/content/catalog-schema.ts';
import { stableSerialize } from '../../src/domain/content/ordering.ts';
import { checkObservations, extensions, labels, sourceText } from '../content/observations.ts';

const root=resolve(import.meta.dirname,'../..');
const digest='sha256:'+createHash('sha256').update(stableSerialize(windowsCatalog)).digest('hex');
if(digest!==catalogIdentity.digest||staticContentManifest.status!=='ready')throw Error('Recompile the atlas first.');
const {catalog,slices}=createDirectory(staticContentManifest.manifest,windowsCatalog,digest);
if(!catalog?.listings.length)throw Error('No complete examples found.');
const evidence=checkObservations(catalog.listings);
const files=new Map<string,string>();
const dirs={c:'cpp',csharp:'csharp',rust:'rust',python:'python',powershell:'powershell'} as const;
const guide=['# Windows calls by example','','[Reading and running the examples](README.md)','',
  'Each recorded output comes from '+evidence.platform+' build '+evidence.build+
    '. [Run details](observed.json) include the tool versions, UTC times and source hashes.',''];
for(const item of catalog.listings){
  const slice=slices.get('workflow.'+item.topic);
  if(!slice||!/^[a-z][a-z0-9-]{0,43}$/.test(item.topic)||/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(item.topic))
    throw Error('Check the example filename.');
  const links=[];
  for(const key of labLanguages) {
    const name=dirs[key]+'/'+item.topic+'.'+extensions[key];
    files.set(name,sourceText(item,key));
    links.push('['+labels[key]+']('+name+')');
  }
  const recording=evidence.checks[item.topic];
  if(!recording)throw Error('Missing Windows observation.');
  guide.push('## '+slice.call+' · '+item.title,'',item.summary,'',links.join(' · '),'');
  for(const [i,step] of item.steps.entries())guide.push((i+1)+'. **'+step.title+'**  ', '   '+step.note);
  guide.push('','### Recorded output','','```text',recording.output,'```','',item.caveat,'');
  for(const row of item.results)if(row.difference)
    guide.push('**'+row.preset+'** · Simulator `'+row.difference.model+'` · Windows `'+row.text+'`','',row.difference.why,'');
  guide.push('### Microsoft Learn','');
  for(const id of item.sources) {
    const source=catalog.sources[id];
    if(!source)throw Error('Missing source.');
    guide.push('- ['+source.title+'](https://learn.microsoft.com/en-us/'+source.path+') — '+source.locator);
  }
  guide.push('');
}
files.set('README.md',(await readFile(join(root,'scripts/release/examples.md'),'utf8'))
  .replaceAll('../../content/packs/windows/listings.json','Examples.md')
  .replaceAll('../../content/packs/windows/observed.json','observed.json')
  .replaceAll('\r\n','\n').trimEnd()+'\n');
files.set('Examples.md',guide.join('\n'));
files.set('observed.json',JSON.stringify(evidence,null,2)+'\n');
const dir=join(root,'releases');
await mkdir(dir,{recursive:true});
const out=await mkdtemp(join(dir,'Microsoftica-Examples-'+catalog.version+'-'));
for(const name of Object.values(dirs))await mkdir(join(out,name));
for(const [name,body] of files)await writeFile(join(out,name),body,{flag:'wx'});
console.log(files.size,'files in',out);
if(process.argv.includes('--zip')){
  const base='Microsoftica-Examples-'+catalog.version;
  const entries=new Map<string,Buffer>();
  for(const [name,body] of files)entries.set(name,Buffer.from(body));
  const zip=archive(base,entries,staticContentManifest.manifest.generatedAt);
  const name=base+'-Windows.zip';
  const sha256=await publishCopy(join(dir,name),zip);
  console.info(JSON.stringify({name,files:entries.size,bytes:zip.length,sha256}));
}
