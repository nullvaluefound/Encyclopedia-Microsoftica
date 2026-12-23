import { useEffect, useMemo, useRef, useState } from 'react';
import { subjects, topicNetwork, type Topic } from '../../domain/topic-network.ts';
import { dialogOpener, focusAfterOpen, focusNextFrame } from './focus';
import { Dialog } from './Controls';
import { GuideButton } from './GuideButton';
import { TopicFinder } from './TopicFinder';
import { Icon } from './Icon';
import { symbols } from './labels';
import { TopicRing } from './TopicRing';
import { useBench } from './session';
import '../styles/topic-network.css';

type Position={origin:string;target:string};
type Chosen=Position&{step:number;via:Record<number,string>};

export default function TopicNetwork({close}:{close():void}){
  const {atlas,state,dispatch,env}=useBench();
  const net=useMemo(()=>topicNetwork(atlas.directory),[atlas.directory]);
  const home=atlas.workflow.id;
  const init=(id:string):Chosen=>({origin:id,target:net.adjacent.get(id)?.[0]?.to.id??'',step:0,via:{}});
  const [selection,set]=useState(()=>init(home));
  const [history,remember]=useState<Chosen[]>([]);
  const [playing,play]=useState(false);
  const [finding,find]=useState<'start'|'end'>();
  const destination=useRef<HTMLHeadingElement>(null);
  const {origin,target,step,via}=selection;
  const first=net.topics.get(origin);
  const last=net.topics.get(target);
  const paths=useMemo(()=>net.routes(origin),[net,origin]);
  const path=paths.get(target)??[];
  const current=path[step];
  const bridges=path.map((hop,i)=>hop.shared.find(n=>n.id===via[i])??hop.shared[0]);
  const node=bridges[step];
  const manual=state.discrete||state.reduced||!!state.study.preferences?.reduceMotion;
  const final=step+1>=path.length;
  const running=playing&&!manual&&!final;
  useEffect(()=>{
    if(manual||final)play(false);
    if(!running)return;
    return env.later(()=>set({...selection,step:selection.step+1}),2500/state.speed);
  },[manual,running,env,selection,state.speed,final]);
  useEffect(()=>{
    if(!running)return;
    const hidden=()=>{if(document.hidden)play(false);};
    document.addEventListener('visibilitychange',hidden);
    return ()=>document.removeEventListener('visibilitychange',hidden);
  },[running]);
  if(!first||!last||!current||!node)return <p>No other maps in this edition.</p>;
  function visit(next:Chosen){
    set(next);
    play(false);
  }
  const move=(step:number)=>visit({...selection,step});
  function choose(target:string){
    if(origin===target)return;
    visit({origin,target,step:0,via:{}});
  }
  function center(id:string,retain=false){
    if(id===origin)return;
    remember([...history.slice(-99),selection]);
    visit(id===target?{origin:target,target:origin,step:0,via:{}}:retain?{origin:id,target,step:0,via:{}}:init(id));
  }
  function findButton(endpoint:'start'|'end'){
    const label=endpoint==='start'?'Find a starting topic':'Find a destination';
    return <button type="button" aria-label={label} title={label} aria-haspopup="dialog"
      onClick={dialogOpener(()=>{play(false);find(endpoint);})}>
      <Icon name="search" size={16}/>
    </button>;
  }
  function pick(id:string){
    if(finding==='start')center(id,true);
    else choose(id);
    find(undefined);
    focusNextFrame(()=>{
      destination.current?.focus({preventScroll:true});
      destination.current?.scrollIntoView({block:'nearest'});
    });
  }
  function previous(){
    const prior=history.at(-1);
    if(!prior)return;
    remember(history.slice(0,-1));
    visit(prior);
  }
  function open(id:string,selectedId?:string){
    close();
    dispatch({type:'topic',id,pane:selectedId?'context':'architecture',tab:'Overview',...(selectedId?{selectedId}:{})});
    focusAfterOpen(selectedId?'context':'map');
  }
  const groups=subjects.map(subject=>({
    subject,items:net.sorted.filter(t=>t.id!==origin&&t.group===subject),
  })).filter(group=>group.items.length);
  const distance=(topic:Topic)=>paths.get(topic.id)?.length??0;
  return <div className="topic-network">
    <p>Pick a dot or search either end of a route. Each line connects topics through a shared component. Follow them in reading order, independent of runtime calls.</p>
    <div className="topic-selectors">
      <button type="button" aria-label="Previous starting topic" title="Previous starting topic"
        onClick={previous} aria-disabled={!history.length}><Icon name="back"/></button>
      <div className="endpoint-field">
      <label>Start
        <select value={origin} title={first.label} aria-label="Starting topic" onChange={e=>center(e.target.value,true)}>
          {net.sorted.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>{findButton('start')}
      </div>
      <button type="button" aria-label="Swap topics" title="Swap topics" onClick={()=>center(target)}>
        <Icon name="swap"/>
      </button>
      <div className="endpoint-field">
      <label>Destination
        <select value={target} title={last.label} aria-label="Destination topic" onChange={e=>choose(e.target.value)}>
          {groups.map(({subject,items})=><optgroup key={subject} label={subject}>
            {items.map(topic=><option key={topic.id} value={topic.id}>
              {topic.label} · {distance(topic)===1?'Direct':distance(topic)+' stops'}
            </option>)}
          </optgroup>)}
        </select>
      </label>{findButton('end')}
      </div>
      <button type="button" aria-label="Return to current topic" title="Return to current topic"
        onClick={()=>{remember([]);visit(init(home));}}><Icon name="home"/></button>
    </div>
    <div className="network-layout">
      <div className="topic-chart">
        <TopicRing sorted={net.sorted} origin={first} target={last} step={step} routes={paths} choose={choose}/>
        <fieldset className="subject-picker">
          <legend className="sr">Select the next destination in a group</legend>
          {groups.map(({subject,items},i)=>{
            const ranked=[...items].sort((a,b)=>distance(a)-distance(b));
            const index=ranked.findIndex(item=>item.id===target);
            const next=ranked[(index+1)%ranked.length];
            if(!next)return null;
            return <button data-subject={subject} type="button" key={subject} aria-pressed={subject===last.group}
              title={'Select '+next.label} aria-label={subject+' · Select '+next.label}
              onClick={()=>choose(next.id)}><i>{i+1}</i>{subject}</button>;
          })}
        </fieldset>
      </div>
      <section className="topic-path" aria-label="Shared components">
        <div className="destination-summary" data-subject={last.group}>
          <small>{path.length===1?'Direct connection':'Shortest route · '+path.length+' stops'}</small>
          <h3 tabIndex={-1} ref={destination}>{last.label}<span className="sr"> from {first.label}</span></h3>
          <p>{atlas.directory.slices.get(target)?.records.workflows[0]?.title}</p>
          <div className="actions">
            <button type="button" className="primary" onClick={()=>open(last.id)}><Icon name="diagram"/>Open map</button>
            <button type="button" onClick={()=>center(last.id)}><Icon name="compass"/>Start here</button>
            <GuideButton label="Route guide" beforeOpen={()=>play(false)}
              selection={{
                title:first.label+' → '+last.label,ids:[origin,...path.map(hop=>hop.to.id)],
                connections:new Map(path.map(({from,to},i)=>[to.id,{from:from.id,component:bridges[i]?.id??''}])),
              }}/>
          </div>
        </div>
        {path.length>1&&<div className="route-stops">
          <button type="button" onClick={()=>{if(manual)return;if(final)move(0);play(!running);}}
            disabled={manual} aria-label={manual?'Playback disabled for reduced motion':running?'Pause route':final?'Replay route':'Play route'}>
            <Icon name={running?'pause':final?'reset':'play'} size={16}/>
          </button>
          {path.map(({to},i)=><button type="button" key={to.id}
            aria-current={i===step?'step':undefined} onClick={()=>move(i)}
            aria-label={'Stop '+(i+1)+' · '+to.label} title={to.label}>{i+1}</button>)}
          {manual&&<small>Choose a numbered stop to step through.</small>}
        </div>}
        <div className="route-bridge">
          <div className="topic-hop" role="status">
            {path.length>1&&<small>Stop {step+1} of {path.length}</small>}
            <b>{current.from.label} <Icon name="next" size={16}/> {current.to.label}</b>
            <span className="sr">via {node.title}</span>
          </div>
          {current.shared.length===1?<div>
            <small>Shared component</small><b className="shared-title">{node.title}</b>
          </div>:<label>{current.shared.length} shared components
              <select value={node.id} title={node.title} aria-label="Shared component" onChange={e=>visit({...selection,via:{...via,[step]:e.target.value}})}>
                {current.shared.map(item=><option key={item.id} value={item.id} title={item.title} aria-label={item.title}>
                  {item.title.length>24?item.shortTitle:item.title}
                </option>)}
              </select>
          </label>}
          {current.shared.length>1&&node.title.length>24&&<b className="shared-caption">{node.title}</b>}
          <p>{node.responsibility}</p>
          <small>Inspect this component in either topic</small>
          <div className="actions">
            {[current.from,current.to].map(item=><button key={item.id} type="button" data-subject={item.group}
              onClick={()=>open(item.id,node.id)}><Icon name={symbols[node.componentType]} size={16}/>{item.label}</button>)}
          </div>
        </div>
        {path.length>1&&<details className="route-overview">
          <summary>All {path.length} connections</summary>
          <ol>{path.map(({from,to},i)=><li key={to.id}>
            <button type="button" aria-current={i===step?'step':undefined} onClick={()=>move(i)}>
              <span>{i+1}</span>
              <span>{from.label} → {to.label}<small>via {bridges[i]?.title}</small></span>
            </button>
          </li>)}</ol>
        </details>}
      </section>
    </div>
    {finding&&<Dialog title={finding==='start'?'Find a starting topic':'Find a destination'} close={()=>find(undefined)}>
      <TopicFinder sorted={net.sorted} directory={atlas.directory} paths={paths}
        start={finding==='start'} origin={origin} target={target} choose={pick}/>
    </Dialog>}
  </div>;
}
