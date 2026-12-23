import {describe,expect,it} from 'vitest';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {CatalogSchema,labLanguages,type Program,type Instruction} from '../../src/domain/content/catalog-schema.ts';
import {listing,runProgram,statement} from '../../src/domain/simulation/program.ts';
import {clientPoint,ready,surfaceText,visibleSnapshot,windowSteps,
  type Gesture,type Policy} from '../../src/domain/simulation/window-loop.ts';

const data=CatalogSchema.parse(windowsCatalog);
const program=data.programs.find(p=>p.id==='windows-ui') as Program;
const policy={translate:true,invalidate:true};
const click:Gesture={kind:'click',point:{x:4,y:8}};
const letter:Gesture={kind:'key',letter:'b'};
function trace(input:Gesture,from=ready,options:Policy=policy){
  const rows=windowSteps(from,input,options);
  const end=rows.at(-1);
  if(!end)throw Error('Empty event');
  return {rows,end};
}
function timeline(instructions:Instruction[],language:typeof labLanguages[number]='python'){
  const result=runProgram(program,language,'\n'+listing(program,language,instructions),catalogIdentity.digest);
  if(!result.ok)throw Error(result.error.message);
  return result.timeline;
}

describe('Window snapshots',()=>{
  it('uses the last visible executed step, preserves physical source lines and never steps ahead',()=>{
    for(const language of labLanguages){
      const frames=timeline(program.solution,language);
      expect(visibleSnapshot(frames,2)).toBeUndefined();
      expect(visibleSnapshot(frames,3)).toEqual({line:5,title:'Atlas',width:640,height:360,which:'Current step'});
      expect(visibleSnapshot(frames,7)).toMatchObject({line:7,which:'Earlier step'});
      expect(visibleSnapshot(frames,-1)).toMatchObject({line:7,which:'Draft preview'});
      expect(visibleSnapshot(timeline(program.starter,language),-1)).toMatchObject({line:5,title:'Untitled',width:320,height:180});
    }
    const frames=timeline([...program.starter,{op:'renameView',args:[1]},{op:'showView',args:[0]}]);
    expect(visibleSnapshot(frames,-1)).toMatchObject({line:6,title:'Field notes'});
    expect(visibleSnapshot(frames,2)).toMatchObject({title:'Untitled'});
    expect(visibleSnapshot(timeline([{op:'showView',args:[1]}]),-1)).toBeUndefined();
  });
  it('converts clicks into valid client pixels in each width and height',()=>{
    for(const w of [0,1,2])for(const h of [0,1,2]){
      const frames=timeline(program.starter.map(s=>s.op==='newView'?{op:s.op,args:[w,h]}:s));
      const view=visibleSnapshot(frames,-1);
      if(!view)throw Error('No snapshot');
      expect(clientPoint(view,-0.01,-3)).toEqual({x:0,y:0});
      expect(clientPoint(view,1,1.1)).toEqual({x:view.width-1,y:view.height-1});
      expect(clientPoint(view,.5,.5)).toEqual({x:view.width/2,y:view.height/2});
    }
  });
});

