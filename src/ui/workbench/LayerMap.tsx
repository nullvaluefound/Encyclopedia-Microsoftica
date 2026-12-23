import { focusNextFrame } from './focus';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { selectedComponent, type Edge, type Projection } from '../../domain/atlas.ts';
import { layerLayout, lineStyle } from '../../domain/layout.ts';
import { useMap } from './map-context';
import { layerLabels as layers } from './labels';
import { Icon } from './Icon';

// A single-pane learner needs an immediate destination after activating an
// item. Keep the graph anchor fixed so the visible neighborhood is reversible.
export function useInspection() {
  const { dispatch } = useMap();
  return (id: string) => {
    dispatch({ type: 'select', id, preservePane: true });
    if (!window.matchMedia('(width < 1199.5px)').matches && !document.querySelector('[data-map-full=true]')) return;
    dispatch({ type: 'pane', pane: 'context' });
    focusNextFrame(() => {
      const heading = document.getElementById('dossier-title');
      heading?.focus({preventScroll:true});
      document.querySelector('.context-strip')?.scrollIntoView({block:'nearest'});
    });
  };
}
function beginTravel(motion: SVGElement | null) {
  (motion as SVGAnimateMotionElement | null)?.beginElement?.();
}
function describe(edge: Edge, title: (id: string) => string) {
  return `${title(edge.fromId)} → ${title(edge.toId)} · ${edge.label} · ${edge.epistemicLabel}`;
}

// Move only the viewer's scroll areas. Scrolling the entire page can hide
// the active trace controls, particularly with an enlarged map or code pane.
function useTraceParticipant(){
  const {current,state}=useMap();
  const panel=useRef<HTMLDivElement>(null);
  const step=state.traceMovement||state.playing?current.traceId:null;
  useLayoutEffect(()=>{
    const root=panel.current;
    const viewer=root?.closest<HTMLElement>('#architecture-workspace');
    const target=root?.querySelector<HTMLElement>('[data-node-id][data-trace=true]');
    if(!step||!root||!target||!viewer)return;
    const reveal=()=>{
      if(window.matchMedia('(width < 1199.5px)').matches||root.contains(document.activeElement))return;
      let box:HTMLElement|null=root;
      while(box){
        if(box.clientHeight&&(box.scrollHeight>box.clientHeight||box.scrollWidth>box.clientWidth)){
          const frame=box.getBoundingClientRect();
          const row=target.getBoundingClientRect();
          const x=frame.left+box.clientLeft,y=frame.top+box.clientTop;
          if(row.top<y||row.bottom>y+box.clientHeight)box.scrollTop+=(row.top+row.bottom-box.clientHeight)/2-y;
          if(row.left<x||row.right>x+box.clientWidth)box.scrollLeft+=(row.left+row.right-box.clientWidth)/2-x;
        }
        if(box===viewer)break;
        box=box.parentElement;
      }
    };
    reveal();
    const observer=new ResizeObserver(reveal);
    observer.observe(viewer);
    observer.observe(root);
    if(root.firstElementChild)observer.observe(root.firstElementChild);
    return ()=>observer.disconnect();
  },[step]);
  return panel;
}

export function Outline({ projection }: { projection: Projection }) {
  const { current, atlas } = useMap();
  const panel=useTraceParticipant();
  const inspect = useInspection();
  const event = atlas.event(current.traceId);
  const chosen = selectedComponent(atlas,current.selectedId);
  return <div ref={panel} data-view="outline" className="outline">
    <h3>Components by layer</h3>
    <ol>{projection.nodes.map((node) => <li key={node.id}>
      <button type="button" data-node-id={node.id} data-layer={node.layer} aria-pressed={node.id === chosen}
        data-context={projection.contextOnly.has(node.id)}
        data-trace={node.id === event.componentId} onClick={() => inspect(node.id)}>
        <Icon name={layers[node.layer][1]} />
        <span><b>{node.title}</b> · {layers[node.layer][0]}<small>{projection.contextOnly.has(node.id)&&'Context only · '}{node.componentType} · {node.epistemicLabel}
          {node.id === event.componentId && ' · Active trace'}</small></span>
      </button>
    </li>)}</ol>
    <h3>Directed relationships</h3>
    {!projection.edges.length && <p>No connections in this selection.</p>}
    <ol>{projection.edges.map((edge) => <li key={edge.id}>
      <button type="button" data-edge-id={edge.id} data-from={edge.fromId} data-to={edge.toId}
        aria-pressed={edge.id === current.selectedId} data-trace={edge.id === event.relationshipId}
        onClick={() => inspect(edge.id)}>
        <span>{describe(edge, (id) => atlas.node(id).title)}<small>{edge.relationshipType} · {edge.condition}
          {edge.id === event.relationshipId && ' · Active trace'}</small></span>
      </button>
    </li>)}</ol>
  </div>;
}

