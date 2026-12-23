import {useId,type KeyboardEvent} from 'react';
import {office,stations} from '../../domain/office.ts';
import type {OfficeStep,StationId} from '../../domain/content/catalog-schema.ts';
import {Icon,type Glyph} from './Icon';

const glyphs={
  desk:'pc',lease:'settings',dns:'network',studio:'user',hub:'diagram',branch:'down',upstream:'storage',web:'code',
  dfs:'route',files:'folder',broker:'swap',session:'pc',first:'blocks',second:'blocks',guest:'cube',host:'chip',
} as const satisfies Record<StationId,Glyph>;

// Use the gaps between the four columns for vertical runs and the
// gap below each row for horizontal runs. No path crosses a label.
const point=(key:StationId)=>{
  const number=stations.indexOf(key);
  const x=number%4*200+100;
  return {x,y:Math.floor(number/4)*128+49,port:x<400?x+100:x-100};
};
export function officeWire(left:StationId,right:StationId){
  const a=point(left),b=point(right);
  if(left===right)return 'M'+(a.x+43)+' '+(a.y-16)+'c49 -30 49 56 0 29';
  const dx=a.x<b.x?1:-1;
  const dy=a.y<b.y?1:-1;
  if(a.y===b.y){
    const start=a.x+dx*48;
    const end=b.x-dx*48;
    if(Math.abs(b.x-a.x)===200)return 'M'+start+' '+a.y+'H'+end;
    return 'M'+start+' '+a.y+'H'+(a.x+dx*99)+'V'+(a.y+79)+'H'+(b.x-dx*99)+'V'+b.y+'H'+end;
  }
  const side=a.x===b.x?(a.port>a.x?1:-1):dx;
  const target=a.x===b.x?side:-dx;
  const x=a.x+side*99,final=b.x+target*99;
  const bend=dy===1?a.y+79:a.y-49;
  const via=x===final?'':'V'+bend+'H'+final;
  return 'M'+(a.x+side*48)+' '+a.y+'H'+x+via+'V'+b.y+'H'+(b.x+target*48);
}

function Device({id}:{id:StationId}){
  if(id==='desk')return <g strokeLinejoin="round">
    <path className="o-side" d="M-42 29v-4l34-16 47 8v5L4 37Z"/>
    <path className="o-front" d="m-42 25 34-16 47 8L4 33z"/>
    <path className="o-side" d="m-26 21 13-6 10 2-12 6zM-8 26l14-7 9 2-13 7z"/>
    <path className="o-side" d="m-33-27 6-3 59 9v39l-6 3z"/>
    <path className="o-front" d="m-33-27 59 9v39l-59-9z"/>
    <path className="o-face" d="m-29-22 51 8v30l-51-8z"/>
    <g transform="matrix(1 .15 0 1 -3 -5)">
      <rect x="-20" y="-11" width="27" height="16" rx="1"/>
      <path d="M-20-7H7m-24 4h11m-11 4h7"/>
      <path className="o-side" d="M-2-2h19v12H-2Z"/>
      <path d="m1 1 3 3-3 3m6 0h5"/>
    </g>
  </g>;
  if(id==='guest')return <g strokeLinejoin="round">
    <path className="o-front" d="m-41 13 41-21 41 21v5L0 39-41 18Z"/>
    <path d="m-41 13 41 21 41-21M0 34v5"/>
    <path className="o-side" d="M-28-17 0-31 28-17v29L0 26l-28-14Z"/>
    <path className="o-top" d="M-28-17 0-31 28-17 0-3Z"/>
    <path className="o-front" d="M-28-17 0-3v29l-28-14Z"/>
    <path d="m7 1 14-7v12L7 13ZM-20-4l12 6v10l-12-6zM-16 11l5 2.5"/>
  </g>;
  const controller=id==='studio'||id==='hub';
  const storage=id==='files'||id==='dfs';
  const rack=id==='host'||id==='first'||id==='second'||id==='session';
  const unit=controller?31:rack?32:storage?18:23;
  const left=storage?-39:-32;
  const width=storage?59:46;
  const right=left+width;
  const front=unit+20;
  return <g strokeLinejoin="round" transform={'translate(0 '+(34-unit)+')'}>
    <path className="o-side" d={'M'+right+' -22l24-12v'+front+'l-24 12z'}/>
    <path className="o-top" d={'M'+left+' -22l24-12h'+width+'l-24 12z'}/>
    <path d={'M'+(right+6)+' -20l12-6m-12 5v'+(unit+9)+'m7-'+(unit+12)+'v'+(unit+9)} opacity=".55"/>
    <rect x={left} y="-22" width={width} height={front} rx="2" className="o-front"/>
    {storage?<g>
      {[-34,-21,-8,5].map(v=><g key={v}><rect x={v} y="-16" width="9" height="25" rx="1" className="o-face"/>
        <path d={'M'+(v+3)+' -12v8'} opacity=".6"/><circle cx={v+4.5} cy="5" r="1.3" fill="currentColor"/></g>)}
    </g>:<>
      <rect x="-28" y="-18" width="24" height="21" className="o-face" rx="2"/>
      <g transform="translate(-24 -15)"><Icon name={glyphs[id]} size={16}/></g>
      <path d="M1-15h8M1-11h8M1-7h8" opacity=".65"/>
      <circle cx="2" cy="0" r="1.3" fill="currentColor"/><circle cx="8" cy="0" r="1.3"/>
      <rect x="-28" y="8" width="38" height="7" rx="1" className="o-face"/>
      <path d="M-24 11h8m19 0h3"/>
      {(controller||rack)&&<><rect x="-28" y="18" width="38" height="7" rx="1" className="o-face"/>
        <path d="M-24 21h11m16 0h3"/></>}
    </>}
  </g>;
}
function Machine({id,active,inPath}:{id:StationId;active:boolean;inPath:boolean}){
  const {x,y}=point(id);
  return <g transform={'translate('+x+' '+y+')'} data-zone={office[id].zone} data-on={active} data-in={inPath}>
    <ellipse cy="31" rx={active?54:45} ry="9" fill="currentColor" opacity={active?0.21:0.06}/>
    {active&&<ellipse cy="31" rx="54" ry="9" stroke="currentColor" strokeWidth="1.5" className="o-ring"/>}
    <g className="o-device"><Device id={id}/></g>
  </g>;
}

