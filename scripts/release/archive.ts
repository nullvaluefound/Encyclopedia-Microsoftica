import {strict as assert} from 'node:assert';
import {lstat,readFile,writeFile} from 'node:fs/promises';
import {crc32,deflateRawSync} from 'node:zlib';
import {hash} from './static-assets.ts';

// Small, reproducible ZIP32 for project-owned release files. No directory
// scanning, timestamps from the file system, absolute paths or extra fields.
export function archive(folder:string,entries:ReadonlyMap<string,Buffer>,builtAt:string){
  const bodies:Buffer[]=[],directory:Buffer[]=[];
  const stamp=new Date(builtAt);
  const year=stamp.getUTCFullYear();
  assert(year>=1980&&year<2108);
  const date=(year-1980)*512+(stamp.getUTCMonth()+1)*32+stamp.getUTCDate();
  const time=stamp.getUTCHours()*2048+stamp.getUTCMinutes()*32+Math.floor(stamp.getUTCSeconds()/2);
  const paths=new Set<string>(),parents=new Set<string>();
  assert(/^[A-Za-z][A-Za-z0-9.\-]*[A-Za-z0-9]$/.test(folder));
  assert(entries.size>0&&entries.size<65535);
  let offset=0;
  for(const key of [...entries.keys()].sort()){
    const path=folder+'/'+key;
    const parts=path.toLowerCase().split('/');
    let parent='';
    for(const [i,segment] of parts.entries()){
      assert(/^[a-z0-9._-][a-z0-9 ._@+-]*$/.test(segment)&&!/[ .]$/.test(segment)
        &&!/^(con|aux|prn|nul|com\d|lpt\d)(?:\.|$)/.test(segment),'Unexpected path '+key);
      parent+=(i?'/':'')+segment;
      assert(!paths.has(parent),'Duplicate or conflicting path '+key);
      if(i<parts.length-1)parents.add(parent);
      else {
        assert(!parents.has(parent),'Conflicting directory '+key);
        paths.add(parent);
      }
    }
    const name=Buffer.from(path);
    const source=entries.get(key);
    assert(source&&source.length<0xffffffff&&name.length<65535);
    const deflated=/\.(?:zip|png|mp4|pdf|woff2)$/.test(key)?source:deflateRawSync(source,{level:9});
    const payload=deflated.length<source.length?deflated:source;
    const header=Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50,0);
    header.writeUInt16LE(20,4);
    header.writeUInt16LE(0x0800,6); // UTF-8
    header.writeUInt16LE(payload===source?0:8,8);
    header.writeUInt16LE(time,10);
    header.writeUInt16LE(date,12);
    header.writeUInt32LE(crc32(source),14);
    header.writeUInt32LE(payload.length,18);
    header.writeUInt32LE(source.length,22);
    header.writeUInt16LE(name.length,26);
    bodies.push(header,name,payload);
    const item=Buffer.alloc(46);
    item.writeUInt32LE(0x02014b50,0);
    item.writeUInt16LE(20,4);
    header.copy(item,6,4);
    item.writeUInt32LE(offset,42);
    directory.push(item,name);
    offset+=header.length+name.length+payload.length;
    assert(offset<0xffffffff);
  }
  const central=Buffer.concat(directory);
  assert(offset+central.length+22<0xffffffff);
  const end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.size,8);
  end.writeUInt16LE(entries.size,10);
  end.writeUInt32LE(central.length,12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...bodies,central,end]);
}

export function inventory(entries:ReadonlyMap<string,Buffer>){
  return [...entries.keys()].sort().map(key=>{
    const data=entries.get(key);
    assert(data&&!/[\r\n\\]/.test(key));
    return hash(data)+'  '+key+'\n';
  }).join('');
}

export async function readRegular(path:string){
  assert((await lstat(path)).isFile(),'Expected a regular file');
  return readFile(path);
}

export async function publishCopy(file:string,data:Buffer){
  const digest=hash(data);
  try{await writeFile(file,data,{flag:'wx'});}
  catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  assert.equal(hash(await readRegular(file)),digest,'Preserve the earlier release separately before updating '+file);
  return digest;
}
