// Pure functions shared by the local facilitator and its test suite.
// No participant-entered prose or identifiers are part of this format.
export const groups=['Developer or student','Windows practitioner'];
export const tiers=['Formative','Comparative'];
export const maxSessions=120;
export const methods=['Keyboard','Screen reader','Magnification','Reduced motion','Extra time','Other accommodation','Adjusted timing'];
export const releaseBlocks=['Accessibility','Privacy','Execution','Evidence'];
export const followup=['Lost focus','Lost context','Lost work','Negative comparison','Technical problem in product'];
export const optionalFlags=[...methods,...releaseBlocks,...followup];
export const agreement='Ambiguous responses, if any, received independent grades and agreement is documented.';
const yn=['No','Yes'];
const outcome=['Correct without help','Incorrect or incomplete','Needed help','Timed out'];
const stages=['Public open','Native request','Kernel handling','File-system work','Returned handle'];
const prompts=['Which user-mode library prepares the native name?','Which kernel service delegates object resolution?'];
const need=(v,message)=>{if(!v)throw Error(message);};

// Four complementary pairs. Every adjacent pair balances all three
// factors. The second segment gets the complementary starting cell.
export function plan(group,index){
  need([0,1].includes(group)&&Number.isSafeInteger(index)&&index>=0&&index<maxSessions,'Invalid assignment');
  const pair=Math.floor(index/2)%4;
  const flip=(index+group)%2;
  const tool=flip;
  const form=flip^(pair&1);
  const prompt=flip^(pair>>1);
  const lookups=[0,1].map(i=>({
    tool:['Reference','Atlas'][tool^i],
    prompt:prompts[prompt^i],
    key:['Ntdll prepares the request for NtCreateFile.','The I/O Manager asks the Object Manager for path resolution.'][prompt^i],
  }));
  return {tool,form,prompt,pre:form?'B':'A',post:form?'A':'B',lookups,order:[
    stages[3],stages[0],stages[4],stages[2],stages[1],
  ]};
}

const field=(id,label,choices=yn)=>({id,label,choices});
const number=(id,label,max,optional=false)=>({id,label,max,optional});
const strip=(prefix)=>Array.from({length:5},(_,i)=>field(prefix+i,'Criterion '+(i+1),['Not met','Met']));
export const formative=[
  field('proxy','Participant status',['Representative','Credible proxy']),
  field('orient','Located the example and its public entry unaided'),
  field('evidence','Inspected documentation for the handoff unaided'),
  field('boundary','Explained where kernel handling begins and why the two interfaces differ unaided'),
];
export const lookups=[0,1].flatMap(i=>[
  field('lookup'+i,'Lookup '+(i+1),outcome),
  number('elapsed'+i,'Lookup '+(i+1)+' seconds',300),
]);
export const before=strip('pre');
export const after=strip('post');
export const journey=[
  field('first','First deliberate step or playback',['Without help','With help','Did not start']),
  number('trace','Seconds to first step, blank if never started',600,true),
  number('actions','Interactions to inspect a visible component, blank if never opened',999,true),
  field('back','Returned with context intact'),
  field('loop','Evidence → trace → other language → supported edit → explanation → map',outcome),
  number('elapsed','Seconds to complete or stop the journey',600),
  field('benefit','Described a specific benefit over the baseline unaided'),
  field('resume','Found the note, bookmark and step after refresh'),
  field('credit','Explained how progress was earned'),
];
export const common=[
  number('retries','Number of retries',999),
  field('help','Asked for help'),
  field('attempt','First attempt',['Completed unaided','Needed a retry','Needed help','Timed out','Unable to finish']),
];
export const comparative=[
  field('baseline','Reference workflow',['Familiar reference','Microsoft Learn substitution']),
  ...lookups,...before,...journey,...after,
  field('confidence','Confidence rating recorded separately'),
  field('agreement',agreement,['Confirmed']),
];
export const flags=optionalFlags.map((key,i)=>field('flag'+i,key));
export function fields(tier){
  return [...(tier?comparative:formative),...common,...flags];
}
const exact=(row,keys)=>{
  need(row!==null&&typeof row==='object'&&!Array.isArray(row)
    &&Object.keys(row).length===keys.length&&keys.every(k=>Object.hasOwn(row,k)),'Unexpected record fields');
};
export function checkRow(row){
  need(row&&[0,1].includes(row.tier)&&[0,1].includes(row.group),'Invalid audience or stage');
  const expected=fields(row.tier);
  exact(row,['tier','group',...expected.map(f=>f.id)]);
  for(const f of expected){
    const v=row[f.id];
    if(v===null&&f.optional)continue;
    need(Number.isInteger(v)&&v>=0&&v<=(f.choices?f.choices.length-1:f.max),'Check “'+f.label+'”');
  }
  if(row.tier){
    need((row.first===2)===(row.trace===null),'Record the start time only if the trace started');
    need(row.trace===null||row.trace<=row.elapsed,'The trace start follows the end of the journey');
    need(row.actions!==null||!row.back,'A successful return requires an inspection');
    need(row.actions!==0,'Count the interaction that opened the component, or leave the count blank');
    need(row.loop!==0||row.first===0,'An unaided round trip needs an unaided trace start');
    need(!(row.loop===0&&row.elapsed===0),'Check the elapsed time for this journey');
    need(row.loop!==3||row.elapsed===600,'A journey timeout occurs at 600 seconds');
    for(const i of [0,1])need(row['lookup'+i]!==3||row['elapsed'+i]===300,'A lookup timeout occurs at 300 seconds');
  }
  return row;
}
export const flagged=(r,label)=>r['flag'+optionalFlags.indexOf(label)]===1;
export const hasBlock=r=>releaseBlocks.some(b=>flagged(r,b));
export const isAdjusted=r=>flagged(r,'Adjusted timing');
const tally=(rows,f)=>rows.filter(f).length;
const median=values=>{
  const s=values.slice().sort((a,b)=>a-b);
  return s.length?(s[Math.floor(s.length/2)]+s[Math.floor((s.length-1)/2)])/2:null;
};
export const gain=r=>20*before.reduce((n,_,i)=>n+r['post'+i]-r['pre'+i],0);
export const passOrientation=r=>!!(r.orient&&r.evidence&&r.boundary);
const commonStats=rows=>({
  n:rows.length,
  flags:optionalFlags.map(f=>tally(rows,r=>flagged(r,f))),
  blockers:tally(rows,hasBlock),
  help:tally(rows,r=>r.help),
  retries:tally(rows,r=>r.retries>0),
  unable:tally(rows,r=>r.attempt===4),
  timeout:tally(rows,r=>r.attempt===3),
});
export function readiness(rows){
  const f=rows.filter(r=>r.tier===0);
  const groups=[f,...[0,1].map(g=>f.filter(r=>r.group===g))].map(a=>({
    ...commonStats(a),passed:tally(a,passOrientation),proxies:tally(a,r=>r.proxy),
  }));
  const full=groups.slice(1).every(g=>g.n===4);
  return {groups,full,allow:full&&groups[0].passed>=6&&!groups[0].blockers};
}

