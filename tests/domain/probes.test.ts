import {describe, expect, it} from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { windowsCatalog } from '../../src/adapters/content/windows.ts';
import { createDirectory } from '../../src/domain/content/catalog.ts';
import { CatalogSchema } from '../../src/domain/content/catalog-schema.ts';
import { illustrationIssue } from '../../src/domain/illustration.ts';
import { recoveryAction } from '../../src/domain/setup-model.ts';
import { ranges, sparseRanges, fileLength, queues, snapshots } from '../../src/domain/storage-model.ts';
import { filteredRecords, wiring, addressBytes } from '../../src/domain/fabric-model.ts';
import { obligation, rights } from '../../src/domain/bridge-model.ts';
import { feedback, graphicsTier, messageQueue, outputFlag } from '../../src/domain/desktop-model.ts';
import { textUnits, localTime, normalizedText, numberExample } from '../../src/domain/text-model.ts';
import { clockUnits } from '../../src/domain/system-model.ts';
import { ownership, callbackQueue, dpcEvent } from '../../src/domain/work-model.ts';

if(staticContentManifest.status!=='ready')throw new Error('No file-open pack');
const manifest=staticContentManifest.manifest;
const ids=[0,1,2] as const;
const catalog=CatalogSchema.parse(windowsCatalog);

describe('Model coverage',()=>{
  it('provides a calculated or explorable picture for every preset',()=>{
    for(const {id,lab} of catalog.chapters)for(const [i,o] of lab.options.entries()){
      const context=id+' · '+o.label;
      expect(!!lab.calculation,context).toBe(!o.illustration);
      expect(!!o.diagram,context).toBe(!!o.illustration);
      if(!o.illustration)continue;
      expect(illustrationIssue(o.illustration,o.output),context).toBeUndefined();
      if('chosen' in o.illustration)expect(o.illustration.chosen,context).toBe(i);
    }
  });
  it('rejects a missing diagram or the interactive state of a different option',()=>{
    const changed=structuredClone(catalog);
    const option=changed.chapters.find(c=>c.id==='metadata')?.lab.options[0];
    if(option?.illustration?.kind!=='storage')throw new Error('Missing metadata example');
    option.illustration.chosen=1;
    expect(()=>createDirectory(manifest,changed)).toThrow(/selected example/);
    delete option.illustration;
    expect(()=>createDirectory(manifest,changed)).toThrow(/interactive illustration/);
  });
});

describe('Interactive inspections',()=>{
  it('compares clock units, including a previous-day date and multi-unit characters',()=>{
    for(const hz of [1_000_000,10_000_000,25_000_000]){
      const sample=clockUnits(hz);
      expect(sample.ms*1000).toBeCloseTo(sample.us);
      expect(sample.seconds*hz).toBeCloseTo(sample.ticks);
    }
    expect(localTime(0)).toMatchObject({day:'31 Dec 2024',time:'19:30'});
    expect(localTime(2)).toMatchObject({day:'1 Jan 2025',time:'06:00'});
    expect(normalizedText(true).value.normalize('NFC')).toBe(normalizedText(false).value);
    expect(normalizedText(true).codes.length).toBe(2);
    expect(textUnits(true,2)).toMatchObject({units:3,first:1,bytes:6});
    for(const i of ids)expect(numberExample(i).capacity).toBe(numberExample(i).preview.length+1);
  });
  it('preserves lock ownership and keeps each callback in exactly one state',()=>{
    for(const kind of ['mutex','section'] as const)for(const i of ids){
      const {before,after,allowed}=ownership(kind,i);
      expect(after.depth===0).toBe(after.owner==='Free');
      if(!allowed)expect(after).toEqual(before);
    }
    for(const immediate of [true,false])for(const later of [true,false]){
      const {now,next,queued}=callbackQueue(immediate,later);
      expect(now+next+queued).toBe(1);
      expect(queued).toBe(Number(!immediate&&!later));
    }
    expect(dpcEvent(1,true).added).toBe(false);
    expect(dpcEvent(2,true).added).toBe(true);
  });
  it('separates a copied message, its queued original and dispatch',()=>{
    for(const remove of [false,true])for(const stage of ids){
      const q=messageQueue(remove,stage);
      expect(q.copied).toBe(stage!==0);
      expect(q.queued).toBe(!remove||stage===0);
      expect(q.dispatched).toBe(stage===2);
    }
    expect(ids.map(i=>outputFlag(i).value)).toEqual([1,2,0]);
    expect(ids.map(i=>feedback(i,false))).toEqual(['COPY','NONE','NONE']);
    for(const i of ids)expect(ids.map(j=>graphicsTier(i,j).available).filter(Boolean)).toHaveLength(i+1);
  });
  it('never releases the original COM obligation or grants a partial request',()=>{
    for(const kind of ['contract','apartment'] as const)for(const i of ids){
      const [before,during,after]=ids.map(stage=>obligation(kind,i,stage));
      expect(before?.total).toBe(1);
      expect(during?.total).toBe(during?.successful?2:1);
      expect(after?.total).toBe(1);
      expect(after?.balanced).toBe(after?.successful);
    }
    for(const i of ids)for(let allow=0;allow<4;allow++){
      const {ok,obtained,wanted,granted,missing,request}=rights(i,allow);
      expect(granted+missing).toBe(request);
      expect(ok).toBe(obtained===wanted);
      expect(ok).toBe((request|allow)===allow);
    }
  });
  it('keeps cached families and virtual attachments independent',()=>{
    expect(ids.map(i=>filteredRecords(i).filter(Boolean).length)).toEqual([2,1,1]);
    expect(ids.map(i=>wiring(i).filter(Boolean).length)).toEqual([2,3,4]);
    expect(addressBytes(1)).toEqual(['C0','00','02',undefined]);
    expect(addressBytes(2).join('')).toBe('C6336408');
  });
  it('measures every four-range layout without changing its logical size',()=>{
    for(let i=0;i<16;i++){
      const data=Array.from({length:4},(_,bit)=>!!(i&(1<<bit)));
      const {gaps,physical,logical}=sparseRanges(data);
      expect(logical).toBe(16);
      expect(gaps*4+physical).toBe(16);
      expect(physical).toBe(4*i.toString(2).replaceAll('0','').length);
    }
    expect(ranges.map(row=>sparseRanges(row).physical)).toEqual([4,8,0]);
    expect(ids.map(fileLength)).toEqual([2048,4294967303,null]);
    expect(snapshots[2].before).toHaveLength(2);
    expect(snapshots[2].later).toHaveLength(1);
  });
  it('keeps delivery separate from completion and honors recovery cancellation',()=>{
    for(const {waiting,delivered} of queues){
      expect(new Set([...waiting,...delivered]).size).toBe(waiting.length+delivered.length);
    }
    expect(recoveryAction(1,false)).toBe('continue');
    expect(recoveryAction(3,false)).toBe('report success');
    expect(recoveryAction(1,true)).toBe('stop');
  });
});
