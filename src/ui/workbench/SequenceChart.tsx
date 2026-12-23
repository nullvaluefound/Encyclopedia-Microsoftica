import {useLayoutEffect, useMemo, useRef, type CSSProperties} from 'react';
import {sequenceChart} from '../../domain/sequence-chart.ts';
import {BreakableName} from './BreakableName';
import {Icon} from './Icon';
import {symbols} from './labels';
import {useBench} from './session';

const letter = (column:number)=>String.fromCharCode(65+column);

export function SequenceChart({open}:{open:(id:string)=>void}) {
  const {atlas,active,state,dispatch}=useBench();
  const {lanes,rows}=useMemo(()=>sequenceChart(atlas),[atlas]);
  const chart=useRef<HTMLOListElement>(null);
  const here=rows[active];

  useLayoutEffect(()=>{
    const list=chart.current;
    if (!list) return;
    const follow=()=>{
      const row=list.children[active];
      if (!row || !list.clientHeight) return;
      const top=row.getBoundingClientRect().top-list.getBoundingClientRect().top;
      if(top<0 || top+row.clientHeight>list.clientHeight)
        list.scrollTop+=top-(list.clientHeight-row.clientHeight)/2;
    };
    follow();
    const observer=new ResizeObserver(follow);
    observer.observe(list);
    return ()=>observer.disconnect();
  },[active]);

  if (!here) return null;
  const {edge,start,end}=here;
  const from=atlas.node(here.event.componentId);
  const to=edge && atlas.node(edge.toId);
  return <section className="sequence" aria-label="Sequence diagram" data-wide={lanes.length>9}
      style={{'--lanes':lanes.length} as CSSProperties}>
    <div className="seq-heading" aria-hidden="true">
      <div className="seq-guide">Step<small>Reading order ↓</small></div>
      {lanes.map((node,index)=><div className="seq-heading-cell" key={node.id} data-layer={node.layer}
        data-active={index===start || index===end} title={node.shortTitle}>
        <Icon name={symbols[node.componentType]} size={16}/>
        <b>{letter(index)}</b><span><BreakableName name={node.shortTitle}/></span>
      </div>)}
    </div>
    <ol ref={chart} className="seq-lines" aria-label="Sequence steps">
      {rows.map(({event,edge,index,start,end,column,span,direction})=>{
        const node=atlas.node(event.componentId);
        const verb=edge?.relationshipType.replaceAll('-',' ')??'end';
        const label=letter(start)+' · '+node.shortTitle+' '+verb+
          (edge?' '+letter(end)+' · '+atlas.node(edge.toId).shortTitle:'');
        return <li key={event.id} data-layer={node.layer}>
          <button type="button" aria-current={active===index?'step':undefined}
            data-future={index>active} aria-label={'Step '+(index+1)+' · '+label+' · '+event.title}
            title={label} onClick={()=>dispatch({type:'step',index})}
            onKeyDown={e=>{
              const keys:Record<string,number>={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:rows.length-1};
              if(!Object.hasOwn(keys,e.key))return;
              e.preventDefault();
              const next=keys[e.key];
              if(next!==undefined)chart.current?.querySelectorAll('button')[next]?.focus();
            }}>
            <span aria-hidden="true" className="seq-verb"><i>{index+1}</i><b>{verb}</b></span>
            <span aria-hidden="true" className="seq-lanes">
              {lanes.map((lane,i)=><i key={lane.id} style={{gridColumn:i+1}}/>)}
              <span className="seq-path" data-direction={direction}
                style={{gridColumn:column+' / span '+span,'--extent':span} as CSSProperties}>
                {edge && direction!=='self'?<span className="seq-arrow">
                  {index===active && state.playing && <i key={state.timerKey}/>}
                </span>:<Icon name={edge?'reset':'check'} size={16}/>}
              </span>
            </span>
          </button>
        </li>;
      })}
    </ol>
    <div className="seq-reading">
      <button type="button" data-layer={from.layer} onClick={()=>open(from.id)}>
        <b>{letter(start)}</b><BreakableName name={from.shortTitle}/>
      </button>
      {edge && to ? <>
        <button className="seq-explain" type="button" title={edge.label}
          aria-label={'Inspect connection · '+edge.label} onClick={()=>open(edge.id)}>
          {edge.relationshipType.replaceAll('-',' ')}<Icon name="arrow" size={16}/>
        </button>
        <button type="button" data-layer={to.layer} onClick={()=>open(to.id)}>
          <b>{letter(end)}</b><BreakableName name={to.shortTitle}/>
        </button>
      </>:<span>End of path</span>}
    </div>
  </section>;
}
