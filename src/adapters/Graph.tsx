import { useCallback, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { ReactFlow, Handle, Position, BaseEdge, EdgeLabelRenderer, getBezierPath,
  type Node, type NodeProps, type Edge, type EdgeProps, type Viewport } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import type { GraphProps } from '../application/ports.ts';
import { graphLayout, lineStyle, type Connector } from '../domain/layout.ts';
import { graphKeys, graphNeighbor } from '../domain/graph-keys.ts';

type Datum = { id: string; title: string; label: string; selected: boolean; trace: boolean;
  travelSeconds?:number; layer: string; caption?:string; context?:boolean; bridge?: Connector; choose(): void };
type Block = Node<Datum, 'block'>;
type Line = Edge<Datum, 'line'>;

function BlockNode({ data }: NodeProps<Block>) {
  return <>
    <Handle type="target" id="left" position={Position.Left} />
    <Handle type="target" id="right" position={Position.Right} />
    <button type="button" className="map-node graph-node nodrag" aria-pressed={data.selected} data-node-id={data.id}
      data-context={data.context} aria-description={data.context?'Context only':undefined}
      aria-label={data.label} data-layer={data.layer} data-trace={data.trace} onClick={data.choose}>
      <strong>{data.title}</strong><small>{data.trace && '● Trace · '}{data.caption}</small>
    </button>
    <Handle type="source" id="left" position={Position.Left} />
    <Handle type="source" id="right" position={Position.Right} />
  </>;
}
function begin(motion:SVGElement|null) {
  (motion as SVGAnimateMotionElement|null)?.beginElement?.();
}
function LineEdge(props: EdgeProps<Line>) {
  const { data, source, target } = props;
  if (!data) return null;
  const [path, x, y] = data.bridge ? [data.bridge.path, data.bridge.x, data.bridge.y] : getBezierPath(props);
  return <>
    <BaseEdge path={path} className={`connector ${data.layer}${data.trace || data.selected ? ' highlighted' : ''}`} markerEnd="url(#graph-arrow)" />
    <EdgeLabelRenderer>
      <button type="button" className="graph-edge nodrag nopan" style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}
        data-edge-id={data.id} data-from={source} data-to={target} data-trace={data.trace}
        aria-label={data.label} title={data.label} aria-pressed={data.selected} onClick={data.choose}>{data.title}</button>
      {data.travelSeconds && <svg key={data.id+data.travelSeconds} className="graph-motion" aria-hidden="true">
        <circle className="traveler" r="4" strokeWidth="2" stroke="var(--bench)" fill="var(--focus)">
          <animateMotion path={path} dur={data.travelSeconds+'s'} begin="indefinite" repeatCount="1" fill="freeze" ref={begin}/>
        </circle>
      </svg>}
    </EdgeLabelRenderer>
  </>;
}
const nodeTypes = { block: BlockNode };
const edgeTypes = { line: LineEdge };

