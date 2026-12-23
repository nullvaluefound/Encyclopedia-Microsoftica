import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildGuide,cite,guideEntry,guideText,maxSheets,type Guide,type GuideSelection } from '../../domain/study-guide.ts';
import type { Language } from '../../domain/simulation/recognizer.ts';
import { Icon } from './Icon';
import { useBench } from './session';
import '../styles/study-guide.css';

function LessonSheets({book}:{book:Guide}){
  return <div className="sheet-book">
    <header>
      <div>Microsoftica · Study guide</div>
      <h3>{book.title}</h3>
      <p>Catalog dated {book.reviewed} · Teaching models · Simulation only</p>
      {book.hasNotes&&<strong>Includes personal notes. Keep this copy private.</strong>}
    </header>
    {book.sheets.map(({code,...row},index)=><article key={row.id}>
      <span className="sheet-caption">{String(index+1).padStart(2,'0')} · {row.topicLabel} · {row.trust}</span>
      <h4>{row.caption}</h4>
      {row.scenario!==row.topicLabel&&row.scenario!==row.caption&&<small>{row.scenario}</small>}
      <p><b>{row.intro}</b><span className="sheet-cite">{cite(row.refs)}</span></p>
      {row.fact&&<p>{row.fact}</p>}
      {row.connection&&<div className="sheet-chain" data-connection="">
        <b>Shared with {row.connection.from} · {row.connection.title}</b>
        <div>{row.connection.responsibility}<span className="sheet-cite">{cite(row.connection.refs)}</span></div>
      </div>}
      {row.routeLinks&&<ol className="sheet-links">
        {row.routeLinks.map(link=><li key={link.arrow}>
          <strong>{link.arrow}</strong>
          <p>{link.text}<span className="sheet-cite">{cite(link.refs)}</span></p>
        </li>)}
      </ol>}
      {row.steps.length>0&&<div className="sheet-chain">
        <b>Trace</b> {row.steps.join(' → ')}
      </div>}
      {row.limit&&<p><b>Scope</b> {row.limit}</p>}
      {code&&<section className="sheet-example">
        <h5>{code.helper?'Teaching helper':'Practice'} · {code.title} · {code.language}<span className="sheet-cite">{cite(code.refs)}</span></h5>
        <p>{code.assumption}</p>
        <pre><code>{code.text}</code></pre>
        <p><b>Input</b> {code.guide.input}</p>
        <p><b>Result</b> {code.guide.result}</p>
        <p><b>Try it</b> {code.task}</p>
      </section>}
      {row.note&&<section className="sheet-note"><h5>Personal note · Unreviewed</h5><p dir="auto">{row.note}</p></section>}
    </article>)}
    {!!book.checks.length&&<section className="sheet-questions">
      <h4>Questions</h4>
      {book.checks.map((check,i)=><section key={check.id}>
        <p><b>{i+1}. {check.prompt}</b></p>
        <ol type="A">{check.choices.map(choice=><li key={choice}>{choice}</li>)}</ol>
      </section>)}
    </section>}
    {book.checks[0]?.solution&&<section className="sheet-key">
      <h4>Answer key</h4>
      {book.checks.map(({id,solution},i)=>solution&&<p key={id}><b>{i+1}. {solution.answer}</b> · {solution.why}
        <span className="sheet-cite">{cite(solution.refs)}</span></p>)}
    </section>}
    <section className="sheet-references">
      <h4>References</h4>
      {book.sources.map((s,i)=><p key={s.id}>
        <b>[{i+1}] {s.title}</b> · {s.locator}
        <span>{s.url}</span>
      </p>)}
    </section>
  </div>;
}

