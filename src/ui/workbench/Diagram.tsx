import { focusNextFrame } from './focus';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { selectedComponent, type Component, type Edge, type Projection } from '../../domain/atlas.ts';
import { groupedFigure, overviewFigure, roundedWire, sequenceFigure } from '../../domain/diagram.ts';
import { Icon, type Glyph } from './Icon';
import { BreakableName } from './BreakableName';
import { useMap } from './map-context';
import { layerLabels, symbols } from './labels';
import '../styles/journey.css';
import { NodePreview } from './NodePreview';

type Props={projection:Projection; inspect(id:string):void};
const bands:[string,string,Glyph][] = [
  ['User mode','Applications','user'],['Native API','& subsystems','cube'],['System call','boundary','shield'],
  ['Executive','& kernel','settings'],['Kernel mode','drivers','drive'],['Hardware','','chip'],
];
const hardware:Record<string,Glyph> = {cpu:'chip',ram:'ram',disk:'storage',nic:'network',gpu:'gpu',device:'usb'};
const details:Record<string,string> = {
  application:'Desktop · .NET',svchost:'svchost.exe',shell:'cmd · PowerShell',subsystems:'WOW64 · WSL',
  win32:'kernel32.dll', ntdll:'ntdll.dll', com:'ole32 · rpcrt4', runtime:'.NET · UCRT',
  'file-system-driver':'NTFS · ReFS','network-driver':'NDIS','storage-driver':'Storport','display-driver':'WDDM',
  bus:'PCI · USB',filter:'Upper · lower',disk:'NVMe · SSD',nic:'NIC',device:'USB · HID',
};
const keyOf=(id:string)=>id.slice('component.'.length);
function begin(motion:SVGElement|null) {
  (motion as SVGAnimateMotionElement|null)?.beginElement?.();
}
function describe(edge:Edge,get:(id:string)=>Component) {
  return get(edge.fromId).title+' → '+get(edge.toId).title+' · '+edge.label;
}

// Give each branch a labeled, unscaled target on small touch screens.
// A separate list retains links between neighbors and parallel branches.
export function CompactGraph({projection,inspect}:Props) {
  const {atlas,current,dispatch}=useMap();
  const selected=selectedComponent(atlas,current.selectedId);
  const event=atlas.event(current.traceId);
  const anchor=current.graphId;
  const center=projection.nodes.find(node=>node.id===anchor);
  const branches=projection.nodes.filter(node=>node!==center);
  const cross=projection.edges.filter(link=>link.fromId!==anchor&&link.toId!==anchor);
  const nodeButton=(node:Component)=><button type="button" data-node-id={node.id} data-layer={node.layer}
    data-context={projection.contextOnly.has(node.id)} aria-description={(projection.contextOnly.has(node.id)?'Context only · ':'')+node.epistemicLabel}
    data-trace={event.componentId===node.id} className="branch-node" aria-pressed={selected===node.id}
    onClick={()=>inspect(node.id)}><b>{node.shortTitle}</b>
    <small>{event.componentId===node.id && '● Trace · '}{layerLabels[node.layer][0]}</small>
  </button>;
  return <div data-view="graph" className="compact-graph">
    {center ? <div className="branch-center">{nodeButton(center)}</div> : <p>Center hidden by filters</p>}
    {branches.length>0 && <ul>{branches.map(node=>{
      const links=projection.edges.filter(link=>link.fromId===node.id&&link.toId===anchor || link.fromId===anchor&&link.toId===node.id);
      return <li key={node.id}>
        <span className="branch-arrows">{links.map(link=>
          <button type="button" key={link.id} data-edge-id={link.id} data-from={link.fromId} data-to={link.toId}
            data-trace={link.id===event.relationshipId} aria-pressed={current.selectedId===link.id}
            aria-label={describe(link,atlas.node)} onClick={()=>inspect(link.id)}>
            <Icon name={link.toId===anchor?'back':'next'} size={18}/>{link.relationshipType}
          </button>)}</span>
        {nodeButton(node)}
        <button className="recenter" type="button" aria-label={`Center on ${node.title}`}
          onClick={()=>{
            dispatch({type:'select',id:node.id,preservePane:true});
            dispatch({type:'view',projection:'graph'});
            focusNextFrame(()=>document.querySelector<HTMLButtonElement>('.branch-center button')?.focus());
          }}><Icon name="graph" size={18}/><small>Center</small></button>
      </li>;
    })}</ul>}
    {cross.length>0 && <div className="layer-routes"><h3>Between neighbors</h3>
      {cross.map(link=><button type="button" key={link.id} data-edge-id={link.id} data-from={link.fromId} data-to={link.toId}
        data-trace={link.id===event.relationshipId} aria-pressed={current.selectedId===link.id}
        onClick={()=>inspect(link.id)}>
        <b>{atlas.node(link.fromId).shortTitle} → {atlas.node(link.toId).shortTitle}</b><small>{link.label}</small>
      </button>)}
    </div>}
  </div>;
}

