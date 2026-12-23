import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {accept,checkRow,decode,fields,gain,maxSessions,optionalFlags,outcomes,plan,readiness,snapshot,tagRows} from '../../scripts/release/facilitator/model.js';

const stamp={protocol:'test',version:'unit',pack:'synthetic',manifest:'test',atlas:'test'};
const flag=label=>'flag'+optionalFlags.indexOf(label);
const base=tier=>Object.fromEntries(fields(tier).map(f=>[f.id,0]));
const practice=(i,pass=true)=>({...base(0),tier:0,group:i%2,orient:1,evidence:1,boundary:Number(pass)});
const f=Array.from({length:8},(_,i)=>practice(i,i<6));
const attempt=(i,overrides={})=>({...base(1),tier:1,group:i%2,trace:60,elapsed:180,actions:2,back:1,benefit:1,post0:1,post1:1,...overrides});
const c=Array.from({length:12},(_,i)=>attempt(i));
const cohort=[...f,...c];

test('empty data carries no observed target rates',()=>{
  assert.deepEqual(readiness([]).groups.map(g=>g.n),[0,0,0]);
  assert.equal(outcomes([]).groups[0].median,null);
  assert.equal(outcomes([]).targets,null);
  assert.equal(outcomes(f).status,'collect');
  assert.throws(()=>accept([],c[0]));
});
test('both groups balance lookup, tool and question order through six and eight slots',()=>{
  for(const group of [0,1]){
    const cells=new Set();
    for(let i=0;i<8;i+=2){
      const a=plan(group,i),b=plan(group,i+1);
      for(const key of ['prompt','form','tool'])assert.notEqual(a[key],b[key]);
      for(const p of [a,b]){
        assert.notEqual(p.pre,p.post);assert.equal(new Set(p.order).size,5);
        assert.notEqual(p.lookups[0].prompt,p.lookups[1].prompt);
        assert.notEqual(p.lookups[0].tool,p.lookups[1].tool);
        cells.add([p.tool,p.form,p.prompt].join(''));
      }
    }
    assert.equal(cells.size,8);
  }
  assert.notEqual(plan(0,0).tool,plan(1,0).tool);
  assert.throws(()=>plan(1,maxSessions));
});
test('six out of eight formative successes are required, including four attempts per audience',()=>{
  assert(!readiness(f.slice(0,7)).allow);
  assert(readiness(f).allow);
  assert.equal(readiness(f).groups[0].passed,6);
  assert(!readiness(f.map((a,i)=>i===0?{...a,orient:0,proxy:1}:a)).allow);
  assert.throws(()=>accept(f,practice(1)));
  assert.deepEqual(accept(f,c[0]),cohort.slice(0,9));
  assert.throws(()=>accept([practice(0),practice(2),practice(4),practice(6)],practice(8)));
  const proxies=f.map(r=>({...r,proxy:1}));
  assert.equal(readiness(proxies).groups[0].proxies,8);
  assert.throws(()=>accept(f,{...c[0],proxy:1}));
});
test('medians use within-person differences and preserve all failed attempts',()=>{
  const pairs=c.map((a,i)=>({...a,pre1:Number(i<6),pre2:Number(i<2)}));
  const result=outcomes([...f,...pairs]);
  assert.equal(result.groups[0].median,30);
  assert.equal(result.groups[0].paired.length,12);
  assert.deepEqual(result.targets,[true,true,true]);
  assert.equal(result.status,'review');
  assert.equal(gain(attempt(0,{pre0:1,pre1:1,pre2:1})),-20);
  assert.equal(outcomes(cohort.slice(0,-1)).targets,null);
  assert.equal(outcomes([...f,...c.map(a=>({...a,group:1}))]).targets,null);
  assert.equal(outcomes([...f,...pairs.map((a,i)=>i===7?{...a,pre1:1}:a)]).status,'revise');
});
test('primary threshold comparisons use exact counts and include access flags and negative comparisons',()=>{
  const rows=Array.from({length:20},(_,i)=>attempt(i,{post0:Number(i<16),post2:1,benefit:Number(i<14),[flag('Negative comparison')]:1}));
  const result=outcomes([...f,...rows]);
  assert.deepEqual(result.targets,[true,true,true]);
  assert.equal(result.groups[0].negative,20);
  rows[0].post0=0;rows[1].loop=2;
  const missed=outcomes([...f,...rows]);
  assert.deepEqual(missed.targets,[false,true,false]);
  assert.equal(missed.status,'revise');
  rows[4][flag('Privacy')]=1;
  assert.equal(outcomes([...f,...rows]).status,'remediate');
  assert.throws(()=>accept([...f,...rows],c[0]));
});
test('time and inspection boundaries are inclusive, adjusted times stay separate, timeouts remain failures',()=>{
  const group=outcomes([...f,attempt(0),attempt(1,{trace:61,actions:3,[flag('Adjusted timing')]:1}),
    attempt(0,{first:1,loop:2,actions:1,back:0}),
    attempt(1,{first:2,trace:null,actions:null,back:0,loop:3,elapsed:600,lookup0:3,elapsed0:300})]).groups[0];
  assert.equal(group.started,1);assert.equal(group.inspected,1);
  assert.equal(group.loop,2);assert.equal(group.usual.median,60);
  assert.equal(group.adjusted.median,61);assert.equal(group.usual.started,1);
  assert.equal(group.usual.n,3);assert.equal(group.adjusted.n,1);
  assert.equal(group.usual.atlas.timeout+group.usual.reference.timeout,1);
  assert.equal(group.lookup.reduce((a,b)=>a+b),7);
});
test('import binds the protocol and content identity, preserves assignments and rejects unrecognized data',()=>{
  const sample=snapshot(stamp,cohort);
  const restored=decode(stamp,sample);
  assert.deepEqual(restored,cohort);
  assert.deepEqual(tagRows(restored).map(r=>r.id).slice(-2),['CD06','CW06']);
  for(const key of Object.keys(stamp))assert.throws(()=>decode({...stamp,[key]:'inconsistent'},sample));
  assert.throws(()=>decode(stamp,' '.repeat(262145)));
  for(const issue of [{tier:2},{group:'1'},{note:'unwanted'},{pre1:2},{post0:0.2},{post0:null},{trace:601},{elapsed0:330},
    {elapsed:10},{first:2},{first:1},{loop:3},{lookup1:3},{actions:null},{actions:0},{agreement:1},{agreement:-1},{retries:1000}]){
    const bad={...c[0],...issue};
    assert.throws(()=>checkRow(bad));
    assert.throws(()=>decode(stamp,snapshot(stamp,[...f,bad])));
  }
  const corrected=cohort.map((r,i)=>i===2?{...r,orient:0}:r);
  const recovered=decode(stamp,snapshot(stamp,corrected));
  assert.equal(recovered.length,20);
  assert.equal(outcomes(recovered).status,'formative');
  assert.throws(()=>accept(recovered,attempt(1)));
  const large=[...f,...Array.from({length:maxSessions-8},(_,i)=>attempt(i))];
  assert.deepEqual(decode(stamp,snapshot(stamp,large)),large);
  assert.throws(()=>accept(large,c[0]));
});
