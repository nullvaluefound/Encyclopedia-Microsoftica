import {strict as assert} from 'node:assert';
import {atlasFor,type Atlas} from '../../src/domain/atlas.ts';
import {predictionSet,predictionQualifier} from '../../src/application/prediction.ts';
import {activityHash} from '../../src/application/activity-link.ts';

// Select a slice from each article. Keep the sample result, explanation,
// practice task and map labels in the checked catalog.
const course=[
  {
    id:'windows', title:'Read the last bytes', value:'256', at:3,
    prompt:'A synchronous file handle has 96 bytes left. Request 256 bytes into a 512-byte buffer. The read succeeds. Does it fill the request?',
    more:'program/windows.python', name:'Trace the file cursor',
    tryIt:'Step through the reads in the twelve-byte file. Which call first changes the file offset?',
  },
  {
    id:'vm-commit', title:'Cross a page boundary', value:'2', at:3,
    prompt:'Start at byte 4,095 of a fresh reservation. Commit two bytes. Each page contains 4,096 bytes and offsets start at zero.',
    more:'story/pages.vm-commit.vm-commit-span', name:'Allocate a large buffer',
    tryIt:'Follow the request into the next page. Compare the commitment step with the first access to the new memory.',
  },
  {
    id:'overlapped-cancel', title:'Race a cancellation', value:'1', at:2,
    prompt:'An eight-byte read is still pending when Windows accepts a cancellation request. The read finishes normally before the cancellation takes effect. Predict the two results in order.',
    more:'experiment/io', name:'Race a pending read',
    tryIt:'Move the cancellation earlier and replay. Which result tells you that it is safe to reuse the read buffer?',
  },
  {
    id:'usb', title:'Query a USB interface', value:'1', at:2,
    prompt:'Interface 2 has alternate settings 0, 1 and 2. Their counts of data endpoints are 0, 1 and 3. Query setting 1 without selecting it on the device.',
    more:'investigate/pipes', name:'Inspect a USB pipe',
    tryIt:'Compare the pipe index and the endpoint address. Which value identifies a pipe for a transfer?',
  },
  {
    id:'keyboard', title:'Translate a key', value:'1', at:2,
    prompt:'An editor receives a left arrow key with no modifiers. In this layout it moves the caret. TranslateMessage returns a nonzero value. What appears in the character queue?',
    more:'experiment/messages', name:'Follow a window message',
    tryIt:'Try a key that produces text and follow the queue. When does a window procedure see the character?',
  },
  {
    id:'texture-levels', title:'Count the texels', value:'0', at:4,
    prompt:'An 8 × 4 texture has a full mip chain. Halve each dimension at every level, stopping each dimension at one. Count the texels in all the levels together.',
    more:'story/frames.texture-levels.dx-texel', name:'Draw a textured scene',
    tryIt:'Compare a texel in the base image with a pixel in a rendered frame. Follow the sampling decision.',
  },
  {
    id:'bstr', title:'Measure a Windows string', value:'3', at:1,
    prompt:'A BSTR holds the letter A, an embedded null and the letter B in that order. What length and data size exclude the final terminator?',
    more:'story/objects.bstr.bstr-new', name:'Follow a COM preview',
    tryIt:'Trace the string into the call. Which step decides how many UTF-16 units the preview keeps?',
  },
  {
    id:'network-order', title:'Write a network port', value:'443', at:1,
    prompt:'A little-endian host prepares port 443. The network field puts the high byte first. What pair of decimal bytes will be stored, in order?',
    more:'story/net.network-order.host-port', name:'Connect a socket',
    tryIt:'Follow the address and port into a socket endpoint. What remains unchanged when only the byte order changes?',
  },
  {
    id:'wmi-results', title:'Keep the last batch', value:'4', at:3,
    prompt:'A result enumerator has A, B and C left. Request four objects with space for all four. The provider returns the remaining objects with WBEM_S_FALSE. What is in the batch?',
    more:'investigate/wmi-query', name:'Choose a WMI query',
    tryIt:'Which part of the query decides the rows available to the enumerator?',
  },
  {
    id:'ad-sites', title:'Compare replication costs', value:'1', at:2,
    prompt:'Studio costs 25 and Archive costs 100. The Gallery link costs twice as much as Studio. Read Gallery’s cost and rank it among the three links.',
    more:'office/replicas.a.domain-copy', name:'Compare directory replicas',
    tryIt:'Follow the change from one directory replica to the next. Can a relative cost predict its arrival time?',
  },
] as const;