function timing(rows){
  const unaided=rows.filter(r=>r.first===0);
  const toolStats=name=>{
    const samples=rows.map(r=>{
      const i=r.plan.lookups.findIndex(l=>l.tool===name);
      return {score:r['lookup'+i],time:r['elapsed'+i]};
    });
    return {
      median:median(samples.map(s=>s.time)),
      correct:tally(samples,s=>s.score===0),
      hinted:tally(samples,s=>s.score===2),
      timeout:tally(samples,s=>s.score===3),
    };
  };
  return {
    n:rows.length,
    started:unaided.length,
    within:tally(unaided,r=>r.trace<=60),
    median:median(unaided.map(r=>r.trace)),
    reference:toolStats('Reference'),atlas:toolStats('Atlas'),
  };
}
export function tagRows(rows){
  const counts=[[0,0],[0,0]];
  return rows.map((row,i)=>{
    const serial=counts[row.tier][row.group]++;
    const id=(row.tier?'C':'F')+(row.group?'W':'D')+String(serial+1).padStart(2,'0');
    return {...row,index:i,id,plan:row.tier?plan(row.group,serial):null};
  });
}
export function outcomes(rows){
  const entries=tagRows(rows).filter(r=>r.tier);
  const groups=[entries,...[0,1].map(g=>entries.filter(r=>r.group===g))].map(a=>{
    const diff=a.map(gain);
    const under=(r)=>r.first===0&&r.trace<=60;
    const sessions=a.map(r=>r.plan);
    const one=key=>tally(sessions,s=>s[key]===1);
    const lookup=name=>tally(a,r=>r['lookup'+r.plan.lookups.findIndex(l=>l.tool===name)]===0);
    return {
      ...commonStats(a),paired:diff,median:median(diff),
      sequence:tally(a,r=>r.post0===1),
      started:tally(a,under),
      inspected:tally(a,r=>r.actions!==null&&r.actions<=2&&r.back),
      loop:tally(a,r=>r.loop===0&&r.benefit),
      negative:tally(a,r=>flagged(r,'Negative comparison')),
      resumed:tally(a,r=>r.resume),credit:tally(a,r=>r.credit),
      usual:timing(a.filter(r=>!isAdjusted(r))),adjusted:timing(a.filter(isAdjusted)),
      first:[one('tool'),one('form'),one('prompt')],
      baseline:tally(a,r=>r.baseline===1),
      lookup:[lookup('Reference'),lookup('Atlas')],
    };
  });
  const total=groups[0];
  const full=groups.slice(1).every(g=>g.n>=6);
  const targets=[total.sequence*5>=total.n*4, total.median!==null&&total.median>=30,total.loop*10>=total.n*7];
  const status=!readiness(rows).allow?'formative':total.blockers?'remediate':!full?'collect':targets.every(Boolean)?'review':'revise';
  return {groups,full,status,targets:full?targets:null};
}

export function accept(rows,newRow){
  if(newRow?.tier===1)need(readiness(rows).allow,'Complete the formative gate for this version first');
  need(!rows.some(hasBlock),'Record a remediation decision before beginning a new workbook');
  return appendRow(rows,newRow);
}
function appendRow(rows,newRow){
  checkRow(newRow);
  need(rows.length<maxSessions,'This workbook is full');
  if(!newRow.tier){
    need(rows.filter(r=>r.tier===0&&r.group===newRow.group).length<4,'Formative segment already full');
    need(rows.every(r=>!r.tier),'Formative sessions must come first');
  }else need(readiness(rows).full,'Comparative sessions require eight formative records');
  return [...rows,newRow];
}

export function snapshot(identity,rows){
  return JSON.stringify({format:'microsoftica.pilot-1',...identity,rows},null,2);
}
export function decode(identity,text){
  need(typeof text==='string'&&text.length<=262144,'Use a workbook below 256 KiB');
  const data=JSON.parse(text);
  const meta={format:'microsoftica.pilot-1',...identity};
  exact(data,[...Object.keys(meta),'rows']);
  for(const key of Object.keys(meta))need(data[key]===meta[key],'Wrong protocol, build or pack');
  need(Array.isArray(data.rows)&&data.rows.length<=maxSessions,'Check session count');
  return data.rows.reduce(appendRow,[]);
}
