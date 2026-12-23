import type { KeyboardEvent } from 'react';
import { Icon } from './Icon';
import { BreakableName } from './BreakableName';
import { focusAfterOpen, focusNextFrame } from './focus';
import { useBench } from './session';
import '../styles/map-player.css';

// The full map and the regular timeline use one trace, one clock and
// one selected event. Changing the map's size must never restart either.
export function MapPlayer(){
  const {atlas,state,active,dispatch}=useBench();
  const timeline=atlas.events;
  const here=timeline[active];
  if(!here)return null;
  const node=atlas.node(here.componentId);
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const final=active===timeline.length-1;
  const playText=manual?'Manual':state.playing?'Pause':final?'Replay':active?'Play':'Start';
  function move(index:number){
    if(index>=0&&index<timeline.length)dispatch({type:'step',index});
  }
  function key(event:KeyboardEvent<HTMLButtonElement>,index:number){
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.nativeEvent.isComposing)return;
    const keys={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:timeline.length-1};
    if(!Object.hasOwn(keys,event.key))return;
    event.preventDefault();
    const next=keys[event.key as keyof typeof keys];
    if(next===index||!timeline[next])return;
    event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus({preventScroll:true});
    move(next);
  }
  function fullTrace(){
    dispatch({type:'pause'});
    dispatch({type:'pane',pane:'trace'});
    focusNextFrame(()=>document.querySelector<HTMLButtonElement>('#workpad [data-action=trace]')?.focus());
  }
  const playLabel=manual?'Manual steps · Playback disabled':playText+' map trace';
  return <section className="map-player" aria-label="Map trace" data-layer={node.layer}>
    <div className="mp-toolbar" data-long={timeline.length>10}>
      <div className="mp-controls">
        <button type="button" className="primary" title={playLabel} aria-label={playLabel} aria-disabled={manual}
          onClick={()=>dispatch({type:state.playing?'pause':'play'})}>
          <Icon name={manual?'step':state.playing?'pause':final?'reset':'play'} size={16}/><span>{playText}</span>
        </button>
        <button type="button" aria-label="Previous map step" title="Previous step" aria-disabled={active===0}
          onClick={()=>move(active-1)}><Icon name="back" size={16}/></button>
        <button type="button" aria-label="Next map step" title="Next step" aria-disabled={final}
          onClick={()=>move(active+1)}><Icon name="next" size={16}/></button>
        <button type="button" aria-label="Reset map trace" title="Reset trace"
          onClick={()=>move(0)}><Icon name="reset" size={16}/></button>
        <select value={state.speed} aria-label="Map trace speed" disabled={manual}
          onChange={event=>dispatch({type:'speed',speed:Number(event.target.value)})}>
          {[0.5,1,2].map(speed=><option key={speed} value={speed}>{speed}×</option>)}
        </select>
      </div>
      <fieldset className="mp-steps">
        <legend className="sr">Reference events</legend>
        {timeline.map((event,index)=>{
          const component=atlas.node(event.componentId);
          const title=(index+1)+' · '+component.shortTitle+' · '+event.title;
          return <button key={event.id} type="button" data-layer={component.layer} data-visit={event.id}
            data-passed={index<active} aria-current={index===active?'step':undefined} title={title}
            aria-label={'Map step '+title} tabIndex={index===active?0:-1}
            onClick={()=>move(index)} onKeyDown={e=>key(e,index)}>
            <span>{index+1}</span><b><BreakableName name={component.shortTitle}/></b>
          </button>;
        })}
      </fieldset>
    </div>
    <div className="mp-info">
      <div>
        <b>{active+1} / {timeline.length} · <BreakableName name={node.shortTitle}/></b>
        <small>{here.epistemicLabel} · Simulation only</small>
      </div>
      <p><strong>{here.title}</strong> · {here.summary}</p>
      <div className="mp-actions">
        <button type="button" aria-label="Map step sources" title="Inspect this step’s sources" onClick={()=>{
          dispatch({type:'select',id:here.id,sources:true});
          focusAfterOpen('context');
        }}><Icon name="book" size={16}/><span>Sources</span></button>
        <button type="button" aria-label="Show in trace" title="Restore panels and open the trace" onClick={fullTrace}>
          <Icon name="trace" size={16}/><span>Show in trace</span>
        </button>
      </div>
    </div>
  </section>;
}
