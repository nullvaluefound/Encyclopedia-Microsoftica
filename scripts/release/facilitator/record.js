// Everything except the timers and the active form is derived from rows.
// Imports never supply text labels, HTML, navigation or file names.
const byId=id=>document.getElementById(id);
const element=(tag,content='',cls='')=>{
  const node=document.createElement(tag);
  if(content!=='')node.textContent=String(content);
  if(cls)node.className=cls;
  return node;
};
const button=(title,fn,cls='')=>{
  const b=element('button',title,cls);
  b.type='button';
  b.addEventListener('click',fn);
  return b;
};
const add=(el,...parts)=>{el.append(...parts);return el;};
const message=(text,error=false)=>{
  const n=byId('status');
  n.textContent=text;
  n.classList.toggle('warn',error);
  if(error){n.scrollIntoView({block:'center'});n.focus({preventScroll:true});}
};
const ratio=(n,d)=>d?n+'/'+d+' · '+(100*n/d).toLocaleString('en-US',{maximumFractionDigits:1})+'%':'—';
const seconds=n=>n===null?'—':n+' s';
const delta=n=>n===null?'—':(n>0?'+':'')+n+' pp';
const labels=['Combined',...groups];
const lines=(title,cols,body)=>{
  const t=add(element('table'),element('caption',title));
  const wrap=element('div','','scroll');
  wrap.tabIndex=0;
  wrap.setAttribute('role','region');
  wrap.setAttribute('aria-label',title);
  const tr=(values,header=false)=>{
    const row=element('tr');
    for(const [i,value]of values.entries()){
      const h=header||i===0;
      const cell=element(h?'th':'td');
      if(h)cell.scope=header?'col':'row';
      if(value instanceof Node)cell.append(value);
      else cell.textContent=String(value);
      row.append(cell);
    }
    return row;
  };
  return add(wrap,add(t,add(element('thead'),tr(cols,true)),add(element('tbody'),...body.map(a=>tr(a)))));
};
const note=(title,context,warning=false)=>add(element('div','','callout'+(warning?' attention':'')),
  element('strong',title,warning?'warn':'good'),element('p',context));
const card=(title,count,context,cls='')=>add(element('div','','card'),element('span',title),element('b',count,cls),element('p',context));
const tabs=['session','report','protocol'];
const switchTab=(key,focus=true)=>{
  for(const tab of tabs){
    const on=tab===key;
    byId(tab).hidden=!on;
    byId('show-'+tab).setAttribute('aria-pressed',String(on));
  }
  if(focus)byId(key+'Title').focus();
};
for(const key of tabs)byId('show-'+key).addEventListener('click',()=>switchTab(key));
let rows=[];
let dirty=false;
let draft=null;
let busy=false;
const timers=new Set();
window.addEventListener('beforeunload',event=>{
  if(dirty||draft){event.preventDefault();event.returnValue='';}
});
function confirmChange(title,message,ok){
  const dialog=byId('confirm');
  byId('dialog-title').textContent=title;
  byId('message').textContent=message;
  byId('accept').textContent=ok;
  dialog.returnValue='cancel';
  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>resolve(dialog.returnValue==='ok'),{once:true});
    dialog.showModal();
  });
}

