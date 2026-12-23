import { useState } from 'react';
import { ExploreOptions,Probe,Readout } from './FigureControls';
import '../styles/calendar-figures.css';

export function Uptime({budget}:{budget:number}){
  const [position,move]=useState(1536);
  const clock=4294966784+position;
  const low=clock%4294967296;
  const left=budget-position;
  return <Probe summary={'A budget of '+budget+' milliseconds compared with an observed 1,536 ms.'}>
    <svg viewBox="0 0 300 104" className="working-clock" role="img" aria-label={'Rollover after 512 ms. The sample ends after 1,536 ms. Budget '+budget+' ms.'}>
      <path d="M14 28H286M14 70H286" stroke="var(--border)" strokeWidth="8" strokeLinecap="round"/>
      <path d="M14 28H116" stroke="var(--link)" strokeWidth="8" strokeLinecap="round"/>
      <path d={'M14 70H'+(14+272*budget/4096)} stroke="var(--complete)" strokeWidth="8" strokeLinecap="round"/>
      <g fill="var(--ink2)" fontSize="12"><text x="14" y="15">Observed · 1,536 ms</text>
        <text x="14" y="95">Budget · {budget} ms</text>
        <text x="286" y="15" textAnchor="end">4,096 ms</text>
        <text x="56" y="52">32-bit rollover</text>
      </g>
      <path d="M48 20V61" stroke="var(--ink2)" strokeDasharray="3 2" strokeWidth="2"/>
      <circle cx={14+272*position/4096} cy="28" r="6" fill="var(--warning)" stroke="var(--code)" strokeWidth="2"/>
    </svg>
    <label>Probe · {position} ms into the interval
      <input type="range" aria-label="Uptime probe" min={0} max={1536} value={position} onChange={e=>move(e.target.valueAsNumber)}/>
    </label>
    <ExploreOptions title="Compare readings" labels={['Before wrap','Rollover','After wrap','At sample']}
      active={[511,512,513,1536].indexOf(position)} choose={i=>move([511,512,513,1536][i]??0)}/>
    <div className="figure-pair"><div data-active="true"><small>64 bits</small><b>{clock}</b></div>
      <div data-active={position>=512}><small>Low 32 bits</small><b>{low}</b></div></div>
    <Readout label={left>0?'Time left · '+left+' ms':left===0?'Exact deadline':'Expired by '+(-left)+' ms'}>
      The low word {position<512?'will wrap in '+(512-position)+' ms.':'wrapped at 512 ms.'} The full interval still increases.
    </Readout>
  </Probe>;
}
