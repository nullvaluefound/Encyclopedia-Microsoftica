import {describe,it,expect} from 'vitest';
import {afterRevision,changeProgram,moveProgram,type ProgramDraft} from '../../src/application/program-history.ts';
import {reduce,start} from '../../src/application/workbench.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {catalogIdentity,windowsCatalog} from '../../src/adapters/content/windows.ts';
import {createAtlas} from '../../src/domain/atlas.ts';
import {CatalogSchema} from '../../src/domain/content/catalog-schema.ts';
import {listing} from '../../src/domain/simulation/program.ts';

describe('per-program revision history',()=>{
  it('restores the current topic language, branches on a fresh edit and protects other labs',()=>{
    const data=CatalogSchema.parse(windowsCatalog);
    if(staticContentManifest.status!=='ready')throw Error('Missing file-open pack');
    const atlas=createAtlas(staticContentManifest.manifest,data,catalogIdentity.digest);
    const program=data.programs.find(p=>p.id==='clipboard');
    if(!program)throw Error('Missing program');
    const initial=start(atlas);
    const code=listing(program,atlas.example(initial.study.context.exampleId).language,program.starter);
    const first=reduce(atlas,initial,{type:'program-edit',id:'clipboard',language:'rust',text:'draft 1'});
    const second=reduce(atlas,first,{type:'program-edit',id:'windows',language:'c',text:'draft 2'});
    const undo={type:'program-history',id:'clipboard',direction:'undo'} as const;
    const redo={...undo,direction:'redo'} as const;
    const reverted=reduce(atlas,second,undo);
    expect(reverted.programDrafts.clipboard?.text).toBe(code);
    expect(reverted.programDrafts.windows?.text).toBe('draft 2');
    expect(JSON.stringify(reverted.study)).not.toContain('draft 1');
    expect(reduce(atlas,reverted,undo)).toBe(reverted);
    expect(reduce(atlas,reverted,{...redo,id:'missing'})).toBe(reverted);
    expect(reduce(atlas,reverted,redo).programDrafts).toEqual(second.programDrafts);
    const branch=reduce(atlas,reverted,{type:'program-edit',id:'clipboard',language:'csharp',text:'new branch'});
    expect(reduce(atlas,branch,redo)).toBe(branch);
    expect(reduce(atlas,branch,{type:'restore',study:initial.study}).programDrafts).toEqual({});
  });
  it('caps the number and size of snapshots and keeps previous states immutable',()=>{
    const initial={text:'',language:'python'} as const;
    let draft:ProgramDraft|undefined;
    for(let i=1;i<=55;i++)draft=changeProgram(draft,initial,{...initial,text:String(i)});
    expect(draft?.past).toHaveLength(40);
    const latest=draft;
    for(let i=0;i<40;i++)draft=moveProgram(draft,'undo');
    expect(draft?.text).toBe('15');
    expect(draft?.future).toHaveLength(40);
    expect(moveProgram(draft,'undo')).toBeUndefined();
    expect(latest?.past).toHaveLength(40);
    for(let i=0;i<8;i++)draft=changeProgram(draft,initial,{...initial,text:String(i).repeat(16384)});
    expect(draft?.past).toHaveLength(4);
    expect(draft?.future).toHaveLength(0);
    expect(changeProgram(draft,initial,{...initial,text:'7'.repeat(16384)})).toBe(draft);
  });
  it('returns the caret to the restored change for insert, replace and remove',()=>{
    expect(afterRevision('x\ny','x\nlong y')).toEqual({start:7,end:7,line:2,column:6});
    expect(afterRevision('x\ny','x\n')).toEqual({start:2,end:2,line:2,column:1});
    expect(afterRevision('x\ny','')).toEqual({start:0,end:0,line:1,column:1});
    expect(afterRevision('🌀','🌍').start).toBe(2);
    expect(afterRevision('x','x').start).toBe(1);
  });
});
