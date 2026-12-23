import {expect,it} from 'vitest';
import {catalogIdentity,windowsCatalog} from '../../src/adapters/content/windows.ts';
import {labLanguages,type Instruction,type Program,type WindowsCatalog} from '../../src/domain/content/catalog-schema.ts';
import {listing,runProgram} from '../../src/domain/simulation/program.ts';
import {drawings,moveCursor,nearestPoint,origin,penInstruction,penTranslation,putPenCall} from '../../src/application/pen-board.ts';

const item=(windowsCatalog as WindowsCatalog).programs.find(p=>p.model==='pen');
if(!item)throw Error('Missing GDI pen');
const program:Program=item;
const digest=catalogIdentity.digest;

it('mouse and touch positions match every point at eight display sizes',()=>{
  for(const size of [231,252,272.75,296,303,340.5,363,404]){
    for(let y=0;y<=8;y++)for(let x=0;x<=8;x++){
      const cursor=nearestPoint((x+.5)*size/9,(y+.5)*size/9,size,size);
      expect(cursor).toEqual({x,y});
    }
    expect(nearestPoint(0,0,size,size)).toEqual(origin);
    expect(nearestPoint(size,size,size,size)).toEqual({x:8,y:8});
    for(const n of [-1,size+1,NaN,Infinity]){
      expect(nearestPoint(n,0,size,size)).toBeUndefined();
      expect(nearestPoint(0,n,size,size)).toBeUndefined();
    }
  }
  expect(nearestPoint(0,0,0,0)).toBeUndefined();
});

it('arrows and edge keys stay within the nine by nine grid',()=>{
  for(let y=0;y<=8;y++)for(let x=0;x<=8;x++){
    const p={x,y};
    expect(moveCursor(p,'ArrowLeft')).toEqual({x:Math.max(0,x-1),y});
    expect(moveCursor(p,'ArrowRight')).toEqual({x:Math.min(8,x+1),y});
    expect(moveCursor(p,'ArrowUp')).toEqual({x,y:Math.max(0,y-1)});
    expect(moveCursor(p,'ArrowDown')).toEqual({x,y:Math.min(8,y+1)});
    expect(moveCursor(p,'Home')).toEqual({x:0,y});
    expect(moveCursor(p,'End')).toEqual({x:8,y});
    expect(moveCursor(p,'Tab')).toBeUndefined();
  }
});

it('maps the coordinates of every first and second call to the actual syntax and GDI model',()=>{
  for(const lang of labLanguages){
    for(let y=0;y<=8;y++)for(let x=0;x<=8;x++){
      const p={x,y},q={x:8-x,y:8-y};
      let source='';
      for(const step of [penInstruction('move',p),penInstruction('line',q),penInstruction('position',q)]){
        const result=putPenCall(program,lang,source,step);
        if('problem' in result)throw Error(result.problem);
        source=result.text;
      }
      const run=runProgram(program,lang,source,digest);
      if(!run.ok)throw Error(run.error.message);
      expect(run.timeline[0]?.after.drawing).toEqual([]);
      expect(run.timeline[1]?.after.drawing).toEqual([{from:p,to:q}]);
      expect(run.timeline[2]?.after.pen).toEqual(q);
      expect(run.timeline[2]?.after.drawing).toEqual(run.timeline[1]?.after.drawing);
      expect(run.won).toBe(false);
    }
  }
});

it('rewrites a single point while preserving adjacent calls, whitespace and blank lines',()=>{
  for(const lang of labLanguages){
    const start=listing(program,lang,program.solution);
    const before=' \n  '+start.split('\n').join('  \n\n  ')+'  \n';
    const result=putPenCall(program,lang,before,penInstruction('line',{x:4,y:7}),1);
    if('problem' in result)throw Error(result.problem);
    expect(result.text).toBe(before.replace('4, 1','4, 7'));
    expect(result.at).toBe(1);
    const first=runProgram(program,lang,before,digest);
    const flat=runProgram(program,lang,result.text,digest);
    expect(first.ok&&first.won).toBe(true);
    expect(flat.ok&&flat.won).toBe(false);
    const restore=putPenCall(program,lang,result.text,penInstruction('line',{x:4,y:1}),1);
    expect(restore).toEqual({text:before,at:1});
  }
});

it('supports every drawing, language pair and boundary without changing unknown code',()=>{
  const full=Array.from({length:16},(_,i)=>penInstruction('move',{x:i%9,y:i%9}));
  for(const calls of [...drawings.map(d=>d.calls),program.starter,program.solution,full]){
    for(const from of labLanguages){
      const initial=listing(program,from,calls);
      const first=runProgram(program,from,initial,digest);
      if(!first.ok)throw Error(first.error.message);
      expect(first.ir.commands).toEqual(calls);
      for(const to of labLanguages){
        const value=penTranslation(program,to,first.ir.commands);
        if(!value)throw Error(to);
        const next=runProgram(program,to,value,digest);
        if(!next.ok)throw Error(next.error.message);
        expect(next.ir).toEqual(first.ir);
        expect(next.won).toBe(first.won);
        expect(next.timeline.map(f=>[f.after.pen,f.after.drawing])).toEqual(first.timeline.map(f=>[f.after.pen,f.after.drawing]));
      }
    }
  }
  const line=penInstruction('line',origin);
  for(const language of labLanguages){
    for(const text of [listing(program,language,full),'example.invalid()', '\n'.repeat(48), ' '.repeat(16384)]){
      expect(putPenCall(program,language,text,line)).toHaveProperty('problem');
    }
    for(const step of [{op:'line',args:[9,1]},{op:'line',args:[1,2.5]},{op:'position',args:[1]}] satisfies Instruction[]){
      expect(putPenCall(program,language,'',step)).toHaveProperty('problem');
    }
    expect(putPenCall(program,language,'',line,0)).toHaveProperty('problem');
    const replace=putPenCall(program,language,listing(program,language,full),line,15);
    expect(replace).toHaveProperty('at',15);
  }
});