function summarize(){
  const form=readiness(rows);
  const a=form.groups[0];
  const stats=outcomes(rows);
  const b=stats.groups[0];
  const orientation=form.full?(form.allow?'Review both groups':'Revise and retest'):'Collect 4 per audience';
  const comparative=b.n?stats.groups.slice(1).map(g=>g.n).join(' + ')+' recorded':'No comparative data';
  const bad=a.blockers+b.blockers;
  const intro=add(element('div','','cards'),
    card('Formative',a.n+' / 8',orientation,form.full?form.allow?'good':'warn':''),
    card('Comparative',b.n+' sessions',comparative),
    card('Release blockers',rows.length?bad+' sessions':'No data',bad?'Stop and remediate':'Requires human review',bad?'warn':''));
  byId('progress').replaceChildren(intro);
  byId('print').disabled=false;
  byId('export').disabled=rows.length===0;
  byId('reset').disabled=!rows.length&&!draft;
  const report=byId('totals');
  report.replaceChildren();
  if(!rows.length){
    report.append(element('p','No sessions have been recorded. This is an empty workbook.','empty'));
    return;
  }
  const decision={
    formative:['Formative stage',form.full?'Revise and repeat with fresh participants in a separate workbook.':'Complete all eight formative sessions before comparing learning outcomes.'],
    collect:['Comparative stage','Review both formative groups before proceeding with at least six fresh representatives per audience.'],
    remediate:['Stop and remediate','An issue requires investigation regardless of the measured scores.'],
    revise:['Revisit the learning experience','At least one primary target was missed. Review each group and the negative comparisons. Revise or narrow the scope.'],
    review:['Submit findings for independent review','The three observed thresholds are met. Review audience balance, negative comparisons and accessibility before drawing conclusions. This is not approval to publish.'],
  };
  const status=bad?'remediate':stats.status;
  const [title,description]=decision[status];
  report.append(note(title,description,['remediate','revise'].includes(status)||form.full&&!form.allow));
  report.append(lines('Orientation · all three tasks without help',['Audience','Recorded','Passed','Proxies','Blockers'],
    form.groups.map((g,i)=>[labels[i],g.n,ratio(g.passed,g.n),g.proxies,g.blockers])));
  report.append(lines('Orientation by task · completed unaided',['Audience','Entry point','Handoff evidence','Boundary','Asked for help','Retried'],
    form.groups.map((g,i)=>{
      const members=rows.filter(r=>!r.tier&&(i===0||r.group===i-1));
      return [labels[i],...['orient','evidence','boundary'].map(k=>ratio(members.filter(r=>r[k]).length,g.n)),ratio(g.help,g.n),ratio(g.retries,g.n)];
    })));
  if(b.n){
    const targets=stats.targets;
    const state=i=>!targets?'Sample incomplete':targets[i]?'Target met':'Below target';
    const style=i=>!targets?'':targets[i]?'good':'warn';
    report.append(add(element('div','','cards'),
      card('SM-1 · order ≥ 80%',ratio(b.sequence,b.n),state(0),style(0)),
      card('SM-2 · gain ≥ 30 pp',delta(b.median),state(1),style(1)),
      card('SM-9 · loop ≥ 70%',ratio(b.loop,b.n),state(2),style(2))));
    report.append(lines('Comparative · all attempts',['Audience','Order','Median gain','Round trip and benefit','Negative comparison','Blockers'],
      stats.groups.map((g,i)=>[labels[i],ratio(g.sequence,g.n),delta(g.median),ratio(g.loop,g.n),ratio(g.negative,g.n),g.blockers])));
    report.append(lines('Time, traversal and recall',['Audience','SM-4 ≤ 60 s','SM-5 ≤ 2 actions and back','Resumed','Explained credit','Asked for help','Retried'],
      stats.groups.map((g,i)=>[labels[i],...[g.started,g.inspected,g.resumed,g.credit,g.help,g.retries].map(x=>ratio(x,g.n))])));
    report.append(lines('Reference lookup and assignment balance',['Audience','Reference correct','Atlas correct','Learn substitute','Atlas first','Form B first','Kernel prompt first'],
      stats.groups.map((g,i)=>[labels[i],...[...g.lookup,g.baseline,...g.first].map(n=>ratio(n,g.n))])));
    for(const [key,label] of [['usual','Regular timing'],['adjusted','Adjusted timing']]){
      report.append(lines(label+' · seconds',['Audience','Started unaided','≤ 60 s','Trace median','Reference median','Atlas median','Timeouts ref / atlas'],
        stats.groups.map((g,i)=>{
          const t=g[key];
          return [labels[i],ratio(t.started,t.n),ratio(t.within,t.n),seconds(t.median),seconds(t.reference.median),seconds(t.atlas.median),t.reference.timeout+' / '+t.atlas.timeout];
        })));
    }
    report.append(element('p','Trace medians use unaided starts only. Lookup medians include all attempts up to the five-minute limit. “—” means no observations for that measure. Record aided, failed and timed-out attempts in the denominator. Adjusted times and regular times are reported separately.'));
    report.append(lines('Paired scores · pp means percentage points',['Code','Order','Pre / 5','Post / 5','Gain','Trace','Loop','Benefit'],tagRows(rows).filter(r=>r.tier).map(r=>[
      r.id,r.plan.pre+' → '+r.plan.post,before.reduce((n,f)=>n+r[f.id],0),after.reduce((n,f)=>n+r[f.id],0),delta(gain(r)),
      (isAdjusted(r)?'Adjusted · ':'')+seconds(r.trace),outcome[r.loop],yn[r.benefit],
    ])));
  }
  report.append(lines('Access, issues and comparison',['Observation','Formative · dev','Formative · IT','Comparative · dev','Comparative · IT'],
    optionalFlags.map((name,i)=>[name,...[...form.groups.slice(1),...stats.groups.slice(1)].map(g=>ratio(g.flags[i],g.n))])));
  report.append(lines('Session register',['Code','Stage','Audience','First attempt','Retries','Review or correct'],
    tagRows(rows).map(r=>{
      const control=button('Review '+r.id,()=>edit(r));
      control.disabled=!!draft;
      return [r.id,tiers[r.tier],groups[r.group],common[2].choices[r.attempt],r.retries,control];
    })));
  if(draft)report.append(element('p','Finish the current draft before opening another record.'));
}


