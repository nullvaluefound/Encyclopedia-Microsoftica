import {describe,expect,it} from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { atlasFor, createAtlas } from '../../src/domain/atlas.ts';
import { articleLookup } from '../../src/domain/article-lookup.ts';
import { callGuide } from '../../src/domain/reference.ts';

if(staticContentManifest.status!=='ready')throw new Error('Reviewed file-open pack unavailable');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const first=(q:string)=>articleLookup(root,q)[0];

describe('looking up a published phrase without navigating',()=>{
  it('routes every article entry to its actual source, owning map and call position',()=>{
    const seen=new Set<string>();
    for(const slice of root.directory.slices.values()){
      const path=atlasFor(root,slice.id);
      const entries=articleLookup(path,'');
      const guide=callGuide(path);
      expect(entries.every(hit=>hit.local&&hit.topic===slice.id)).toBe(true);
      expect(entries.filter(hit=>hit.item.kind==='Component')).toHaveLength(path.nodes.length);
      expect(entries.filter(hit=>hit.item.kind==='Term')).toHaveLength(path.records.glossaryTerms.length);
      expect(entries.filter(hit=>hit.item.kind==='Parameter')).toHaveLength(guide?.args.length??0);
      expect(entries.filter(hit=>hit.item.kind==='Call').map(hit=>hit.item.title)).toEqual([path.call]);
      expect(entries.filter(hit=>hit.item.kind==='Passage')).toHaveLength(1);
      for(const {item} of entries){
        seen.add(item.key);
        expect(path.indexed.get(item.component)?.kind).toBe('component');
        expect(item.evidence.sourceIds.length).toBeGreaterThan(0);
        expect(item.evidence.sourceIds.every(id=>path.get(id)?.kind==='source')).toBe(true);
        if(item.part)expect(item.title).toBe(guide?.args[item.part-1]?.name);
        if(item.kind==='Passage'){
          expect(item.excerpts?.every(row=>row.text&&row.evidence.sourceIds.length)).toBe(true);
          const events=item.excerpts?.filter(p=>p.step!==undefined);
          expect(events?.map(p=>p.text)).toEqual(path.events.map(e=>e.summary));
          expect(events?.map(p=>p.evidence.sourceIds)).toEqual(path.events.map(e=>e.sourceIds));
        }
      }
    }
    expect(seen.size).toBeGreaterThan(4900);
  });

  it('ranks by name, local role and kind, with aliases for prose and technical spelling',()=>{
    for(const [query,title] of [
      ['.NET','Application runtimes'],['WIN32','Win32 API'],['  system‑call!','System call'],
      ['file cursor','hFile'],['buffer','lpBuffer'],['byte count','lpNumberOfBytesRead'],
      [' ReadFile() ','ReadFile'],['NTDLL','NTDLL.DLL'],['Windows API','Win32 API'],
    ]){
      expect(first(query??'')?.item.title,query).toBe(title);
    }
    expect(first('ReadFile')?.item.kind).toBe('Call');
    expect(first('ReadFile')?.local).toBe(true);
    expect(articleLookup(root,'byte_offset','Term')[0]?.item.title).toBe('Page offset');
    expect(first('CanUseDocument')?.item.helper).toBe(true);
    expect(first('a request packet')?.excerpt?.step).toBe(3);
    expect(articleLookup(root,'CanUseDocument','Call',true)).toEqual([]);
    expect(articleLookup(root,'ReadFile','Term')[0]?.topic).toBe('workflow.file-open');
    expect(articleLookup(root,'readfile nNumberOfBytesToRead','Parameter')[0]?.item.part).toBe(3);
    expect(articleLookup(root,'Qzx9487')).toEqual([]);
    expect(articleLookup(root,'[.*]')).toEqual([]);
  });

  it('keeps distinct uses of a shared API and changes local priority with the active article',()=>{
    const file=atlasFor(root,'workflow.file-open');
    const results=articleLookup(file,'CreateFileW','Call');
    expect(results.filter(r=>r.item.title==='CreateFileW').length).toBeGreaterThanOrEqual(2);
    expect(results[0]?.topic).toBe('workflow.file-open');
    expect(articleLookup(file,'ReadFile')[0]?.item.kind).toBe('Term');
    expect(first('ReadFile')?.item.kind).toBe('Call');
  });
});