export default function StudyGuide({selection}:{selection:GuideSelection}){
  const {atlas,state,env,current}=useBench();
  const items=selection.ids.slice(0,maxSheets).flatMap(id=>{
    const item=guideEntry(atlas,id,selection.byId?.get(id)??selection.topic,state.study.artifacts[id]?.walk);
    return item?[{id,label:item.route?'Study route':item.atlas.label,caption:item.caption}]:[];
  });
  const [include,setInclude]=useState(()=>items.map(entry=>entry.id));
  const [language,setLanguage]=useState(atlas.example(current.exampleId).language);
  const [checks,ask]=useState(true);
  const [examples,illustrate]=useState(true);
  const [answers,solve]=useState(true);
  const [notes,personalize]=useState(false);
  const [message,announce]=useState('');
  const [failed,warn]=useState('');
  const sheet=useRef<HTMLElement>(null);
  const {artifacts}=state.study;
  const book=useMemo(()=>buildGuide(atlas,artifacts,{
    ...selection,ids:selection.ids.filter(id=>include.includes(id)),
  },{examples,checks,answers,notes,language}),[atlas,artifacts,selection,include,examples,checks,answers,notes,language]);
  const saved=include.filter(id=>artifacts[id]?.note).length;
  const count=book.sheets.length;
  function update(){
    announce('');warn('');
    sheet.current?.scrollTo({top:0});
  }
  function output(print:boolean){
    try {
      warn('');announce('');
      if(print)window.print();
      else{
        env.download(guideText(book),'guide');
        announce('Requested microsoftica-study-guide.txt from your browser.');
      }
    }catch{
      warn(print?'Printing is unavailable. Try Download text.':'Download unavailable. Print or copy the preview.');
    }
  }
  return <div className="guide-layout">
    <div className="guide-options">
      <div>
        <b>{selection.title}</b>
        <p>Use the published examples and references. Your edits, results and scores stay out of the guide.</p>
      </div>
      {items.length>1&&<details open={items.length<=5}>
        <summary>Entries · {count} of {items.length}</summary>
        {items.map(({id,caption,label})=><label key={id}>
          <input type="checkbox" checked={include.includes(id)}
            onChange={e=>{
              update();personalize(false);
              setInclude(e.target.checked?[...include,id]:include.filter(key=>key!==id));
            }}/><span>{label}<small>{caption}</small></span>
        </label>)}
      </details>}
      {include.some(id=>artifacts[id]?.walk)&&<p>Study routes list their links, directions and references. Each arrow shows the published direction.</p>}
      {include.some(id=>!artifacts[id]?.walk)&&<fieldset>
        <legend>One per topic</legend>
        <label><input type="checkbox" checked={examples} onChange={e=>{update();illustrate(e.target.checked);}}/>Starter example</label>
        {examples&&<select aria-label="Guide language" value={language}
          onChange={e=>{update();setLanguage(e.target.value as Language);}}>
          {atlas.records.languageExamples.map(e=><option key={e.id} value={e.language}>{e.title}</option>)}
        </select>}
        <label><input type="checkbox" checked={checks} onChange={e=>{update();ask(e.target.checked);}}/>Practice question</label>
        {checks&&<label><input type="checkbox" checked={answers} onChange={e=>{update();solve(e.target.checked);}}/>Answer key</label>}
      </fieldset>}
      {saved>0&&<div className="guide-private">
        <label><input type="checkbox" checked={notes} onChange={e=>{update();personalize(e.target.checked);}}/>Include my notes ({saved})</label>
        <small>{notes?'Your private notes will appear in the output.':'Notes are excluded. Changing entries clears this choice.'}</small>
      </div>}
    </div>
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll the preview without changing options. */}
    <section aria-label="Guide preview" className="guide-preview" tabIndex={0} ref={sheet}>
      {count?<LessonSheets book={book}/>:<p>Choose at least one entry to preview your guide.</p>}
    </section>
    <div className="guide-actions">
      <div role="status">{message||<>{count} {count===1?'entry':'entries'} · {book.sources.length} references · {book.hasNotes?'With personal notes':'No personal notes'}</>}</div>
      <div>
        <button type="button" disabled={!count} onClick={()=>output(false)}><Icon name="book" size={16}/>Download text</button>
        <button type="button" disabled={!count} className="primary" onClick={()=>output(true)}>Print / Save PDF</button>
      </div>
      {failed&&<p role="alert">{failed}</p>}
    </div>
    {count>0&&createPortal(<div className="paper-copy" aria-hidden="true"><LessonSheets book={book}/></div>,document.body)}
  </div>;
}