const controls=byId('record');
const fieldControl=(field,source,override)=>{
  const {id,choices,label,max,optional}=field;
  const input=element(choices?'select':'input');
  input.id='response-'+id;
  input.name=id;
  input.required=!optional;
  if(choices){
    input.add(new Option('Choose…','',true,true));
    for(const [i,s]of choices.entries())input.add(new Option(s,String(i)));
  }else{
    input.type='number';
    input.min='0';input.max=String(max);input.step='1';input.inputMode='numeric';
  }
  input.value=source[id]??'';
  if(override)input.setAttribute('aria-label',override);
  return add(element('label'),element('span',label),input);
};
const check=(id,label,value=false,required=false)=>{
  const input=element('input');
  input.type='checkbox';
  input.name=id;
  input.required=required;
  input.checked=!!value;
  return add(element('label','','check'),input,label);
};
const groupControls=(fields,source)=>add(element('div','','fields'),...fields.map(f=>fieldControl(f,source)));
const section=(label,...body)=>add(element('fieldset'),element('legend',label),...body);
const tips=(label,...body)=>add(element('details'),element('summary',label),...body);

let running=null;
function timer(key,label,limit,capture=false){
  const bar=element('div','','controls');
  const readout=element('span','0:00','readout');
  readout.setAttribute('role','timer');
  readout.setAttribute('aria-label',label);
  const target=()=>controls.elements.namedItem(key);
  let elapsed=0;
  let start=null;
  let tickId;
  const stop=()=>{
    if(running===stop)running=null;
    clearInterval(tickId);
    start=null;
    toggle.textContent='Resume';
    finish.disabled=false;
    trace.disabled=true;
  };
  const secondsGone=()=>Math.min(limit,Math.ceil((elapsed+(start===null?0:performance.now()-start))/1000));
  const tick=()=>{
    const n=Math.min(limit,Math.floor((elapsed+(start===null?0:performance.now()-start))/1000));
    if(n>=limit&&elapsed+(start===null?0:performance.now()-start)>=limit*1000){
      stop();elapsed=limit*1000;target().value=limit;
      toggle.disabled=true;
      readout.classList.add('warn');
      notice.textContent='Time limit reached. Record the outcome, including timeout when appropriate.';
    }
    readout.textContent=Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  };
  const toggle=button('Start',()=>{
    if(start===null){
      if(running){notice.textContent='Pause or stop the other timer first.';return;}
      notice.textContent='';
      start=performance.now();
      running=stop;
      toggle.textContent='Pause';
      tickId=setInterval(tick,150);
      finish.disabled=false;
      trace.disabled=controls.elements.namedItem('trace')?.value!=='';
      tick();
    }else{
      elapsed+=performance.now()-start;
      stop();
      tick();
    }
  });
  const finish=button('Use time',()=>{
    const used=secondsGone();
    target().value=used;
    readout.textContent=Math.floor(used/60)+':'+String(used%60).padStart(2,'0');
    stop();toggle.disabled=true;finish.disabled=true;
    notice.textContent='Time entered. Exclude interruptions and check the value before recording.';
  });
  const trace=button('Mark trace start',()=>{
    controls.elements.namedItem('trace').value=secondsGone();
    trace.disabled=true;
    notice.textContent='Trace start marked. The journey timer continues.';
  });
  trace.disabled=true;
  finish.disabled=true;
  const reset=button('Reset timer',()=>{
    stop();elapsed=0;
    finish.disabled=true;
    toggle.disabled=false;
    toggle.textContent='Start';
    readout.classList.remove('warn');
    notice.textContent='Timer reset. Values already entered stay in the form.';
    tick();
  });
  const notice=element('p');
  notice.setAttribute('role','status');
  timers.add(stop);
  add(bar,readout,toggle);
  if(capture)bar.append(trace);
  bar.append(finish,reset);
  return add(element('div'),bar,notice);
}

