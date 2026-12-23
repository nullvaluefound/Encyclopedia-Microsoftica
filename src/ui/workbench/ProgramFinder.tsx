import {useEffect,useRef,useState} from 'react';
import type {Program} from '../../domain/content/catalog-schema.ts';
import {programRows,type Filter} from '../../application/program-assist.ts';
import {Dialog} from './Controls';
import {usePages} from './CoursePages';
import {Icon} from './Icon';
import {useBench} from './session';

export function ProgramFinder({current,choose,close}:{current:Program;choose(id:string):void;close():void}){
  const {atlas,state}=useBench();
  const [query,type]=useState('');
  const [filter,select]=useState<Filter>('all');
  const field=useRef<HTMLInputElement>(null);
  const items=atlas.directory.catalog?.programs??[];
  const rows=programRows(items,state.study.programGoals,state.programDrafts,query,filter);
  const {page,top,bottom}=usePages(rows,6,'lab results',JSON.stringify([query,filter]));
  useEffect(()=>{field.current?.focus();},[]);
  return <Dialog title="Browse multi-call labs" close={close}>
    <div className="program-finder">
      <div className="program-find">
        <input type="search" ref={field} value={query} onChange={e=>type(e.currentTarget.value)}
          placeholder="Search by API, task or topic…" aria-label="Find a multi-call lab" maxLength={100}
          onKeyDown={e=>{
            if(e.key==='Enter'&&!e.nativeEvent.isComposing&&rows.length===1&&rows[0]){e.preventDefault();choose(rows[0].program.id);}
          }}/>
        <select aria-label="Show labs" value={filter} onChange={e=>select(e.currentTarget.value as Filter)}>
          <option value="all">All labs</option>
          <option value="drafts">Edited in this tab</option>
          <option value="unfinished">Unfinished</option>
          <option value="complete">Goal met</option>
        </select>
      </div>
      <div className="program-results">
        <span role="status">{rows.length} {rows.length===1?'lab':'labs'} found</span>
        {top}
      </div>
      {page.map(({program,index,names,done,changed})=>
        <button className="program-result" type="button" key={program.id}
          aria-current={current.id===program.id?'true':undefined} onClick={()=>choose(program.id)}>
          <span>{index+1}</span>
          <span>
            <b>{program.title}</b>
            <small>{program.description}</small>
            <code>{names.join(' · ')}</code>
            {(done||changed||current.id===program.id)&&<strong>
              {[current.id===program.id?'Current lab':'',changed?'Edited':'',done?'Goal met':''].filter(Boolean).join(' · ')}
            </strong>}
          </span>
          <Icon name={done?'check':'next'} size={16}/>
        </button>)}
      {!rows.length&&<p>Try another term or filter. <button type="button" onClick={()=>{
        type('');select('all');field.current?.focus();
      }}>Show all labs</button></p>}
      {bottom}
    </div>
  </Dialog>;
}