describe('Window procedure',()=>{
  it('models the press and release independently and draws between BeginPaint and EndPaint',()=>{
    const {rows,end}=trace(click);
    expect(rows.filter(s=>s.op==='sendPosted').map(s=>s.handling)).toEqual(['WM_LBUTTONDOWN','WM_LBUTTONUP','WM_PAINT']);
    expect(rows.find(s=>s.op==='markRect')).toMatchObject({region:'Invalid',data:{point:click.point},drawn:{point:null}});
    expect(rows.find(s=>s.record==='WM_PAINT')).toMatchObject({region:'Invalid',queue:[],handling:null});
    expect(rows.find(s=>s.op==='openPaint')).toMatchObject({region:'Drawing',drawn:{point:null}});
    expect(rows.find(s=>s.op==='closePaint')).toMatchObject({region:'Clean',drawn:{point:click.point}});
    expect(end).toMatchObject({data:end.drawn,queue:[],record:null,handling:null});
    const busy=rows[2];
    if(!busy)throw Error('Missing press');
    expect(windowSteps(busy,letter,policy)).toEqual([]);
  });
  it('queues a character without replacing the key in MSG and skips text handling if requested',()=>{
    const {rows,end}=trace(letter);
    expect(rows.find(s=>s.op==='translateKey')).toMatchObject({queue:['WM_CHAR'],record:'WM_KEYDOWN'});
    expect(rows.filter(s=>s.op==='sendPosted').map(s=>s.handling)).toEqual(['WM_KEYDOWN','WM_CHAR','WM_KEYUP','WM_PAINT']);
    expect(end.drawn.letter).toBe('b');
    const noText=trace({kind:'key',letter:'a'},end,{...policy,translate:false});
    expect(noText.rows.filter(s=>s.op==='sendPosted').map(s=>s.handling)).toEqual(['WM_KEYDOWN','WM_KEYUP']);
    expect(noText.end.data).toBe(end.data);
    expect(noText.end.drawn.letter).toBe('b');
  });
  it('can expose stale pixels, move the marker again and repaint with the latest data',()=>{
    const noPaint={...policy,invalidate:false};
    const first=trace(click,ready,noPaint);
    const second=trace(letter,first.end,noPaint);
    const third=trace({kind:'click',point:{x:8,y:16}},second.end,noPaint);
    expect(surfaceText(third.end.data)).toBe('“b” · (8, 16)');
    expect(surfaceText(third.end.drawn)).toBe('Blank');
    expect(second.rows.some(s=>s.region!=='Clean')).toBe(false);
    const painted=trace({kind:'redraw'},third.end,noPaint);
    expect(painted.end.drawn).toEqual(third.end.data);
    expect(first.end.drawn).toEqual(ready.drawn);
    expect(surfaceText(first.end.data)).toBe('(4, 8)');
  });
  it('can refuse a close, then exit without dispatching WM_QUIT or reusing an expired handle',()=>{
    const declined=trace({kind:'close',confirm:false},trace(click).end);
    expect(declined.end.status).toBe('Live');
    expect(declined.end.drawn.point).toEqual(click.point);
    const {rows,end}=trace({kind:'close',confirm:true},declined.end);
    expect(rows.flatMap(s=>s.op?[s.op]:[])).toEqual(['destroyView','askExit','readLoop']);
    expect(rows.find(s=>s.op==='askExit')).toMatchObject({handling:'WM_DESTROY',queue:['WM_QUIT']});
    expect(rows.find(s=>s.handling==='WM_NCDESTROY')).toMatchObject({status:'Destroying'});
    expect(rows.at(-2)?.status).toBe('Destroyed');
    expect(end).toMatchObject({status:'Exited',record:'WM_QUIT',handling:null,queue:[]});
    expect(windowSteps(end,click,policy)).toEqual([]);
  });
  it('connects every step to a local map and published reference and reuses real lab forms in five languages',()=>{
    const actions:Gesture[]=[click,letter,{kind:'redraw'},{kind:'close',confirm:true},{kind:'close',confirm:false}];
    const rows=[ready,...actions.flatMap(gesture=>[true,false].flatMap(translate=>[true,false].flatMap(invalidate=>
      trace(gesture,ready,{translate,invalidate}).rows)))];
    for(const step of rows){
      const chapter=data.chapters.find(c=>c.id===step.topic);
      expect(chapter?.steps.concat(chapter.extra).flatMap(s=>[s.from,s.to])).toContain(step.component);
      expect(data.sources[step.source]?.path).toContain('windows/');
      if(!step.op)continue;
      const matches=data.programs.flatMap(p=>p.calls).filter(c=>c.op===step.op);
      expect(matches).toHaveLength(1);
      const call=matches[0];
      if(!call)throw Error('Missing call');
      for(const language of labLanguages){
        expect(statement(call,language,[0])).toContain(call.name);
      }
    }
  });
});
