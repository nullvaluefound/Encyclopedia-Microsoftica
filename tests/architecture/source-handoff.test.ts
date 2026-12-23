import {mkdtemp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {join,relative,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {expect,it} from 'vitest';
import {inventory} from '../../scripts/release/archive.ts';
import {collectSources,sourcePaths,verifySourceInventory} from '../../scripts/release/source.ts';

it('rejects unsafe, ambiguous, generated and out-of-scope source names',()=>{
  expect(sourcePaths('README.md\r\nsrc/main.tsx\r\n')).toEqual(['README.md','src/main.tsx']);
  for(const entry of ['','src/../docs/data.md','src\\file.ts','/src/file.ts','docs/dump.dmp','src/.env','private/notes.json',
    'docs/photo.png','docs/screenshots/hidden.jpg','_bmad-output/implementation-artifacts/pilot-protocol.md',
    'src/generated/x.ts','docs/reference/picture.svg','private.md','src/.files/data.ts','releases/app.html',
    'src/node_modules/a/x.js','tests/playwright-report/data.json','src/a.ts\nsrc/a.ts','src/a.ts\nsrc/A.ts','src/b.ts\nsrc/a.ts']){
    expect(()=>sourcePaths(entry)).toThrow();
  }
});

it('collects just the listed text and detects changes and missing files before reuse',async()=>{
  const root=await mkdtemp(join(tmpdir(),'microsoftica-source-'));
  try{
    await mkdir(join(root,'src'));
    await mkdir(join(root,'docs/screenshots'),{recursive:true});
    await writeFile(join(root,'docs/screenshots','test.png'),'private draft');
    await expect(collectSources(root,['docs/screenshots/test.png'])).rejects.toThrow('Expected PNG');
    await writeFile(join(root,'src','retained.ts'),'export const label = "atlas";');
    await writeFile(join(root,'src','unlisted.ts'),'draft');
    await writeFile(join(root,'backup.json'),'private');
    const names=['src/retained.ts'];
    const snapshot=await collectSources(root,names);
    expect([...snapshot.keys()]).toEqual(names);
    const original=Buffer.from(inventory(snapshot));
    verifySourceInventory(snapshot,original);
    await writeFile(join(root,'src','retained.ts'),'updated');
    const changed=await collectSources(root,names);
    expect(()=>verifySourceInventory(changed,original)).toThrow('differ');
    await writeFile(join(root,'src','retained.ts'),Buffer.of(0));
    await expect(collectSources(root,names)).rejects.toThrow('Expected text');
    await expect(collectSources(root,['src/missing.ts'])).rejects.toThrow('ENOENT');
    await expect(collectSources(root,['src/retained.ts/file.ts'])).rejects.toThrow();
  }finally{
    await rm(root,{recursive:true,force:true});
  }
});

it('keeps the release list synchronized with application, examples and test files',async()=>{
  const root=resolve(import.meta.dirname,'../..');
  const listed=sourcePaths(await readFile(join(root,'scripts/release/source-files.txt'),'utf8'));
  const dirs=['config','content','public','scripts','src','tests'];
  const tracked=listed.filter(name=>dirs.includes(name.split('/')[0]));
  const actual:string[]=[];
  for(const dir of dirs){
    for(const item of await readdir(join(root,dir),{recursive:true,withFileTypes:true})){
      const local=relative(root,join(item.parentPath,item.name)).replaceAll('\\','/');
      if(local.startsWith('src/generated/'))continue;
      if(item.isFile())actual.push(local);
    }
  }
  expect(actual.sort()).toEqual(tracked);
});