export function Layers({ projection }: { projection: Projection }) {
  const { atlas, state, current } = useMap();
  const inspect = useInspection();
  const measure = useTraceParticipant();
  const [size, setSize] = useState({width:620,height:394});
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const {width, height} = entry.contentRect;
      setSize((prev) => prev.width === width && prev.height === height ? prev : {width,height});
    });
    if (measure.current) observer.observe(measure.current);
    return () => observer.disconnect();
  }, [measure]);
  // Keep ports and lanes stable when the visibility picker hides some links.
  const ids=new Set(projection.nodes.map(node=>node.id));
  const connections=atlas.records.relationships.filter(edge=>ids.has(edge.fromId)&&ids.has(edge.toId));
  const map = layerLayout(projection.nodes, connections, size.width, size.height);
  const event = atlas.event(current.traceId);
  const active = event.relationshipId;
  const chosen = selectedComponent(atlas,current.selectedId);
  const getTitle = (id: string) => atlas.node(id).title;
  return <div className="layer-scroll" ref={measure}>
    <div data-view="layer" className="layer-map" style={{ width: map.width, height: map.height }}>
      {map.bands.map(({ layer, y, height }) => <div key={layer} className="band" data-layer={layer} style={{ top: y, height }}>
        <span><Icon name={layers[layer][1]} size={20} />{layers[layer][0]}</span>
      </div>)}
      <svg className="connectors" aria-hidden="true" width={map.width} height={map.height}>
        <defs><marker id="head" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto-start-reverse">
          <path d="M0 0 6 3 0 6Z" fill="var(--ink2)" />
        </marker></defs>
        {projection.edges.map((edge) => {
          const line = map.lines.get(edge.id);
          const playing = edge.id === active;
          return line && <g key={edge.id}>
            <path id={`link-${edge.order}`} className={`connector ${lineStyle(edge)}`} d={line.path}
              markerEnd="url(#head)" data-trace={playing} data-selected={edge.id === current.selectedId} />
            {playing && state.playing && !state.reduced && !state.discrete && !state.study.preferences?.reduceMotion && <circle key={`${event.id}-${state.speed}`} r="4.5" stroke="var(--panel)" fill="var(--focus)" className="traveler">
              <animateMotion path={line.path} dur={`${1.95/state.speed}s`} begin="indefinite" repeatCount="1" fill="freeze"
                ref={beginTravel} />
            </circle>}
          </g>;
        })}
      </svg>
      {projection.nodes.map((node) => {
        const box = map.boxes.get(node.id);
        const tracing = event.componentId === node.id;
        return box && <button type="button" key={node.id} className="map-node" data-node-id={node.id}
          data-context={projection.contextOnly.has(node.id)} aria-description={projection.contextOnly.has(node.id)?'Context only':undefined}
          style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
          data-layer={node.layer} aria-pressed={chosen === node.id}
          data-trace={tracing} title={node.title}
          aria-label={[node.title, layers[node.layer][0], node.componentType, node.epistemicLabel, tracing ? 'Active trace' : ''].join(' ')}
          onClick={() => inspect(node.id)}>
          <strong>{node.shortTitle}</strong><small>{tracing ? '● Trace · ' : ''}{node.componentType === 'api' ? 'API' : node.componentType.replaceAll('-', ' ')}</small>
        </button>;
      })}
      {projection.edges.map((edge) => {
        const line = map.lines.get(edge.id);
        const label = describe(edge, getTitle);
        return line && <button type="button" key={edge.id} className="map-edge" data-edge-id={edge.id}
          data-from={edge.fromId} data-to={edge.toId} data-trace={edge.id === active} aria-label={label} title={label}
          aria-pressed={edge.id === current.selectedId} style={{ left: line.x - 22, top: line.y - 22 }}
          onClick={() => inspect(edge.id)}>
          <span aria-hidden="true">{lineStyle(edge) === 'return' ? <Icon name="turn" size={11} />
            : edge.relationshipType === 'crosses' ? <Icon name="down" size={11} /> : '·'}</span>
        </button>;
      })}
      {map.bands.map(({ layer, y, height }) => layer === 'trust-boundary' &&
        <div key={layer} className="boundary-name" style={{ top: y + height/2 - 10 }}>User mode <span>↓</span> Kernel mode</div>)}
    </div>
  </div>;
}
