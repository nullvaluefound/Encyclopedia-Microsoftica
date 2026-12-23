import {mkdtemp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach,expect,it} from 'vitest';
import {media,restoreMedia} from '../../scripts/release/restore-media.ts';
import {hash} from '../../scripts/release/static-assets.ts';
import {archive,inventory} from '../../scripts/release/archive.ts';

const fixtureDirs:string[]=[];
const screen='Microsoftica-Atlas-1.0.0.png';
const captions='Microsoftica-Atlas-1.0.0-Tour.vtt';
const files:[string,string][]=[[screen,hash('frame')],[captions,hash('captions')]];
async function fixture(){
  const folder=await mkdtemp(join(tmpdir(),'microsoftica-media-'));
  fixtureDirs.push(folder);
  const from=join(folder,'library'),to=join(folder,'releases');
  await mkdir(from);
  await writeFile(join(from,screen),'frame');
  await writeFile(join(from,captions),'captions');
  await writeFile(join(from,'unrelated.json'),'private');
  return {from,to};
}
afterEach(async()=>{
  for(const folder of fixtureDirs.splice(0))await rm(folder,{recursive:true,force:true});
});

it('restores only the checksummed teaching media and reuses an exact copy',async()=>{
  expect(media).toHaveLength(122);
  expect(media.every(([name])=>/\.(png|mp4|vtt)$/.test(name))).toBe(true);
  const {from,to}=await fixture();
  expect(await restoreMedia(from,to,files)).toEqual({verified:2,copied:2,bytes:13});
  expect(await restoreMedia(from,to,files)).toEqual({verified:2,copied:0,bytes:13});
  expect((await readdir(to)).sort()).toEqual([screen,captions].sort());
});

it('preserves local changes and avoids partial imports when an input is missing or wrong',async()=>{
  const {from,to}=await fixture();
  const bad='Microsoftica-Atlas-1.0.0-missing.mp4';
  await expect(restoreMedia(from,to,[...files,[bad,hash('missing')]])).rejects.toThrow('ENOENT');
  await expect(restoreMedia(from,to,[[screen,hash('wrong')]])).rejects.toThrow('Source differs');
  for(const path of ['../'+screen,screen+'.html','Microsoftica-Atlas-1.0.0/a.png']){
    await expect(restoreMedia(from,to,[[path,hash('frame')]])).rejects.toThrow('Unexpected media');
  }
  expect(await readdir(to)).toEqual([]);
  await writeFile(join(to,captions),'edited captions');
  await expect(restoreMedia(from,to,files)).rejects.toThrow('Keep the existing file separate');
  expect(await readdir(to)).toEqual([captions]);
  expect(await readFile(join(to,captions),'utf8')).toBe('edited captions');
});

it('produces stable archives and rejects names that would conflict after extraction on Windows',()=>{
  const build=(keys:string[])=>{
    const entries=new Map(keys.map(k=>[k,Buffer.from(k)]));
    entries.set('SHA256SUMS.txt',Buffer.from(inventory(entries)));
    return archive('Microsoftica',entries,'2026-12-22T10:03:40.337Z');
  };
  const ok=['Example.txt','images/a.png','Start here.html'];
  expect(build(ok)).toEqual(build([...ok].reverse()));
  for(const keys of [['../file'],['folder/../x'],['file.'],['aux.txt'],['C:/example'],['A','a'],['A','a/b'],['a/b','A']]){
    expect(()=>build(keys)).toThrow();
  }
});