export function CompactLayers({projection,inspect}:Props) {
  const {atlas,current,landing}=useMap();
  const selected=selectedComponent(atlas,current.selectedId);
  const event=atlas.event(current.traceId);
  const overview=atlas.chapter?.id==='windows';
  const order=overview ? atlas.directory.catalog?.overview.flat().map(key=>'component.'+key) : undefined;
  const layerOrder:Component['layer'][]=['user-mode','native-api','services','infrastructure','trust-boundary','kernel-services','io-stack','platform','hardware','completion'];
  const layerName=(layer:Component['layer'])=>({
    'native-api':'Native API & subsystems','kernel-services':'Executive & kernel',
    'io-stack':'Kernel mode drivers','trust-boundary':'System call boundary',
  } as Record<string,string>)[layer] ?? layerLabels[layer][0];
  const panel=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    // The highlighted default is an invitation. Leave the header and mobile navigation in view.
    if(landing||current.pane!=='architecture')return;
    const target=panel.current?.querySelector<HTMLElement>(`[data-edge-id="${CSS.escape(current.selectedId)}"]`)
      ?? panel.current?.querySelector<HTMLElement>('[data-node-id][aria-pressed=true]');
    const group=target?.closest('details');
    if(group)group.open=true;
    if(target && target.getBoundingClientRect().top>window.innerHeight-48){
      target.scrollIntoView({block:'center'});
    }
  },[current.pane,current.selectedId,landing]);
  return <div className="compact-layers" data-view="layer" ref={panel}>
    {layerOrder.map(layer=>{
      const nodes=projection.nodes.filter(node=>node.layer===layer);
      if(!nodes.length)return null;
      if(order)nodes.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
      const links=projection.edges.filter(edge=>nodes.some(node=>node.id===edge.fromId));
      const label=layerName(layer);
      const heading=<span><Icon name={layerLabels[layer][1]} size={17}/>{label}</span>;
      return <section key={layer} data-layer={layer} aria-label={label}>
        {links.length ? <details>
          <summary>{heading}<small>{links.length} {links.length===1?'link':'links'} <Icon name="caret" size={13}/></small></summary>
          <div className="layer-routes">{links.map(edge=><button key={edge.id} type="button" onClick={()=>inspect(edge.id)}
            data-edge-id={edge.id} data-from={edge.fromId} data-to={edge.toId} data-trace={event.relationshipId===edge.id}
            aria-pressed={edge.id===current.selectedId}>
            <b>{edge.relationshipType==='returns-to'?'Return · ':''}{atlas.node(edge.fromId).shortTitle} → {atlas.node(edge.toId).shortTitle}</b>
            <small>{edge.label} · {edge.condition}{event.relationshipId===edge.id?' · Active trace':''}</small>
          </button>)}</div>
        </details> : <div className="no-routes">{heading}</div>}
        <div className="layer-cells">
          {nodes.map(node=>{
            const id=keyOf(node.id);
            const glyph=hardware[id];
            const hint=overview ? details[id] : node.componentType.replaceAll('-',' ');
            const traced=event.componentId===node.id;
            return <button key={node.id} type="button" data-node-id={node.id} data-trace={traced}
              data-context={projection.contextOnly.has(node.id)} aria-description={(projection.contextOnly.has(node.id)?'Context only · ':'')+node.epistemicLabel}
              aria-label={node.title+' · '+label+(traced?' · Active trace':'')}
              aria-pressed={node.id===selected} onClick={()=>inspect(node.id)}>
              {glyph && <Icon name={glyph} size={16}/>}
              <span>{node.shortTitle}{hint && <small>{hint}</small>}</span>
            </button>;
          })}
        </div>
      </section>;
    })}
  </div>;
}