function lookupPanel(assignment,step,source){
  const {tool,prompt,key}=assignment.lookups[step];
  return section('Lookup '+(step+1)+' · '+tool,
    element('p',prompt+' Cite the evidence and state the next handoff.','prompt'),
    element('p','Start when the prompt is understood and the starting page is interactive. Allow five minutes.'),
    timer('elapsed'+step,'Lookup '+(step+1),300),
    groupControls(lookups.slice(step*2,step*2+2),source),
    tips('Facilitator key · keep private',element('p',key+' Require both the source and the next handoff.')));
}
function questions(assignment,phase,source){
  const form=assignment[phase];
  const list=element('ol');
  const column=form==='A'?0:1;
  for(const [i,task] of (phase==='pre'?before:after).entries()){
    const item=element('li');
    const ask=i===0?(column?'Rebuild the order backwards, starting at success and ending at the initial request.':'Put these five stages in order from the initial request to success.'):rubric[i][column];
    item.append(element('p',ask,'prompt'));
    if(i===0) item.append(element('p','Read this shuffled list · '+assignment.order.join(' · ')));
    item.append(fieldControl(task,source,(phase==='pre'?'Pre':'Post')+' '+task.label));
    list.append(item);
  }
  return section((phase==='pre'?'Before':'After')+' the journey · form '+form,
    element('p','Use no reference material. Accept equivalent spoken answers. Wait until both forms are complete to offer feedback.'),list,
    tips('Grading key · keep private',add(element('ol'),...rubric.map(q=>element('li',q[2])))));
}
function addComparative(source,entry){
  const {plan:assignment}=source;
  entry.append(section('Reference setup',element('p','Use a familiar reference workflow. Offer Microsoft Learn only if the participant has no usual method. Check the assigned order against your session sheet.'),
    groupControls(comparative.slice(0,1),source)));
  entry.append(lookupPanel(assignment,0,source));
  entry.append(questions(assignment,'pre',source));
  entry.append(section('Guided journey · ten minutes',
    element('p','Follow a read-only local file open through Windows.','prompt'),
    element('p','Start timing now. Mark the first deliberate step or playback. Exclude setup and interruptions. The journey clock continues.'),
    timer('elapsed','Journey',600,true),
    element('p','Inspect the sources for a participant, then return to the trace. Open the example in another language. Make a supported edit and simulate. What changed? What actually ran? Use the result to get back to the map.','prompt'),
    element('p','Ask what was easier or harder than the baseline. Record the specific comparison separately. Unsupported praise earns no benefit credit. Note any negative comparison below.'),
    element('p','Bookmark a connection and add “review this handoff”. Complete a check. Refresh, return to the step and locate the note. How was progress earned?','prompt'),
    groupControls(journey,source)));
  entry.append(questions(assignment,'post',source));
  entry.append(lookupPanel(assignment,1,source));
  entry.append(section('Closing questions',element('p','Ask for confidence and open feedback. Keep these observations separate from correctness. A second facilitator must grade ambiguous answers independently. Resolve differences before entering scores.'),
    groupControls(comparative.slice(-2),source)));
}
function startForm(source){
  draft=source;
  const entry=byId('entry');
  const {tier,group,id,plan}=source;
  byId('choose').replaceChildren();
  byId('sessionTitle').textContent=id+' · '+tiers[tier]+' · '+groups[group];
  byId('assignment').replaceChildren(note(source.index<rows.length?'Review the recorded attempt':'Use code '+id+' on the separate observation sheet',tier?
    plan.lookups[0].tool+' first · '+plan.pre+' before and '+plan.post+' after · '+plan.lookups[0].prompt:
    'Record the first obstacle in the participant’s words, omitting personal information. Give no navigation instructions.'));
  entry.replaceChildren(section('Consent and setup',
    check('consent','Consent and retention date agreed. The session is anonymous and uses a fresh profile.',false,true),
    element('p','Record a product failure as an observation. A facilitator interruption or a separate fixture failure requires a clean retry. Preserve a separate log of the reason. Never discard an unsuccessful participant attempt.')));
  if(tier)addComparative(source,entry);
  else entry.append(section('Orientation',
    element('p','Locate the example and the public entry point. Inspect the documentation for the handoff. Where does kernel handling begin, and why are there two interfaces?','prompt'),
    groupControls(formative,source)));
  entry.append(section('First attempt and retries',element('p','A hint ends unaided scoring. Include failures in the denominator.'),groupControls(common,source)));
  let at=0;
  for(const [title,items,description]of [
    ['Access and timing',methods,'Select the methods used. Mark adjusted timing separately if an accommodation altered the timed period.'],
    ['Remediation required',releaseBlocks,'Mark each observed failure. Any of these stops new sessions. Record the issue and resolution in the separate log.'],
    ['Other observations',followup,'Record both benefits and negative comparisons. A technical failure in the product counts toward the outcome.'],
  ]){
    const box=element('div','','checks');
    for(const label of items){
      const key='flag'+at++;
      box.append(check(key,label,source[key]));
    }
    entry.append(section(title,element('p',description),box));
  }
  entry.append(check('agree','Scores and observations checked against the protocol. No names, paths or raw responses entered.',false,true));
  byId('actions').hidden=false;
  byId('commit').textContent=source.index<rows.length?'Save correction':'Record session';
  byId('error').textContent='';
  summarize();
  switchTab('session');
}