export default function Graph({ atlas, projection, selectedId, traceId, graphId, select, layerName, zoomLevels, follow, travelSeconds }: GraphProps) {
  const topic=atlas.workflow.id;
  const [size,resize]=useState({width:636,height:234});
  const scroll = useRef<HTMLFieldSetElement>(null);
  const [viewport, set] = useState<Viewport>({x:0,y:0,zoom:1});
  const {width,height,nodeWidth,positions,bridges,direct} = graphLayout(
    projection.nodes,projection.edges,graphId,size.width,size.height);
  const centerY=(positions.get(graphId)?.y??0)+32;
  const recenter = useCallback((zoom:number) => {
    set({x:width/2*(1-zoom),y:centerY*(1-zoom),zoom});
    const el=scroll.current;
    if(el){
      el.scrollLeft=Math.max(0,(width-el.clientWidth)/2);
      el.scrollTop=Math.max(0,centerY-el.clientHeight/2);
    }
  },[width,centerY]);
  useLayoutEffect(()=>{
    const el=scroll.current;
    if(!el)return;
    const measure=()=>{
      // Reserve a bottom row inside React Flow for attribution and help.
      const w=el.clientWidth;
      const h=el.clientHeight-44;
      if(w && h>0) resize(old=>old.width===w && old.height===h?old:{width:w,height:h});
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(el);
    return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{
    if(graphId)recenter(zoomLevels.get(topic)??1);
  },[graphId,topic,zoomLevels,recenter]);
  function resetViewport(){
    zoomLevels.delete(topic);
    recenter(1);
  }
  const event = atlas.event(traceId);
  const active = projection.edges.find(edge=>edge.id===event.relationshipId);
  const destination=active && positions.get(active.fromId===graphId?active.toId:active.fromId);
  const endX=destination && destination.x+nodeWidth/2;
  const endY=destination && destination.y+32;
  useLayoutEffect(()=>{
    // Keep the handoff on screen in a short or narrow pane. Preserve the
    // learner's zoom and leave both the page and keyboard focus alone.
    const el=scroll.current;
    if(!follow || event.componentId!==graphId || !el || endX===undefined || endY===undefined)return;
    const zoom=zoomLevels.get(topic)??1;
    const offset=(center:number,end:number,extent:number,space:number)=>{
      const delta=(end-center)*zoom;
      const margin=(extent/2+3)*zoom;
      const distance=Math.min(Math.abs(delta),Math.max(0,space-2*margin));
      return center+Math.sign(delta)*distance/2-space/2;
    };
    el.scrollLeft=offset(width/2,endX,nodeWidth,size.width);
    el.scrollTop=offset(centerY,endY,64,size.height+44);
  },[follow,event.componentId,graphId,endX,endY,centerY,nodeWidth,width,topic,zoomLevels,size.width,size.height]);
  // Geometry is already known, including on the first paint after Expand.
  // Declaring both ports prevents a missed DOM measurement from dropping
  // all connections to an unchanged anchor.
  const handles:Block['handles'] = (['target','source'] as const).flatMap(type=>[
    {type,id:'left',position:Position.Left,x:0,y:32},
    {type,id:'right',position:Position.Right,x:nodeWidth,y:32},
  ]);
  const nodes: Block[] = projection.nodes.map((node) => ({
    id: node.id, type: 'block', position: positions.get(node.id) ?? { x: 0, y: 0 },
    width: nodeWidth, height: 64, handles,
    data: { id: node.id, title: node.shortTitle, label: [node.title, node.layer, node.componentType, node.epistemicLabel].join(' · '),
      context: projection.contextOnly.has(node.id),
      caption: layerName(node.layer), layer: node.layer, selected: selectedId === node.id, trace: event.componentId === node.id, choose: () => select(node.id) },
  }));
  const edges: Line[] = projection.edges.map((edge) => {
    const forward = (positions.get(edge.fromId)?.x ?? 0) < (positions.get(edge.toId)?.x ?? 0);
    const bridge = bridges.get(edge.id) ?? direct.get(edge.id);
    return {
      id: edge.id, source: edge.fromId, target: edge.toId, type: 'line',
      sourceHandle: forward ? 'right' : 'left', targetHandle: forward ? 'left' : 'right',
      data: { id: edge.id, title: edge.relationshipType.replaceAll('-',' '), ...(bridge ? {bridge} : {}),
        label: [`${atlas.node(edge.fromId).title} → ${atlas.node(edge.toId).title}`, edge.label, edge.epistemicLabel, edge.condition].join(' · '),
        ...(event.relationshipId===edge.id && travelSeconds ? {travelSeconds} : {}),
        layer: lineStyle(edge), selected: selectedId === edge.id, trace: event.relationshipId === edge.id, choose: () => select(edge.id) },
    };
  });
  function move(dx: number, dy: number, dz = 0) {
    const zoom = Math.max(1, Math.min(viewport.zoom + dz, 1.75));
    if(dz)zoomLevels.set(topic,zoom);
    const ratio=zoom/viewport.zoom;
    const x=width/2+(viewport.x-width/2)*ratio+dx;
    const y=centerY+(viewport.y-centerY)*ratio+dy;
    set({
      x: Math.max(-width*(zoom-1)-110, Math.min(x,110)),
      y: Math.max(-height*(zoom-1)-110, Math.min(y,110)),zoom,
    });
  }
  function navigate(e:KeyboardEvent<HTMLFieldSetElement>){
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!(e.target instanceof HTMLButtonElement))return;
    const id=e.target.dataset.nodeId??e.target.dataset.edgeId;
    if(!id)return;
    if(e.key==='Escape'){
      e.preventDefault();e.stopPropagation();
      e.currentTarget.closest('.architecture')?.querySelector<HTMLElement>('[data-action=graph]')?.focus();
      return;
    }
    if(!graphKeys.includes(e.key))return;
    e.preventDefault();
    const next=graphNeighbor(projection,graphId,id,e.key);
    if(next){
      const safe=CSS.escape(next);
      e.currentTarget.querySelector<HTMLButtonElement>(`[data-node-id="${safe}"],[data-edge-id="${safe}"]`)?.focus({preventScroll:true});
    }
  }
  function reveal(e:FocusEvent<HTMLFieldSetElement>) {
    if(!(e.target instanceof HTMLButtonElement) || e.target.matches(':active'))return;
    const frame=scroll.current?.querySelector<HTMLElement>('.react-flow');
    if(!frame)return;
    // Focus may scroll the library's hidden wrapper before its onScroll
    // handler runs. Measure in the same coordinates as the pan transform.
    frame.scrollLeft=0;
    frame.scrollTop=0;
    const target=e.target.getBoundingClientRect();
    const canvas=frame.getBoundingClientRect();
    const dx=Math.max(0,canvas.left+6-target.left)-Math.max(0,target.right+6-canvas.right);
    const dy=Math.max(0,canvas.top+6-target.top)-Math.max(0,target.bottom+50-canvas.bottom);
    if(dx||dy)move(dx,dy);
    const button=e.target;
    requestAnimationFrame(()=>{if(button===document.activeElement)button.scrollIntoView({block:'nearest',inline:'nearest'});});
  }
  return <div data-view="graph">
    <div className="actions pan">
      <button type="button" aria-label="Pan left" onClick={() => move(-50,0)}>←</button>
      <button type="button" aria-label="Pan up" onClick={() => move(0,-40)}>↑</button>
      <button type="button" aria-label="Pan down" onClick={() => move(0,40)}>↓</button>
      <button type="button" aria-label="Pan right" data-action="pan-right" onClick={() => move(50,0)}>→</button>
      <button type="button" aria-label="Zoom out" aria-disabled={viewport.zoom<=1} onClick={() => move(0,0,-0.25)}>−</button>
      <button type="button" aria-label="Zoom in" aria-disabled={viewport.zoom>=1.75} onClick={() => move(0,0,0.25)}>+</button>
      <button type="button" title="Reset zoom and center the neighborhood" onClick={resetViewport}>Fit</button>
    </div>
    <fieldset className="graph-scroll" ref={scroll} onFocus={reveal} onKeyDown={navigate} aria-label="Graph components and connections"
      aria-describedby="graph-keys"><div style={{ height:height+44, width, marginInline: 'auto',position:'relative' }}>
      <ReactFlow<Block, Line> nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        nodesDraggable={false} nodesConnectable={false} edgesReconnectable={false} elementsSelectable={false}
        edgesFocusable={false} nodesFocusable={false} autoPanOnNodeFocus={false} disableKeyboardA11y
        viewport={viewport} onViewportChange={set} translateExtent={[[-110,-110],[width+110,height+110]]}
        minZoom={1} maxZoom={1.75} zoomOnScroll={false} zoomOnPinch={false} zoomOnDoubleClick={false}
        preventScrolling={false} zoomActivationKeyCode={null} panActivationKeyCode={null} deleteKeyCode={null}>
        <svg aria-hidden="true" width="0" height="0">
          <defs><marker id="graph-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
            <path d="M0 0 6 3 0 6Z" fill="var(--ink2)" />
          </marker></defs>
        </svg>
      </ReactFlow>
      <small className="graph-scale"><b aria-live="polite">{Math.round(viewport.zoom*100)}%</b>
        <span id="graph-keys">Drag to pan · Arrow keys to explore · Enter to select</span>
      </small>
    </div></fieldset>
  </div>;
}
