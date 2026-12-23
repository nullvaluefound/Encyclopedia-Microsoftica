import {strict as assert} from 'node:assert';
import {lstat,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {publishCopy,readRegular} from './archive.ts';
import {hash} from './static-assets.ts';
import edition from './library.json' with {type:'json'};

export const media=Object.entries(edition.downloads).filter(([name])=>/\.(?:png|mp4|vtt)$/.test(name));

async function present(file:string){
  try{
    const stat=await lstat(file);
    assert(stat.isFile(),'Expected a regular file at '+file);
    return true;
  }catch(error){
    if((error as NodeJS.ErrnoException).code==='ENOENT')return false;
    throw error;
  }
}

// Only the media are external build inputs. Never import executables, HTML,
// unrelated files, progress or observations from an extracted library.
export async function restoreMedia(source:string,destination:string,entries:readonly [string,string][]=media){
  assert(entries.length>0,'No media in the release manifest');
  assert((await lstat(source)).isDirectory(),'Use the extracted folder containing Start here.html');
  await mkdir(destination,{recursive:true});
  assert((await lstat(destination)).isDirectory(),'Expected a local releases directory');
  const batch=new Map<string,Buffer>();
  let total=0;
  for(const [name,digest] of entries){
    assert(/^Microsoftica-Atlas-[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9-]+)?\.(?:png|mp4|vtt)$/.test(name),'Unexpected media name '+name);
    const input=join(source,name);
    const stat=await lstat(input);
    assert(stat.isFile()&&stat.size>0&&stat.size<=64*1024*1024,'Invalid media file '+name);
    total+=stat.size;
    assert(total<=128*1024*1024,'Unexpected media volume');
    const data=await readRegular(input);
    assert.equal(hash(data),digest,'Source differs from the release manifest for '+name);
    const output=join(destination,name);
    if(await present(output)){
      assert.equal(hash(await readRegular(output)),digest,'Keep the existing file separate before restoring '+name);
    }else batch.set(name,data);
  }
  // Verify every input and check all conflicts before writing the first copy.
  // publishCopy uses exclusive creation and re-reads each published file.
  for(const [name,data] of batch)await publishCopy(join(destination,name),data);
  return {verified:entries.length,bytes:total,copied:batch.size};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv.length!==3)throw Error('Supply the extracted library folder containing Start here.html');
  const result=await restoreMedia(resolve(process.argv[2]),resolve(import.meta.dirname,'../../releases'));
  console.log(result.verified,'media verified,',result.copied,'copied,',result.bytes,'bytes');
}