export function Diagram({projection,inspect}:Props) {
  const { atlas,state,current,active } = useMap();
  const overview = atlas.chapter?.id==='windows';
  const sequence=current.projection==='sequence';
  const wrap = useRef<HTMLDivElement>(null);
  const [size,setSize]=useState({width:756,height:408});
  const [over,hover]=useState('');
  const [preview,show]=useState('');
  const [focus,setFocus]=useState('');
  const [inside,hold]=useState(false);
  const [interacting,openCard]=useState(false);
  const [hotLink,highlightLink]=useState('');
  const marker=useId().replace(/[^a-zA-Z0-9]/g,'');
  const examine=interacting?preview:over||focus;
  const dismiss=useCallback((restore=false)=>{
    if(restore)wrap.current?.querySelector<HTMLElement>('[data-node-id="'+preview+'"]')?.focus({preventScroll:true});
    show('');hover('');setFocus('');hold(false);openCard(false);
  },[preview]);
  useLayoutEffect(()=>{
    const el=wrap.current;
    if(!el) return;
    const update=()=>{
      const width=el.clientWidth;
      const height=el.clientHeight;
      if(width && height) setSize(old=>old.width===width && old.height===height ? old : {width,height});
    };
    update();
    const observer=new ResizeObserver(update);
    observer.observe(el);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(state.playing || state.study.preferences?.labels===false){
      if(preview||examine||inside||interacting)dismiss();
      return;
    }
    if(!examine&&!preview)return;
    const delay=examine&&examine!==preview?580:165;
    const timer=inside||interacting||examine===preview?undefined:window.setTimeout(()=>show(examine),delay);
    const cancel=(event:KeyboardEvent)=>{
      if(event.key!=='Escape' || document.querySelector('dialog[open]'))return;
      if(preview){event.preventDefault();event.stopPropagation();}
      window.clearTimeout(timer);
      dismiss(interacting||!!document.querySelector('.map-tooltip:focus-within'));
    };
    document.addEventListener('keydown',cancel,true);
    return ()=>{window.clearTimeout(timer);document.removeEventListener('keydown',cancel,true);};
  },[examine,preview,state.playing,state.study.preferences?.labels,inside,interacting,dismiss]);
  const figure=useMemo(()=>(overview ? overviewFigure : sequence ? sequenceFigure : groupedFigure)(atlas,size.width,size.height),
    [overview,sequence,atlas,size]);
  const {width,height,boxes,links,main}=figure;
  const wires=useMemo(()=>overview?new Map(Array.from(links,([id,d])=>[id,roundedWire(d)])):links,[links,overview]);
  const chosen=selectedComponent(atlas,current.selectedId);
  const event=atlas.event(current.traceId);
  const highlight=examine||chosen;
  const edge = atlas.indexed.get(current.selectedId);
  const selected = edge?.kind==='relationship'?edge:undefined;
  const previewNode=preview && projection.nodes.find(n=>n.id===preview);
  const at=previewNode && boxes.get(previewNode.id);
  useLayoutEffect(()=>{
    if(preview&&!at)dismiss();
  },[preview,at,dismiss]);
  const labels=state.study.preferences?.labels!==false;
  const ordered=[...boxes.keys()];
  const list=ordered.filter(id=>projection.nodes.some(n=>n.id===id));
  const showing=projection.edges.filter(e=>links.has(e.id));
  // A short link must get the pointer at a crossing with a much longer
  // secondary route. Keep the trace in its original order for keyboard use.
  const priority=(edge:Edge)=>main.has(edge.id)?2:overview&&edge.fromId==='component.system-service-boundary'?1:0;
  const paint = sequence ? showing : [...showing].sort((a,b)=>priority(a)-priority(b));
  const telling=showing.find(link=>link.id===hotLink);
  const foreground=!sequence&&!state.playing?
    telling??(!examine&&selected&&showing.find(link=>link.id===selected.id)):undefined;
  const handle=showing.some(e=>e.id===selected?.id) ? selected?.id : showing[0]?.id;
  function navigate(key:string,index:number) {
    const next=index+(key==='ArrowLeft'||key==='ArrowUp'?-1:1);
    const target=key==='Home'?0:key==='End'?showing.length-1:(next+showing.length)%showing.length;
    const destination=showing[target]?.id;
    if (destination) wrap.current?.querySelector<SVGPathElement|HTMLButtonElement>(`[data-edge-id="${destination}"]`)?.focus();
  }
  const movement=['ArrowUp','ArrowLeft','ArrowRight','ArrowDown','Home','End'];
  // Keep the subject of inspection in this scrollport. Playback updates
  // the selected node on each step, while a retained result need not match
  // a later search or link selection. Never move focus or the outer page.
  const target=state.playing||state.traceMovement?event.componentId:chosen;
  useLayoutEffect(()=>{
    const viewport=wrap.current;
    if(!viewport?.clientHeight || projection.hidden)return;
    if(current.pane!=='architecture' && window.matchMedia('(width < 1199.5px)').matches)return;
    const reveal=(start:number,end:number,offset:number,room:number)=>{
      if(start>=offset && end<=offset+room)return offset;
      return (start+end-room)/2;
    };
    const node=target && boxes.get(target);
    const a=selected && boxes.get(selected.fromId);
    const b=selected && boxes.get(selected.toId);
    if(!node&&(!a||!b))return;
    // If both ends fit, show the whole handoff. On a long link keep
    // the source in view unless one end is already visible.
    const axis=(start:'x'|'y',size:'width'|'height',offset:number,room:number)=>{
      if(node)return reveal(node[start],node[start]+node[size],offset,room);
      if(!a||!b)return offset;
      const lo=Math.min(a[start],b[start]),hi=Math.max(a[start]+a[size],b[start]+b[size]);
      if(hi-lo<=room)return reveal(lo,hi,offset,room);
      if(b[start]>=offset&&b[start]+b[size]<=offset+room)return offset;
      return reveal(a[start],a[start]+a[size],offset,room);
    };
    viewport.scrollTop=axis('y','height',viewport.scrollTop,viewport.clientHeight);
    viewport.scrollLeft=axis('x','width',viewport.scrollLeft,viewport.clientWidth);
  },[boxes,target,selected,projection.hidden,current.pane]);
  return <div className="map-viewport" ref={wrap}>
    <div data-view={sequence?'sequence':'layer'} data-tight={height<332} className={overview?'platform-map':sequence?'journey-map':'grouped-map'} style={{width,height}}>
      {figure.bands.map((band,i)=>{
        const preset=overview?bands[i]:undefined;
        const name=preset?.[0]??layerLabels[band.layer][0];
        const sub=preset?.[1];
        const glyph=preset?.[2]??layerLabels[band.layer][1];
        return <div key={band.layer} className="stratum" data-layer={band.layer}
          style={{top:band.y,height:band.height}}>
          <div style={{width:figure.gutter-11}}><Icon name={glyph} size={19}/><span>{name}{sub && <small>{sub}</small>}</span></div>
        </div>;
      })}
      <svg className="wires" width={width} height={height} aria-hidden={sequence?true:undefined}
        data-inspect={foreground?'line':examine&&!state.playing?'node':undefined}>
        <title>Directed connections. Use the arrow keys to move between links and Enter to inspect one.</title>
        <defs>{(['normal','emphasis','active',...(overview?figure.bands.map(b=>b.layer):[])] as const).map(style=>
          <marker key={style} id={marker+style} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"
            markerUnits="userSpaceOnUse"><path d="M0 0 6 3 0 6Z" data-layer={style}
              fill={style==='active'?'var(--focus)':style==='normal'?'var(--ink2)':'var(--layer,var(--link))'}/></marker>)}
          <marker id={marker+'start'} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto"
            markerUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2.4" fill="var(--focus)"/></marker>
        </defs>
        {paint.map(link=>{
          const d=wires.get(link.id);
          const active=link.id===event.relationshipId, chosen=link.id===selected?.id;
          const near=link.fromId===highlight||link.toId===highlight||link.id===hotLink;
          const weight=active||chosen||link.id===hotLink?'active':near||main.has(link.id)?'emphasis':'normal';
          const layer=atlas.node(link.fromId).layer;
          const head=overview&&weight!=='active'&&!main.has(link.id)?layer:weight;
          return <g key={link.id} data-layer={layer} data-weight={weight} data-near={near} data-side={!main.has(link.id)} data-return={link.relationshipType==='returns-to'} data-circuit={link.id}>
            <path d={d} className="link-line" markerEnd={'url(#'+marker+head+')'} data-trace={active} data-selected={chosen} />
            {!sequence &&
              // biome-ignore lint/a11y/useSemanticElements: The clickable target follows an SVG path. Outline provides full-size HTML buttons.
              <path d={d} className="link-hit" role="button" tabIndex={handle===link.id?0:-1}
              data-edge-id={link.id} data-from={link.fromId} data-to={link.toId} data-trace={active}
              aria-description={link.relationshipType.replaceAll('-',' ')+' · '+link.condition+' · '+link.epistemicLabel}
              aria-pressed={chosen} aria-label={describe(link,atlas.node)+(active?' · Active trace':'')}
              onPointerEnter={()=>highlightLink(link.id)} onPointerLeave={()=>highlightLink('')}
              onFocus={()=>highlightLink(link.id)} onBlur={()=>highlightLink('')}
              onClick={()=>{highlightLink('');inspect(link.id);}}
              onKeyDown={e=>{
                if(e.key==='Escape')highlightLink('');
                if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect(link.id);}
                if(movement.includes(e.key)){e.preventDefault();navigate(e.key,showing.indexOf(link));}
              }}/>}
            {active && state.playing && !state.reduced && !state.discrete && !state.study.preferences?.reduceMotion &&
              <circle key={event.id+state.speed} r="4" stroke="var(--bench)" fill="var(--focus)" className="traveler">
                <animateMotion path={d} dur={1.95/state.speed+'s'} begin="indefinite" repeatCount="1" fill="freeze" ref={begin}/>
              </circle>}
          </g>;
        })}
        {/* Paint the inspected path across crossings without changing hit areas or focus order. */}
        {foreground&&<g className="wire-front" data-path={foreground.id}
          data-side={!main.has(foreground.id)} data-return={foreground.relationshipType==='returns-to'} focusable="false">
          <path d={wires.get(foreground.id)} className="wire-gap"/>
          <path d={wires.get(foreground.id)} className="link-line" markerStart={'url(#'+marker+'start)'}
            markerEnd={'url(#'+marker+'active)'}/>
        </g>}
      </svg>
      {list.map(id=>{
        const box=boxes.get(id);
        const node=atlas.node(id);
        if(!box) return null;
        const k=keyOf(id);
        const boundary=overview && node.layer==='trust-boundary';
        const glyph=hardware[k];
        const number=atlas.events.findIndex(e=>e.componentId===id);
        const traced=id===event.componentId;
        const linked=selected && (selected.fromId===id||selected.toId===id);
        return <button type="button" className="diagram-node" data-node-id={id} key={id}
            data-context={projection.contextOnly.has(id)} aria-description={(projection.contextOnly.has(id)?'Context only · ':'')+node.epistemicLabel}
            data-size={sequence?(box.height<82?'condensed':box.width<145?'slim':box.height<108?'normal':'tall'):undefined}
            data-layer={node.layer} data-trace={traced} data-connected={!!linked||telling?.fromId===id||telling?.toId===id} data-related={!!examine&&atlas.related(examine).some(e=>e.fromId===id||e.toId===id)}
            aria-pressed={id===chosen} aria-label={node.title+' · '+node.layer+(traced?' · Active trace':'')}
            aria-keyshortcuts={labels?'F2':undefined}
            onPointerEnter={e=>{
              if(e.pointerType==='mouse'&&!interacting){if(preview!==id)show('');hover(id);}
            }} onPointerLeave={()=>hover('')}
            onFocus={e=>{
              if(e.currentTarget.matches(':focus-visible')){show('');hover('');setFocus(id);}
            }} onBlur={()=>setFocus('')}
            onKeyDown={e=>{
              if(e.key==='F2'&&labels&&!state.playing){
                e.preventDefault();show(id);hover('');openCard(true);
              }
            }}
            onClick={()=>{dismiss();inspect(id);}}
            style={{left:box.x,top:box.y,width:box.width,height:box.height}}>
            {overview && glyph && <Icon name={glyph} size={19}/>}
            {boundary && <Icon name="down" size={14}/>}
            {sequence&&<span className="journey-index">{String(number+1).padStart(2,'0')} · {layerLabels[node.layer][0]}</span>}
            {sequence&&box.height>=108&&box.width>=145&&<Icon name={symbols[node.componentType]} size={box.height<123?19:24}/>}
            <span><strong>{overview?node.shortTitle:<BreakableName name={node.shortTitle}/>}</strong>
            {overview && labels && details[k] && <small>{details[k]}</small>}</span>
            {!overview && labels && (!sequence||box.height>=82)&&<small>{!sequence&&number>=0?String(number+1)+' · ':''}{node.componentType==='api'?'API':node.componentType.replaceAll('-',' ')}</small>}
        </button>;
      })}
      {sequence && showing.map((link,index)=>{
        const a=boxes.get(link.fromId),b=boxes.get(link.toId);
        if (!a||!b) return null;
        const x=(a.x+a.width/2+b.x+b.width/2)/2, y=(a.y+a.height/2+b.y+b.height/2)/2;
        return <button type="button" key={link.id} data-edge-id={link.id} data-from={link.fromId} data-to={link.toId}
          data-trace={event.relationshipId===link.id} className="journey-arrow" aria-pressed={selected?.id===link.id}
          aria-label={describe(link,atlas.node)} title={describe(link,atlas.node)}
          aria-description={link.relationshipType.replaceAll('-',' ')+' · '+link.condition+' · '+link.epistemicLabel}
          onKeyDown={e=>{if(movement.includes(e.key)){e.preventDefault();navigate(e.key,index);}}}
          style={{left:x-22,top:y-22}} onClick={()=>inspect(link.id)}>
          <Icon name={a.y!==b.y?'down':a.x>b.x?'back':'next'} size={18}/>
        </button>;
      })}
      {telling && !preview && labels && <div className="connection-preview" aria-hidden="true"
        style={(boxes.get(telling.fromId)?.y??0)>height/2?{top:10}:{bottom:10}}>
        <Icon name={telling.relationshipType==='returns-to'?'turn':'diagram'} size={16}/>
        <span>{describe(telling,atlas.node)}
          <small>{telling.relationshipType.replaceAll('-',' ')} · {telling.condition} · {telling.epistemicLabel}</small>
        </span>
      </div>}
      {previewNode&&at&&<NodePreview key={previewNode.id} box={at} node={previewNode} rail={wrap} enter={interacting}
        hold={hold} close={dismiss}/>}
      {!overview && <span className="sr">Step {active+1} of {atlas.events.length}</span>}
    </div>
  </div>;
}

