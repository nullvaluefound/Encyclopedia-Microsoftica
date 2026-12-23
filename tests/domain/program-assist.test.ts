import {describe,expect,it} from 'vitest';
import {windowsCatalog} from '../../src/adapters/content/catalog-data.ts';
import {CatalogSchema,labLanguages} from '../../src/domain/content/catalog-schema.ts';
import {listing,statement} from '../../src/domain/simulation/program.ts';
import {lineForm,placeCall,previewCall,previewNote,programRows,suggestions} from '../../src/application/program-assist.ts';

const {programs}=CatalogSchema.parse(windowsCatalog);
const find=(id:string)=>{
  const program=programs.find(item=>item.id===id);
  if(!program)throw Error('Missing program');
  return program;
};

describe('Call assistant',()=>{
  it('completes only known prefixes to the published statement and selects its first argument in every language',()=>{
    for(const p of programs)for(const language of labLanguages)for(const call of p.calls){
      const prefix=call.name.slice(0,Math.max(2,call.name.length-1)).toLowerCase();
      const code=statement(call,language);
      const s=suggestions(p,language,code+'\n  '+prefix+'\n'+code,2);
      const item=s.find(i=>i.call.op===call.op);
      if(!item)throw Error('Missing suggestion '+call.op+' '+language);
      const {selection,proposal}=item;
      expect(proposal.text).toBe(code+'\n  '+code+'\n'+code);
      expect(selection.line).toBe(2);
      const field=call.fields[0];
      if(field)expect(proposal.text.slice(selection.start,selection.end)).toBe(String(field.value));
      else expect(selection.start).toBe(2*code.length+3);
      expect(suggestions(p,language,code,1)).toHaveLength(0);
      expect(suggestions(p,language,call.name+'(',1).some(c=>c.call.op===call.op)).toBe(true);
      expect(suggestions(p,language,code.slice(0,-1)+' private',1)).toHaveLength(0);
    }
  });
  it('offers distinct choices for a shared method and never overwrites a whole or oversized line',()=>{
    const p=find('windows');
    const call=p.calls[0];
    if(!call)throw new Error('Expected a window call');
    const first=statement(call,'python');
    expect(suggestions(find('events'),'python','SetE',1).map(i=>i.call.op)).toEqual(['signalManual','signalAuto']);
    for(const s of ['private text','R','Ｒｅａｄ','ReadF\u0000','ReadFile(file, 9','ReadFile();',first,first+' extra',' '.repeat(16381)+'Re']){
      expect(suggestions(p,'python',s,1)).toHaveLength(0);
    }
    expect(suggestions(p,'python',(first+'\n').repeat(16)+'Re',17)).toHaveLength(0);
    expect(suggestions(p,'python','\n'.repeat(48)+'Se',49)).toHaveLength(0);
  });
  it('loads the exact literals for all recognized forms without relying on a method name match',()=>{
    for(const program of programs)for(const language of labLanguages)for(const call of program.calls){
      const values=call.fields.map(field=>field.max);
      const result=lineForm(program,language,'  '+statement(call,language,values)+'  ',program.calls.at(-1)??call);
      expect(result.call).toBe(call);
      expect(result.values).toEqual(values);
    }
  });
  it('recognizes a unique incomplete name and keeps the palette choice on an ambiguous prefix',()=>{
    const p=find('windows');
    const fallback=p.calls[0];
    if(!fallback)throw Error('Missing form');
    expect(lineForm(p,'python','  ReadFi',fallback).call.name).toBe('ReadFile');
    expect(lineForm(p,'python','kernel32.',fallback).call).toBe(fallback);
    expect(lineForm(p,'python','unrelated',fallback).call).toBe(fallback);
  });
  it('uses the same insertion rules as the palette and retains indentation',()=>{
    const body='  a\n\tb\n  ';
    expect(placeCall(body,2,'before','c')).toEqual({line:2,text:'  a\n\tc\n\tb\n  '});
    expect(placeCall(body,2,'replace','c')).toEqual({line:2,text:'  a\n\tc\n  '});
    expect(placeCall(body,1,'append','c')).toEqual({line:3,text:'  a\n\tb\n  c'});
    expect(placeCall('',1,'append','c')).toEqual({line:1,text:'c'});
    expect(placeCall('a',1,'append','b')).toEqual({line:2,text:'a\nb'});
  });
  it('previews semantic stops before, at and after the proposed line and parses every line first',()=>{
    const p=find('http-read');
    const first=listing(p,'python',p.starter);
    const read=p.calls.find(call=>call.op==='readReply');
    const end=p.calls.find(call=>call.op==='endReply');
    if(!read||!end)throw Error('Missing calls');
    const append=previewCall(p,'python',first,1,'append',read,[5]);
    expect(append.frame).toMatchObject({kind:'partial',answer:'TRUE · 3 bytes · NOT'});
    const closed=previewCall(p,'python',first,1,'before',end,[]);
    if(!closed.frame)throw Error('Missing preview');
    expect(previewNote(closed.frame,closed.ending)).toContain('Later stop on line 2');
    expect(previewCall(p,'python',first,1,'before',read,[4]).frame?.kind).toBe('stopped');
    expect(previewCall(p,'python',first+'\n'+statement(end,'python')+'\n'+statement(read,'python'),1,'append',read,[4]).frame).toBeUndefined();
    expect(previewCall(p,'python',first+'\ninvalid',1,'append',read,[4]).result.ok).toBe(false);
    expect(previewCall(p,'python',first+'\ninvalid',3,'replace',read,[4]).result.ok).toBe(true);
    expect(previewCall(p,'python','\n'.repeat(47)+statement(end,'python'),1,'before',read,[4]).result.ok).toBe(false);
  });
  it('searches published names and descriptions only, never a learner’s text',()=>{
    const p=find('http-read');
    const drafts={windows:{text:'private text',language:'python' as const},'http-read':{
      text:listing(p,'rust',p.starter),language:'rust' as const,
    }};
    const done={'workflow.windows':true as const};
    const rows=(query:string,filter:Parameters<typeof programRows>[4])=>programRows(programs,done,drafts,query,filter).map(r=>r.program.id);
    expect(rows('pRivaTe TeXt','all')).toEqual([]);
    expect(rows('  WinHttpReadData  byte','all')).toEqual(['http-read']);
    expect(rows('','drafts')).toEqual(['windows']);
    expect(rows('','complete')).toEqual(['windows']);
    expect(rows('','unfinished')).not.toContain('windows');
  });
});