export function OfficeFloor({steps,at,choose,manual}:{steps:OfficeStep[];at:number;choose(key:StationId):void;manual:boolean}){
  const id=useId().replaceAll(':','');
  const key=steps[at]?.host;
  const route=steps.slice(0,at+1).map(s=>s.host);
  const next=steps[at+1]?.host;
  function nav(e:KeyboardEvent<HTMLButtonElement>,index:number){
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    const offset=({ArrowDown:4,ArrowUp:-4,ArrowRight:1,ArrowLeft:-1,Home:-index,End:stations.length-1-index} as Record<string,number>)[e.key];
    if(offset===undefined)return;
    e.preventDefault();
    e.currentTarget.parentElement?.querySelectorAll('button')[(index+offset+stations.length)%stations.length]?.focus();
  }
  return <fieldset className="office-floor" data-manual={manual}>
    <legend className="sr">Office locations. Use arrow keys to move, Enter to select. Select again for another stop at that location.</legend>
    <svg className="office-drawing" width="800" height="512" viewBox="0 0 800 512" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round">
      <defs>
        <pattern id={id+'grid'} width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r=".92" fill="currentColor" stroke="none"/>
        </pattern>
        <marker id={id+'tip'} markerWidth="6" markerHeight="6" orient="auto" refX="4" refY="3"><path d="M0 0 5 3 0 6 1 3Z" className="o-tip" stroke="none"/></marker>
      </defs>
      <rect width="800" height="512" fill={'url(#'+id+'grid)'} stroke="none" opacity=".27"/>
      <g className="o-grid">
        <path d="M200 49V433M400 49V433M600 49V433M100 128h600M100 256h600M100 384h600" strokeDasharray="3 5"/>
        {stations.map(station=>{
          const {x,y}=point(station);
          return <path key={station} d={'M'+(x===100?100:x-100)+' '+y+'H'+(x===700?700:x+100)}/>;
        })}
        {[128,256,384].flatMap(y=>[200,400,600].map(x=><circle key={x+'-'+y} cx={x} cy={y} r="4.5" className="o-junction"/>))}
      </g>
      {key&&next&&next!==key&&<path d={officeWire(key,next)} strokeDasharray="4 6" className="o-future" strokeWidth="2.6"/>}
      {stations.map(station=><Machine id={station} active={key===station} inPath={steps.some(s=>s.host===station)} key={station}/>)}
      {steps.slice(1,at+1).map((s,i)=>{
        const prev=route[i];
        if(!prev)return null;
        const last=i===at-1;
        const data=officeWire(prev,s.host);
        if(!last&&prev===s.host)return null;
        return <g key={s.heading} className={last?'o-now':'o-earlier'}>
          {last&&<path d={data} strokeWidth="6" className="o-halo"/>}
          <path strokeWidth={last?'3.2':'2'} d={data} pathLength="1" className={last?'o-fly':''} markerEnd={last?'url(#'+id+'tip)':undefined}/>
        </g>;
      })}
    </svg>
    {stations.map((station,i)=>{
      const item=office[station];
      const first=steps.findIndex(s=>s.host===station);
      const count=steps.filter(s=>s.host===station).length;
      const purpose=first===-1?'Explore a related case':count===1?'View step '+(first+1):'Cycle through '+count+' steps';
      return <button type="button" key={station} data-station={station} data-zone={item.zone} aria-pressed={key===station}
        aria-label={item.name+' · '+item.role} title={item.role+' · '+purpose} data-in={first!==-1}
        onClick={()=>choose(station)} onKeyDown={e=>nav(e,i)}>
        <span>{item.name}</span>
      </button>;
    })}
  </fieldset>;
}