export function Matrix({projection,inspect}:Props) {
  const {atlas,current,state}=useMap();
  const {nodes,edges}=projection;
  const [hover,setHover]=useState('');
  const [focus,setFocus]=useState('');
  const selected=selectedComponent(atlas,current.selectedId);
  const active=atlas.event(current.traceId).relationshipId;
  const follow=state.playing || state.traceMovement;
  const shown=edges.find(edge=>edge.id===(follow?active:current.selectedId));
  const coordinates = new Map(edges.map(e=>[e.fromId+'/'+e.toId,e]));
  const number = (i:number)=>String(i+1).padStart(2,'0');
  const [source,target]=(state.playing?'':hover||focus).split('/');
  const from=nodes.find(n=>n.id===source);
  const to=nodes.find(n=>n.id===target);
  const highlight=to?.id??(from?'':shown?.toId);
  const sourceRow=from?.id??(to?'':shown?.fromId);
  const pair=from&&to?coordinates.get(from.id+'/'+to.id):shown;
  const nameOf=(id:string)=>{
    const index=nodes.findIndex(n=>n.id===id);
    const node=nodes[index];
    return node?number(index)+' '+node.shortTitle:'';
  };
  const caption=from&&to?
    from===to?'Same component · '+nameOf(from.id):
      nameOf(from.id)+' → '+nameOf(to.id)+' · '+(pair?pair.relationshipType.replaceAll('-',' '):'No link in this view'):
    from?'From '+nameOf(from.id):to?'To '+nameOf(to.id):
    shown?nameOf(shown.fromId)+' → '+nameOf(shown.toId)+' · '+shown.relationshipType.replaceAll('-',' '):
    'Read from the row to the numbered column.';
  const wrap=useRef<HTMLDivElement>(null);
  // Reveal a deep link or keyboard target inside the table, accounting
  // for the actual pinned row and column. Avoid moving the whole page.
  const revealCell=useCallback((target:HTMLElement)=>{
    const viewport=wrap.current;
    if(!viewport?.clientHeight || !target.isConnected)return;
    const frame=viewport.getBoundingClientRect();
    const header=viewport.querySelector('thead')?.getBoundingClientRect();
    const corner=viewport.querySelector('thead th')?.getBoundingClientRect();
    const cell=target.getBoundingClientRect();
    const left=(corner?.right??frame.left)+1, top=(header?.bottom??frame.top)+1;
    const bottom=frame.top+viewport.clientHeight, right=frame.left+viewport.clientWidth;
    if(!target.closest('thead') && (cell.top<top-1 || cell.bottom>bottom+1))
      viewport.scrollTop+=(cell.top+cell.bottom-top-bottom)/2;
    if(!target.closest('th[scope="row"]') && (cell.left<left-1 || cell.right>right+1))
      viewport.scrollLeft+=(cell.left+cell.right-left-right)/2;
  },[]);
  const inspected=shown?.id??selected??current.selectedId;
  useLayoutEffect(()=>{
    const viewport=wrap.current;
    if(!viewport || projection.hidden)return;
    const anchor=CSS.escape(inspected);
    const reveal=()=>{
      const row=viewport.querySelector<HTMLElement>(`tbody [data-node-id="${anchor}"],tbody [data-edge-id="${anchor}"]`);
      if(row)revealCell(row);
    };
    reveal();
    const observer=new ResizeObserver(()=>{
      const focused=document.activeElement;
      if(focused instanceof HTMLButtonElement && viewport.contains(focused))revealCell(focused);
      else reveal();
    });
    observer.observe(viewport);
    const table=viewport.querySelector('table');
    if(table)observer.observe(table);
    return ()=>observer.disconnect();
  },[inspected,projection.hidden,revealCell]);
  return <div className="matrix" data-view="matrix">
    <div className="matrix-info"><b>{edges.length} links</b>
      <span>{caption}</span></div>
    <div className="matrix-scroll" ref={wrap}>
      <table aria-label="Directed component relationships" onPointerLeave={()=>setHover('')}>
        <thead><tr><th scope="col">From ↓ &nbsp; To →</th>{nodes.map((n,i)=>
          <th key={n.id} scope="col" data-layer={n.layer} data-highlight={highlight===n.id}>
            <button type="button" aria-label={'Column '+number(i)+' · '+n.title} title={n.title}
              onPointerEnter={()=>setHover('/'+n.id)} onBlur={()=>setFocus('')} onFocus={e=>{setHover('');setFocus('/'+n.id);revealCell(e.currentTarget);}} onClick={()=>inspect(n.id)}>
              {number(i)}</button>
          </th>)}</tr></thead>
        <tbody>{nodes.map((row,i)=>
          <tr key={row.id} data-selected={row.id===selected} data-highlight={row.id===sourceRow}><th scope="row" data-layer={row.layer}>
            <button type="button" data-node-id={row.id} aria-pressed={row.id===selected} onPointerEnter={()=>setHover(row.id+'/')}
              onBlur={()=>setFocus('')} onFocus={e=>{setHover('');setFocus(row.id+'/');revealCell(e.currentTarget);}}
              data-context={projection.contextOnly.has(row.id)} aria-description={(projection.contextOnly.has(row.id)?'Context only · ':'')+row.epistemicLabel}
              aria-label={'Row '+number(i)+' · '+row.title} onClick={()=>inspect(row.id)}><span>{number(i)}</span><span><BreakableName name={row.shortTitle}/></span></button>
            </th>{nodes.map((col,j)=>{
              const edge=coordinates.get(row.id+'/'+col.id);
              return <td key={col.id} data-diagonal={i===j} data-highlight={highlight===col.id}
                onPointerEnter={()=>setHover(row.id+'/'+col.id)}>
                {edge && <button type="button" aria-label={describe(edge,atlas.node)} title={describe(edge,atlas.node)}
                  data-edge-id={edge.id} data-from={row.id} data-to={col.id} data-trace={edge.id===active}
                  data-x={j} data-y={i} aria-pressed={edge.id===current.selectedId}
                  onBlur={()=>setFocus('')} onFocus={e=>{setHover('');setFocus(row.id+'/'+col.id);revealCell(e.currentTarget);}} onClick={()=>inspect(edge.id)}
                  onKeyDown={e=>{
                    const dx=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
                    const dy=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;
                    if(!dx && !dy)return;
                    e.preventDefault();
                    for(let step=1;step<nodes.length;step++){
                      const hit=wrap.current?.querySelector<HTMLButtonElement>('[data-x="'+((j+step*dx+nodes.length)%nodes.length)+'"][data-y="'+((i+step*dy+nodes.length)%nodes.length)+'"]');
                      if(hit){hit.focus();break;}
                    }
                  }}><Icon name="next" size={16}/></button>}
              </td>;
            })}</tr>)}</tbody>
      </table>
    </div>
  </div>;
}
