import {describe,expect,it} from 'vitest';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {catalogIdentity,windowsCatalog} from '../../src/adapters/content/windows.ts';
import {labPreset,start,reduce} from '../../src/application/workbench.ts';
import {atlasFor,createAtlas} from '../../src/domain/atlas.ts';
import {labLanguages} from '../../src/domain/content/catalog-schema.ts';
import {raceLog,races,validRace,type Race} from '../../src/domain/simulation/read-race.ts';
import {simulateLab} from '../../src/domain/simulation/engine.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing file-open manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const initial=start(root);
const reading=atlasFor(root,'workflow.overlapped-read');
const waiting=atlasFor(root,'workflow.overlapped-timeout');
describe('Overlapped read schedules',()=>{
  it('distinguishes acceptance, completion, collection and reuse',()=>{
    const accepted=raceLog(races['Cancel wins']);
    const lost=raceLog(races['Read wins']);
    const late=raceLog(races['Too late']);
    expect(accepted.steps.map(f=>f.step)).toEqual(['prepare','issue','wait','early','cancel','finish','collect','release']);
    const check=accepted.steps.find(f=>f.step==='cancel');
    expect(check).toMatchObject({ms:10,cancel:'accepted',state:'pending',bytes:null,event:'clear',owned:true});
    expect(lost.steps.find(f=>f.step==='cancel')).toEqual(check);
    expect(accepted.steps[5]).toMatchObject({ms:14,state:'aborted',known:false,bytes:null,event:'set'});
    expect(accepted.steps[6]?.answer).toContain('ERROR_OPERATION_ABORTED');
    expect(lost.steps[5]).toMatchObject({ms:18,state:'read',known:false,bytes:null,event:'set'});
    expect(lost.steps[6]).toMatchObject({ms:18,known:true,bytes:8,owned:true});
    expect(late.steps.find(f=>f.step==='cancel')).toMatchObject({ms:22,cancel:'missed',state:'read',bytes:8,event:'set',owned:true});
    expect(late.steps.at(-1)).toMatchObject({ms:22,owned:false,event:'closed'});
    for(const race of Object.values(races)){
      for(const frame of raceLog(race).steps){
        const topic=atlasFor(root,'workflow.'+frame.topic);
        expect(topic.indexed.has('component.'+frame.component)).toBe(true);
        expect(root.directory.index.has('source.atlas.'+frame.source)).toBe(true);
      }
    }
  });
  it('applies the declared tie rules for the first wait and both competing completions',()=>{
    const winner=raceLog({...races.Timeout,wait:18,cancel:10,delay:8});
    expect(winner).toMatchObject({accepted:true,aborted:false,expired:false,finish:18,bytes:8});
    const middle=raceLog({...races.Timeout,wait:14,cancel:10,delay:4});
    expect(middle).toMatchObject({accepted:true,aborted:true,expired:false,finish:14,bytes:null});
    const at=raceLog({...races.Timeout,wait:18,cancel:18});
    expect(at).toMatchObject({accepted:false,aborted:false,expired:false,finish:18,bytes:8});
    expect(at.steps.slice(-4).map(f=>f.step)).toEqual(['finish','collect','cancel','release']);
    const eof=raceLog({...races.Timeout,offset:32,cancel:1});
    expect(eof.steps).toHaveLength(3);
    expect(eof.steps[1]).toMatchObject({ms:0,state:'eof',answer:'FALSE · ERROR_HANDLE_EOF',bytes:null,event:'unused'});
    expect(eof.steps.at(-1)).toMatchObject({ms:0,owned:false});
  });
  it('never exposes a count before the original operation is collected across the timing grid',()=>{
    let checked=0;
    function verify(race:Race){
      const run=raceLog(race);
      const {cancel,service,wait,delay}=race;
      const done=Math.min(service,cancel===0?Infinity:cancel+delay);
      const {steps}=run;
      const release=steps.at(-1);
      const collected=steps.findIndex(frame=>frame.step==='collect');
      if(run.finish!==done||run.expired!==(wait<done)||run.aborted!==(done<service)
        ||run.accepted!==(cancel!==0&&cancel<service)||run.bytes!==(done<service?null:8)
        ||release?.ms!==Math.max(done,cancel)||release.owned||!release.known
        ||steps.some((f,i)=>f.ms<(steps[i-1]?.ms??0)||f.bytes!==null&&(!f.known||f.state!=='read')
          ||f.known!==(i>=collected)||f.step!=='release'&&!f.owned)){
        throw new Error(JSON.stringify(race));
      }
      checked++;
    }
    for(let service=1;service<=30;service++)for(let cancel=0;cancel<=30;cancel++)for(let delay=1;delay<=30;delay++){
      for(const wait of [0,service-1,service,60])verify({...races.Timeout,service,cancel,delay,wait});
    }
    expect(checked).toBe(111600);
  });
  it('agrees with both teaching fragments for every range and wait in five languages',()=>{
    let checked=0;
    for(const lang of labLanguages){
      for(let length=1;length<=32;length++)for(let offset=0;offset<=32;offset++){
        const run=raceLog({...races.Timeout,length,offset});
        const preset=labPreset(reading,initial,'Range',lang,{argument:String(length),factor:String(offset)});
        const lab=reading.chapter?.lab;
        if(!preset||!lab)throw Error('Read setup');
        const trial=simulateLab(lab,lang,preset.text,reading.model);
        const expected=offset===32?'ERROR_HANDLE_EOF · offset 32':run.bytes+' of '+length+' B · offset '+offset;
        if(!trial.ok||trial.value.outcome?.output!==expected)throw Error(lang+' '+expected);
        checked++;
      }
      for(let wait=0;wait<=60;wait++){
        const run=raceLog({...races.Timeout,wait});
        const preset=labPreset(waiting,initial,'Time',lang,{argument:String(wait)});
        const lab=waiting.chapter?.lab;
        if(!preset||!lab)throw Error('Timing setup');
        const trial=simulateLab(lab,lang,preset.text,waiting.model);
        const expected=run.expired?run.steps.find(f=>f.step==='early')?.answer.slice(8):'8 B · 18 ms waited';
        if(!trial.ok||!expected||!trial.value.outcome?.output.includes(expected))throw Error(lang+' '+wait+' ms');
        checked++;
      }
    }
    expect(checked).toBe(5585);
  });
  it('ignores invalid experiment inputs and protects a changed draft at the editor boundary',()=>{
    for(const race of [{length:0},{delay:31},{service:1.1},{cancel:-1},{wait:61},{offset:NaN}]){
      expect(validRace({...races.Timeout,...race})).toBe(false);
      expect(()=>raceLog({...races.Timeout,...race})).toThrow(RangeError);
    }
    const action={type:'lab-preset' as const,id:reading.workflow.id,label:'Range',language:'rust' as const};
    for(const values of [{argument:'0',factor:'1'},{argument:'11'},{argument:'17',factor:'33'},
      {argument:'17\nextra()',factor:'2'},{argument:'7',factor:'7+1'}]){
      expect(reduce(root,initial,{...action,values,replace:true})).toBe(initial);
    }
    expect(labPreset(waiting,initial,'Bad','rust',{argument:'5',factor:'1'})).toBeUndefined();
    const draft=reduce(root,initial,{...action,values:{argument:'17',factor:'28'}});
    expect(draft.draft).toContain('offset = 28');
    expect(draft.draft).toContain('count = 17');
    const pending={...action,values:{argument:'19',factor:'9'}};
    expect(reduce(root,draft,pending)).toBe(draft);
    expect(reduce(root,draft,{...pending,replace:true}).draft).toContain('count = 19');
    expect(draft.study).toMatchObject({context:{pane:'simulation'}});
  });
});