const number=(n:number)=>String(n+1).padStart(2,'0');
const letter=(n:number)=>String.fromCharCode(65+n);
const groups=(items:string[],size:number,heading:string,offset:number)=>{
  const pages=[];
  for(let i=0;i<items.length;i+=size){
    const page=offset+Math.floor(i/size);
    pages.push('<section class="sheet"><header><b>Microsoftica · Windows field course</b><span>'+heading+' / '+number(page-1)+'</span></header>'+
      (heading==='Worksheet'?'<p class="sheet-guide">Circle one output. In the atlas, press <b>Ctrl+K</b>, enter the address starting with <b>#/</b>, press <b>Enter</b> and choose <b>Open practice</b>. Write down the input you tested and why it worked.</p>':'')+
      items.slice(i,i+size).join('\n')+'</section>');
  }
  return pages.join('\n');
};

export function fieldCourse(root:Atlas,portable:string,text:(s:string)=>string){
  const data=root.directory.catalog;
  assert(data&&course.length===data.contents.length);
  const questions:string[]=[],keys:string[]=[],items:string[]=[],options:string[]=[];
  const chapter=(fragment:string,label:string,id:string,action:string)=>
    '<div class="open-activity"><a target="_blank" rel="noopener" class="btn" href="'+portable+fragment+'">'+text(label)+' <span aria-hidden="true">↗</span></a>'+
    '<button hidden class="address" type="button" aria-label="Copy link for '+text(action)+' · '+text(id)+'">Copy link</button></div>';
  const cards=course.map(({id,title,value,at,prompt,more,name,tryIt},i)=>{
    const section=data.contents[i];
    assert(section?.sections.some(s=>s.topics.includes(id)),'Check the subject chosen for '+id);
    const path=atlasFor(root,'workflow.'+id);
    const round=predictionSet(path,'python');
    const goal=data.practice[id];
    const item=round?.cases.find(c=>c.value===value);
    assert(round&&item&&goal&&path.chapter?.lab.parameter);
    const fragment='#/investigate/'+id;
    const label=text(title);
    const head='<b>'+number(i)+'</b><span>'+label+'</span>';
    const emphasis='<span class="meta">'+text(section.title)+'</span><h3 tabindex="-1">'+label+'</h3>';
    items.push('<button type="button" data-show="'+id+'">'+head+'<span class="done" aria-label="Correct" hidden>✓</span></button>');
    options.push('<option value="'+id+'">'+number(i)+' · '+label+'</option>');
    const slice=path.events.slice(at,at+3);
    assert.equal(slice.length,3);
    const steps=slice.map((e,k)=>{
      const node=path.node(e.componentId);
      const route=activityHash({type:'timeline',event:e.id,style:'handoff'});
      return {name:text(node.shortTitle),id:node.id,layer:node.layer,title:text(e.title),summary:text(e.summary),route,order:k+at+1};
    });
    const diagram=steps.map(step=>
      '<button type="button" class="stop" data-layer="'+text(step.layer)+'" data-order="'+step.order+'" aria-pressed="false">'+
      '<small>Step '+step.order+'</small><b>'+step.name+'</b></button>').join('<i aria-hidden="true"></i>');
    const captions=steps.map(step=>'<div class="stop-text" data-order="'+step.order+'"><strong>'+step.title+'</strong> '+
      step.summary+'<a target="_blank" rel="noopener" href="'+portable+step.route+'">Open step '+step.order+' ↗</a></div>').join('');
    // Change the answer positions across the course. The paper key and
    // interactive response both use the resulting display order.
    const position=[2,0,1,2,1,0,2,3,0,1][i];
    assert(position!==undefined&&position>=0&&position<round.answers.length,'Check the answer position for '+id);
    const offset=(round.answers.indexOf(item)+round.answers.length-position)%round.answers.length;
    const ordered=[...round.answers.slice(offset),...round.answers.slice(0,offset)];
    const show=(option:typeof item)=>{
      const qualifier=predictionQualifier(path,option);
      return text((qualifier?qualifier+' · ':'')+option.output);
    };
    const correct=ordered.indexOf(item);
    assert.equal(correct,position);
    const choices=ordered.map((choice,k)=>'<button type="button" data-choice="'+k+'" data-label="'+text(choice.label)+'">'+
      '<span class="letter">'+letter(k)+'</span><code>'+show(choice)+'</code><span class="mark"></span></button>').join('');
    const response='<span class="solution"><b>'+letter(correct)+' · '+text(item.label)+'</b> <code>'+show(item)+'</code></span>'+
      '<p>'+text(item.explanation)+'</p>';
    const step1='<p>'+text(prompt)+'</p>';
    const step2='<p>'+text(goal.goal)+'</p>';
    questions.push('<article><h3>'+number(i)+' · '+label+'</h3><span class="meta">'+text(section.title)+'</span>'+
      '<div class="paper-stops">'+steps.map(step=>'<span>'+step.name+'</span>').join('<b aria-hidden="true">→</b>')+'</div>'+
      '<p class="step"><b>Predict</b> · '+text(path.call)+'</p>'+step1+
      '<ol type="A">'+ordered.map(c=>'<li>'+show(c)+'</li>').join('')+'</ol>'+
      '<p class="step"><b>Test</b> · '+fragment+'</p>'+step2+'<div class="write">My input and reason</div></article>');
    keys.push('<article><h3>'+number(i)+' · '+label+'</h3>'+response+'<p><b>Practice · '+text(path.chapter.lab.parameter)+' = '+text(goal.answer)+'</b>. '+text(goal.why)+'</p></article>');
    return '<article class="lesson" data-unit="'+id+'" data-answer="'+correct+'" data-input="'+text(item.label)+'">'+
      '<div class="lesson-intro"><div>'+emphasis+'</div><small>Lesson '+(i+1)+' of '+course.length+'</small></div>'+
      '<div class="case"><div><h4>1. Predict the output</h4><code class="api">'+text(path.call)+'</code>'+step1+'</div>'+
      '<fieldset aria-label="Predictions for '+label+'" class="answers">'+choices+'</fieldset></div>'+
      '<div class="feedback" tabindex="-1" aria-labelledby="feedback-'+id+'" role="region">'+
      '<strong class="verdict" id="feedback-'+id+'">Explanation</strong>'+response+
      '<p class="alternative"></p><button type="button" class="again">Try again</button></div>'+
      '<div class="course-map"><h4>2. Follow the reference path</h4>'+
      '<p>Choose a step from the article. Its example may use a different input.</p>'+
      '<div class="stops">'+diagram+'</div><div aria-live="polite" class="captions">'+captions+'</div></div>'+
      '<div class="try"><div><h4>3. Change the input</h4>'+step2+'<p>Choose <strong>Open practice</strong> in the investigation.</p>'+
      chapter(fragment,'Open investigation',title,'investigation')+'</div>'+
      '<div><h4>4. Use it elsewhere</h4><p>'+text(tryIt)+'</p>'+chapter('#/'+more,name,title,name)+'</div></div>'+
      '<div class="page-actions"><button type="button" data-show="'+(course.at(i-1)?.id??'')+'">← Previous</button>'+
      '<button type="button" data-show="'+course[(i+1)%course.length].id+'">'+
      (i+1===course.length?'First lesson':'Next lesson')+' →</button></div></article>';
  });
  return {
    STEPS:items.join('\n'),LESSONS:cards.join('\n'),UNITS:options.join(''),
    SHEETS:groups(questions,2,'Worksheet',1)+groups(keys,5,'Answer key',1+Math.ceil(course.length/2)),
  };
}
