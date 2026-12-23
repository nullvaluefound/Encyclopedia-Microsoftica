import { deviceLabel, wrapLines, wrapWidths, type Machine, type ProgramFrame } from '../../domain/simulation/program.ts';
import '../styles/state-boards.css';

type Scene={m:Machine;frame:ProgramFrame|undefined};
export function WalkBoard({m,frame}:Scene){
  const links=['','M144 48V68H48V86','M144 48V86','M144 48V68H240V86'] as const;
  const before=frame?.before.deviceAt;
  const previous=before!==m.deviceAt?before:undefined;
  const branch=previous===1?m.deviceAt-1:m.deviceAt===1&&previous?previous-1:0;
  const goingUp=m.deviceAt===1;
  const label='Cursor at '+deviceLabel[m.deviceAt]+(previous?', previously at '+deviceLabel[previous]:'');
  return <svg className="walk-board" viewBox="0 0 288 137" role="img" aria-label={label}>
    {links.slice(1).map(d=><path key={d} d={d} stroke="var(--control)" strokeWidth="2" fill="none"/>)}
    {previous&&<path className="walk-highlight" d={branch?links[branch]:previous===2?'M49 86V68H144V86':'M144 86V68H240V86'}
      key={previous+' to '+m.deviceAt} pathLength="1" data-back={goingUp} fill="none" stroke="var(--link)" strokeWidth="3"/>}
    {[1,2,3,4].map(n=>{
      const here=n===m.deviceAt;
      const color=here?'var(--complete)':n===previous?'var(--link)':'var(--ink)';
      return <g key={n} transform={'translate('+(n===1?144:48+(n-2)*96)+' '+(n===1?2:86)+')'}>
        <rect x="-43" width="86" height="46" rx="7" fill={here?'var(--selected)':'var(--panel)'}
          stroke={here||previous===n?color:'var(--control)'} strokeWidth={here?2:1}/>
        <text fill={color} y="19">{deviceLabel[n]}</text>
        <text fill={color} y="35" fontSize="11">{here?'Here · ':n===previous?'From · ':'#'}{n}</text>
      </g>;
    })}
  </svg>;
}
export function MutexBoard({m,frame}:Scene){
  return <div className="program-tiles mutex-board">
    {['Zero','One','Two'].map((name,index)=>{
      const depth=m.locks[index]??0;
      const holder=depth?index===2?'B':'A':'Free';
      return <div key={name} data-lit={!depth} data-change={frame?.step.args[0]===index}>
        <small>Mutex {index}</small><b>{holder}</b>
        <div className="depth-bars" aria-hidden="true">
          {Array.from({length:6},(_,i)=><i key={'level'+String(i)} data-full={i<depth}/>)}
        </div>
        <small>Depth {depth}</small>
      </div>;
    })}
  </div>;
}
export function BoundsBoard({m,frame}:Scene){
  return <div className="bounds-board">
    <div className="program-tiles">{[12,24,36].map((v,i)=>{
      const chosen=m.subscript===5+i;
      const known=i===0?m.low:i===2?m.high:m.low&&m.high;
      const changed=frame?.step.op==='arrayItem'?chosen:i===0?frame?.step.op==='getLow':i===2&&frame?.step.op==='getHigh';
      return <div key={v} data-lit={chosen} data-change={changed}>
        <small>{i===0?'Lower':i===2?'Upper':'Middle'}</small>
        <span>{known?5+i:'?'}</span><b>{chosen?'→ ':''}{v}</b>
      </div>;
    })}</div>
    <small>{m.subscript<0?'No copy requested':(m.subscript<5||m.subscript>7?'Rejected index ':'Last copy at ')+m.subscript}</small>
  </div>;
}
export function BstrBoard({m,frame}:Scene){
  const count=m.units;
  const measuring=frame?.step.op==='countText',scan=frame?.step.op==='scanText';
  return <div className="count-board">
    <div className="program-tiles">{['A','NUL','B',''].map((unit,i)=>{
      const inUse=i<count,end=count!==0&&i===count;
      return <div key={'position'+String(i)} data-lit={inUse&&(measuring||(scan&&i===0))} data-change={scan&&i===1}>
        <small>{inUse?'Data '+i:end?'End':'—'}</small>
        <b>{end?'NUL':inUse?unit:'·'}</b>
      </div>;
    })}</div>
    <small>{!count?'No live copy':scan?'Scan stops at position 1':'Length prefix · '+count*2+' bytes'}</small>
  </div>;
}
export function IndicatorBoard({m}:Scene){
  const hidden=m.progressMode==='Hidden';
  return <div className="progress-demo" data-paused={m.progressMode==='Paused'}>
    <div><div style={{width:m.parts*25+'%'}}/>
      <b>{hidden?'Ready':m.progressMode+' · '+m.parts*25+'%'}</b></div>
    <small>{hidden?'Indicator off':m.parts+' of 4 parts completed'}</small>
  </div>;
}
export function LinesBoard({m}:Scene){
  const text=wrapLines[m.wrapMode]??[];
  return <div className="line-board">
    <svg viewBox="0 0 264 112" role="img" aria-label={'Four-cell column with '+text.length+' lines · '+text.join(' / ')}>
      <rect x="12" y="6" width="96" height="100" rx="4" fill="var(--selected)" stroke="var(--link)" />
      {[1,2,3].map(i=><path key={i} d={'M'+(12+i*24)+' 6v100'} stroke="var(--control)" strokeDasharray="2 3"/>)}
      {text.map((row,j)=><g key={row}>
        {Array.from(row,(char,i)=>({char,x:24+24*i})).map(({char,x})=><text key={x} x={x} y={29+32*j}
          fill={x>108?'var(--warning)':'var(--ink)'}>{char===' '?'·':char}</text>)}
      </g>)}
    </svg>
    <small>{m.measured?'Width '+wrapWidths[m.wrapMode]+' DIPs':'Awaiting metrics'} · Column 32 DIPs</small>
  </div>;
}
