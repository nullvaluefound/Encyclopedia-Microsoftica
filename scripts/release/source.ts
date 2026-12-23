import {strict as assert} from 'node:assert';
import {lstat,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {archive,inventory,publishCopy,readRegular} from './archive.ts';
import edition from './library.json' with {type:'json'};

const project=resolve(import.meta.dirname,'../..');
const list='scripts/release/source-files.txt';
const sums='SOURCE-SHA256.txt';
const rootFiles=new Set(['.gitattributes','.gitignore','LICENSE','CONTRIBUTING.md','README.md','BUILD.md','index.html','package.json','package-lock.json',
  'biome.json','eslint.config.js','playwright.config.ts','vite.config.ts','tsconfig.json','tsconfig.app.json','tsconfig.node.json']);
const screenshot=/^docs\/screenshots\/[a-z][a-z-]*\.png$/;
const source=/^(?:config|content|public|src|tests|scripts|docs)\/(?:[A-Za-z0-9][\w-]*\/)*[A-Za-z0-9][\w.-]*\.(?:c|cs|css|example|html|js|json|md|ps1|py|rs|svg|ts|tsx|txt)$/;

// A release includes only the individually reviewed paths. A newly created
// study record, generated file or backup never enters by directory scanning.
export function sourcePaths(text:string){
  const names=text.replaceAll('\r\n','\n').replace(/\n$/,'').split('\n');
  assert(names.length<=2500,'Unexpected number of source files');
  const seen=new Set<string>();
  for(const name of names){
    const lower=name.toLowerCase();
    assert(name.length<180&&(rootFiles.has(name)||screenshot.test(name)||source.test(name))
      &&!lower.startsWith('src/generated/')&&!lower.startsWith('docs/reference/')
      &&!/(?:^|\/)(?:node_modules|dist|coverage|releases|test-results|playwright-report|private)(?:\/|$)/.test(lower)
      &&!name.includes('..'),'Unexpected source path '+name);
    assert(!seen.has(lower),'Duplicate source path '+name);
    seen.add(lower);
  }
  assert.deepEqual([...names].sort(),names,'The source list must be sorted');
  return names;
}

export async function collectSources(root:string,names:readonly string[]){
  const files=new Map<string,Buffer>();
  assert((await lstat(root)).isDirectory(),'Use an ordinary project directory');
  const directories=new Set<string>();
  let bytes=0;
  assert.deepEqual(sourcePaths(names.join('\n')),names);
  for(const name of names){
    let dir=root;
    for(const segment of name.split('/').slice(0,-1)){
      dir=join(dir,segment);
      if(directories.has(dir))continue;
      assert((await lstat(dir)).isDirectory(),'Expected a regular directory for '+name);
      directories.add(dir);
    }
    const path=join(root,name);
    const stat=await lstat(path);
    assert(stat.isFile()&&stat.size>0&&stat.size<=2*1024*1024,'Unexpected source entry '+name);
    bytes+=stat.size;
    assert(bytes<=32*1024*1024,'Unexpected source volume');
    const data=await readRegular(path);
    assert.equal(data.length,stat.size);
    if(screenshot.test(name)){
      assert(data.subarray(0,16).equals(Buffer.from('89504e470d0a1a0a0000000d49484452','hex'))&&
        data.subarray(-12).equals(Buffer.from('0000000049454e44ae426082','hex')),'Expected PNG in '+name);
    }else{
      assert(!data.includes(0),'Expected text in '+name);
      new TextDecoder('utf-8',{fatal:true}).decode(data);
    }
    files.set(name,data);
  }
  return files;
}

export function verifySourceInventory(files:ReadonlyMap<string,Buffer>,expected:Buffer){
  assert.equal(expected.toString('utf8').replaceAll('\r\n','\n')===inventory(files),true,
    'The files differ from SOURCE-SHA256.txt. Check the original extraction and local edits.');
}

async function sourceEdition(check:boolean){
  const manifest=(await collectSources(project,[list])).get(list);
  assert(manifest);
  const names=sourcePaths(manifest.toString('utf8'));
  for(const key of [...rootFiles,list,'scripts/release/source.ts','scripts/release/library.json'])assert(names.includes(key));
  const files=await collectSources(project,names);
  assert(files.get(list)?.equals(manifest),'Source list changed during packaging');
  const metadata=files.get('package.json');
  assert(metadata);
  const pkg=JSON.parse(metadata.toString('utf8'));
  assert(pkg.name==='encyclopedia-microsoftica'&&pkg.version===edition.version&&pkg.private===true);
  const bytes=[...files.values()].reduce((sum,data)=>sum+data.length,0);
  if(check){
    verifySourceInventory(files,await readRegular(join(project,sums)));
    console.log(JSON.stringify({verified:files.size,bytes}));
    return;
  }
  files.set(sums,Buffer.from(inventory(files)));
  const base='Microsoftica-Source-'+edition.version;
  const zip=archive(base,files,edition.generatedAt);
  const folder=join(project,'releases');
  await mkdir(folder,{recursive:true});
  assert((await lstat(folder)).isDirectory());
  const file=base+'.zip';
  const sha256=await publishCopy(join(folder,file),zip);
  console.log(JSON.stringify({file,files:files.size,bytes:zip.length,sha256}));
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  assert(process.argv.length===2||process.argv.length===3&&process.argv[2]==='--check','Expected no options or --check');
  await sourceEdition(process.argv[2]==='--check');
}
