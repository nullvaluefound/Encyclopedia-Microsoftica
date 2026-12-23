import {strict as assert} from 'node:assert';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalogIdentity} from '../../src/adapters/content/windows.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {archive,inventory,readRegular,publishCopy} from './archive.ts';
import {manualPage} from './manual.ts';
import {startPage} from './start.ts';
import {hash} from './static-assets.ts';
import edition from './library.json' with {type:'json'};

const base=resolve(import.meta.dirname,'../../releases');
export async function packageLibrary(){
  assert.equal(catalogIdentity.version,edition.version);
  assert.equal(catalogIdentity.digest,edition.atlasDigest);
  if(staticContentManifest.status!=='ready')throw Error('Recompile the content first.');
  assert.equal(staticContentManifest.manifest.generatedAt,edition.generatedAt);
  const name='Microsoftica-Library-'+edition.version;
  const start=await startPage(),manual=await manualPage();
  assert.equal(start.portable,edition.portable);
  assert.equal(manual.portable,start.portable);
  const expected=new Set([...start.files,...manual.files,'Start here.html',manual.name]);
  assert.deepEqual([...expected].sort(),Object.keys(edition.downloads).sort(),'Review changes to offline library files');
  const files=new Map<string,Buffer>();
  for(const [file,digest] of Object.entries(edition.downloads)){
    assert(file==='Start here.html'||/^Microsoftica-[a-zA-Z0-9.\-]+$/.test(file));
    const data=await readRegular(join(base,file));
    assert.equal(hash(data),digest,'Unexpected or stale file '+file);
    if(file==='Start here.html')assert.equal(hash(start.html),digest);
    if(file===manual.name)assert.equal(hash(manual.html),digest);
    files.set(file,data);
  }
  const help=(await readRegular(join(import.meta.dirname,'library.txt'))).toString('utf8').trimEnd();
  assert(help.includes(edition.portable));
  files.set('Read me.txt',Buffer.from(help.replaceAll(/\r?\n/g,'\r\n')+'\r\n'));
  files.set('SHA256SUMS.txt',Buffer.from(inventory(files)));
  const zip=archive(name,files,edition.generatedAt);
  const file=name+'.zip';
  const sha256=await publishCopy(join(base,file),zip);
  return {file,files:files.size,bytes:zip.length,sha256};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  console.log(JSON.stringify(await packageLibrary()));
}
