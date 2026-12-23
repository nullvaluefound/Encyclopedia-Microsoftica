import { useMemo, useRef, useState } from 'react';
import { stopMarkers, topicRing, type Bridge, type Topic } from '../../domain/topic-network.ts';

type Dot={angle:number;radius:number};
function polar(angle:number,radius:number){
  return [Math.cos(angle)*radius,Math.sin(angle)*radius].map(n=>Number(n.toFixed(2))).join(',');
}

function sector(begin:number,end:number,r:number){
  return 'M'+polar(begin,r)+' A'+r+','+r+' 0 '+(end-begin>Math.PI?1:0)+' 1 '+polar(end,r);
}
function curve(from:Dot|undefined,to:Dot,lane=0){
  const end=to.angle;
  if(!from)return 'M0,0 Q'+polar(end-.44,115)+' '+polar(end,to.radius);
  const start=from.angle;
  const delta=Math.atan2(Math.sin(end-start),Math.cos(end-start));
  const arc=Math.min(Math.abs(delta)*.44,.31)*Math.sign(delta);
  const inner=114+lane%7*6;
  const left=start+arc;
  const right=start+delta-arc;
  return 'M'+polar(start,from.radius)+' Q'+polar(start,inner)+' '+polar(left,inner)+
    ' A'+inner+','+inner+' 0 0 '+(delta>=0?1:0)+' '+polar(right,inner)+
    ' Q'+polar(end,inner)+' '+polar(end,to.radius);
}

type Props={
  sorted:Topic[]; origin:Topic; target:Topic; routes:Map<string,Bridge[]>;
  step:number; choose(id:string):void;
};

export function TopicRing({origin,target,sorted,routes,step,choose}:Props){
  const {arcs,dots,pitch}=useMemo(()=>topicRing(sorted,origin.id),[sorted,origin]);
  const [previewing,show]=useState<{origin:Topic;target:Topic;step:number;id:string}>();
  const hover=(id:string)=>show(id?{origin,target,step,id}:undefined);
  const hovered=previewing?.origin===origin&&previewing.target===target&&previewing.step===step?previewing.id:'';
  const field=useRef<HTMLFieldSetElement>(null);
  const direct=dots.filter(dot=>routes.get(dot.id)?.length===1);
  const preview=dots.find(dot=>dot.id===hovered);
  const shown=preview??target;
  const path=routes.get(shown.id)??[];
  const point=(id:string)=>dots.find(dot=>dot.id===id);
  const via=path[0]?.shared.length??0;
  const tip=path.length>1?path.length+' stops':via+' shared';
  const markers=stopMarkers(path,id=>point(id)?.angle);
  return <div className="topic-wheel">
    <fieldset className="topic-orbit" ref={field}>
      <legend className="sr">Topics connected to {origin.label}. Use arrow keys to change destination.</legend>
      <svg className="topic-ring" viewBox="-234 -234 468 468" aria-hidden="true">
        <circle cx={0} cy={0} r={127} className="latitude"/>
        <circle cx={0} cy={0} r={174} className="latitude"/>
        <circle cx={0} cy={0} r={195} className="latitude"/>
        {arcs.map(({subject,begin,end},i)=>{
          const [x,y]=polar((begin+end)/2,224).split(',');
          return <g key={subject} data-subject={subject} className="sector">
            <path d={sector(begin,end,209)} strokeWidth="5"/>
            <path d={sector(begin,end,207)} strokeWidth="13" opacity=".1"/>
            <text x={x} y={y} dy={5}>{i+1}</text>
          </g>;
        })}
        <g className="spokes">
          {direct.map(item=><path key={item.id} data-subject={item.group} d={curve(undefined,item)}/>)}
        </g>
        <g key={origin.id+shown.id} className="joined">
          {path.map(({to,from},i)=>{
            const end=point(to.id);
            if(end===undefined)return null;
            return <path key={to.id} data-subject={to.group}
              d={curve(point(from.id),end,i)} data-active={!preview&&i===step} pathLength="1"/>;
          })}
        </g>
        {markers.map(({id,angle,targetAngle,radius,subject})=>
          <path key={id} className="stop-leader" data-subject={subject}
            d={'M'+polar(targetAngle,point(id)?.radius??174)+' L'+polar(angle,radius)}/>)}
        {markers.map(({id,angle,radius,order,subject})=><g key={id} className="stop-number" data-subject={subject}
          transform={'translate('+polar(angle,radius)+')'}>
          <circle r={10}/><text dy="5">{order+1}</text>
        </g>)}
      </svg>
      {dots.map((dot,n)=>{
        const links=routes.get(dot.id)??[];
        const selected=dot.id===target.id;
        const traced=path.some(hop=>hop.to.id===dot.id);
        const name=dot.label+' · '+(links.length===1?'direct':links.length+' stops');
        return <button type="button" className="orbit-topic" key={dot.id} data-subject={dot.group} data-topic={dot.id}
          style={{left:50+100*dot.radius*Math.cos(dot.angle)/468+'%',top:50+100*dot.radius*Math.sin(dot.angle)/468+'%',
            width:(200*dot.radius*pitch/468)+'%',transform:'translate(-50%,-50%) rotate('+(dot.angle+Math.PI/2)+'rad)'}}
          tabIndex={selected?0:-1} aria-pressed={selected} aria-label={name}
          data-direct={links.length===1} data-connected={traced}
          onPointerEnter={event=>{if(event.pointerType==='mouse')hover(dot.id);}}
          onPointerLeave={()=>hover('')}
          onClick={()=>{hover('');choose(dot.id);}}
          onKeyDown={event=>{
            const next={Home:0,End:dots.length-1,ArrowLeft:n-1,ArrowUp:n-1,ArrowRight:n+1,ArrowDown:n+1};
            if(!Object.hasOwn(next,event.key))return;
            event.preventDefault();
            const active=(next[event.key as keyof typeof next]+dots.length)%dots.length;
            const topic=dots[active];
            if(!topic)return;
            hover('');
            choose(topic.id);
            field.current?.querySelectorAll<HTMLButtonElement>('.orbit-topic')[active]?.focus({preventScroll:true});
          }}>
          <span className="topic-point"/>
        </button>;
      })}
      <div className="topic-dial" data-subject={preview?preview.group:origin.group}>
        <small>{preview?'Preview':'Start'}</small>
        <strong>{preview?shown.label:origin.label}</strong>
        <span>{preview?tip:sorted.length+' topics'}</span>
      </div>
    </fieldset>
    <small className="direct-count">{direct.length} direct</small>
    <small className="indirect-count">{dots.length-direct.length} indirect</small>
  </div>;
}