function edit(row){
  if(draft||busy)return;
  startForm(row);
}
function next(){
  const c=byId('choose');
  byId('sessionTitle').textContent='Prepare a session';
  c.replaceChildren();
  const current=readiness(rows);
  const limited=rows.length>=maxSessions;
  const blocked=rows.some(hasBlock);
  if(limited||blocked||current.full&&!current.allow){
    c.append(note('Pause for review',limited?'Workbook capacity reached. Export and preserve this cohort.':
      blocked?'A critical observation needs remediation. Record a decision and review the findings before another study.':
        'The formative criterion was missed. Revise the experience and start a separate workbook with fresh participants.',true));
    c.append(button('Review recorded results',()=>switchTab('report')));
    return;
  }
  const tier=Number(current.allow);
  const totals=tier?outcomes(rows).groups:current.groups;
  const s=totals.slice(1);
  const ready=tier&&s.every(g=>g.n>=6);
  c.append(element('p',tier?'Use fresh representatives. Aim for at least six in each audience. Review any uneven outcomes first. Alternate assignments according to the next code in each group.':'Use four sessions per audience. Credible proxies are allowed only at this stage. Record the first obstacle separately.'));
  if(ready)c.append(note('Minimum cohort reached','Review all observations. Any additional sessions must follow the same protocol and be included in the results.'));
  const cards=element('div','','cards');
  for(const [group,label] of groups.entries()){
    const part=s[group];
    const added=tagRows([...rows,{group,tier}]).at(-1);
    const box=card(label,part.n+' / '+(tier?6:4),tier?'Next · '+added.plan.lookups[0].tool+' first, forms '+added.plan.pre+' → '+added.plan.post:'Orientation and evidence');
    if(tier||part.n<4)box.append(button('Prepare '+added.id,()=>{if(!draft&&!busy)startForm(added);},'primary'));
    else box.append(element('p','Group complete','good'));
    cards.append(box);
  }
  c.append(cards);
}
function endForm(){
  for(const stop of timers)stop();
  timers.clear();draft=null;
  for(const id of ['entry','assignment','error'])byId(id).replaceChildren();
  byId('actions').hidden=true;
  byId('reportTitle').textContent='Study results';
  next();summarize();
}
controls.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!draft||busy)return;
  const warning=byId('error');
  busy=true;
  try{
    need(!running,'Stop or pause the running timer before recording');
    const row={group:draft.group,tier:draft.tier};
    for(const f of fields(row.tier)){
      const field=controls.elements.namedItem(f.id);
      row[f.id]=field.type==='checkbox'?Number(field.checked):field.value===''?null:Number(field.value);
    }
    checkRow(row);
    const id=draft.id;
    const edit=draft.index<rows.length;
    if(edit){
      if(!await confirmChange('Correct '+id+'?','Keep the original export and document why this score changed. All later sessions and their assignments will be retained.','Save correction'))return;
      rows=rows.map((old,i)=>i===draft.index?row:old);
    }else rows=accept(rows,row);
    dirty=true;
    endForm();
    switchTab('report');
    message(id+(edit?' corrected.':' recorded.')+' Export to keep the new scores.');
    byId('reportTitle').textContent=id+(edit?' corrected · results':' recorded · results');
    if(hasBlock(row))byId('reportTitle').textContent=id+' · stop and remediate';
  }catch(error){
    warning.textContent=error.message;
    warning.focus();
  }finally{busy=false;}
});
byId('cancel').addEventListener('click',async()=>{
  if(!draft||busy)return;
  if(!await confirmChange('Discard draft?','Only this unsaved draft and its timers will be cleared. Preserve failed attempts in the study.','Discard draft'))return;
  endForm();
  switchTab('session');
});
byId('print').addEventListener('click',()=>{switchTab('report');window.print();});
byId('reset').addEventListener('click',async()=>{
  if(busy)return;
  if(!await confirmChange('Clear workbook?','All '+rows.length+' recorded sessions and any draft in this tab will be cleared. Export first if you need to keep these results.','Clear workbook'))return;
  rows=[];dirty=false;
  byId('reportTitle').textContent='Study results';
  endForm();switchTab('session');
  message('Workbook cleared in this tab. Any files already downloaded remain on disk.');
});
byId('export').addEventListener('click',()=>{
  if(!rows.length||busy)return;
  const text=snapshot(identity,rows);
  decode(identity,text);
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const a=element('a');
  a.href=url;
  a.download='Microsoftica-study-1-'+rows.length+'.json';
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  dirty=false;
  message('Export requested for '+rows.length+' session(s). Check the download before closing.'+(draft?' Your draft is not included.':''));
});
const picker=byId('file');
byId('import').addEventListener('click',()=>{
  if(busy)return;
  if(draft){message('Finish or discard the current draft before opening another workbook.',true);return;}
  picker.value='';
  picker.click();
});
picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];
  if(!file||busy||draft)return;
  busy=true;
  byId('import').disabled=true;
  try{
    need(file.size>0&&file.size<=262144,'File size');
    const copy=decode(identity,await file.text());
    if(rows.length&&!await confirmChange('Replace this workbook?','The file contains '+copy.length+' sessions. Opening it replaces '+rows.length+' in this tab. Export the current workbook first if needed.','Open workbook')){
      message('Import cancelled. Existing records are unchanged.');return;
    }
    rows=copy;dirty=false;
    byId('reportTitle').textContent='Study results';
    endForm();
    message('Opened '+rows.length+' sessions from a matching workbook.');
    switchTab('report');
  }catch{
    message('Cannot open that file. Use a valid protocol 1 workbook for this build, up to 256 KiB. Existing records are unchanged.',true);
  }finally{picker.value='';busy=false;byId('import').disabled=false;}
});
byId('import').disabled=false;
endForm();
switchTab('session',false);
