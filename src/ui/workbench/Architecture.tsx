import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { filteredView, layerLinks, project, selectedComponent, type LinkScope } from '../../domain/atlas.ts';
import { Layers, Outline, useInspection } from './LayerMap';
import { CompactGraph, CompactLayers, Diagram, Matrix } from './Diagram';
import { useBench } from './session';
import { Dialog, Enhancement } from './Controls';
import { dialogOpener } from './focus';
import { Icon } from './Icon';
import { counted, layerLabels } from './labels';
import { NeighborhoodButton } from './Neighborhood';

const layers = layerLabels;
const phone = window.matchMedia('(max-width:700px)');
function onPhoneChange(update: () => void) {
  phone.addEventListener('change', update);
  return () => phone.removeEventListener('change', update);
}
function Filters({ close }: { close(): void }) {
  const { atlas, current, dispatch } = useBench();
  const [draft, set] = useState(current.filters);
  const [warning, confirm] = useState(false);
  const projection=filteredView(atlas,current.projection,draft);
  const preview = project(atlas, { ...current, projection, filters: draft });
  const first = preview.nodes[0];
  const labels = { layer: 'Layer', type: 'Component type', trust: 'Epistemic label', applicability: 'Applies to',
    participation: 'Workflow', condition: 'Condition' };
  function apply(moveTo?: string) {
    dispatch({ type: 'filters', filters: draft, ...(moveTo ? { moveTo } : {}) });
    close();
  }
  return <Dialog title="Filter the atlas" close={close}>
    <div className="filter-grid">{(Object.keys(labels) as (keyof typeof labels)[]).map((key) =>
      <label key={key}>{labels[key]}
        <select aria-label={labels[key]} value={draft[key] ?? ''} onChange={(event) => {
          const next = { ...draft };
          if (event.target.value) next[key] = event.target.value;
          else delete next[key];
          set(next); confirm(false);
        }}>
          <option value="">All</option>{atlas.filterOptions[key].map((option) => <option value={option} key={option}>{option}</option>)}
        </select>
      </label>)}</div>
    <p aria-live="polite">{preview.nodes.length} component{preview.nodes.length === 1 ? '' : 's'} · {preview.edges.length} relationship{preview.edges.length === 1 ? '' : 's'}</p>
    {preview.contextOnly.size>0 && <p>Includes {preview.contextOnly.size} endpoints shown for context. Their connections match the filters.</p>}
    {projection!==current.projection && <p>These filters include material outside the sequence. Applying them opens Layers.</p>}
    {warning && <p role="alert">The filters would hide your selection. Keep it in the dossier or move to a visible component.</p>}
    <div className="actions">
      <button type="button" onClick={close}>Cancel</button>
      <button type="button" onClick={() => { set({}); confirm(false); }}>Clear all</button>
      {warning && first && <button type="button" onClick={() => apply(first.id)}>Move to {first.title}</button>}
      <button className="primary" type="button" onClick={() => preview.hidden && !warning ? confirm(true) : apply()}>
        {warning ? 'Keep selection' : 'Apply filters'}
      </button>
    </div>
  </Dialog>;
}

export function Architecture({connect,zoomLevels}:{connect():void;zoomLevels:Map<string,number>}) {
  const { atlas, current, state, dispatch, Graph } = useBench();
  const [filters, showFilters] = useState(false);
  const [outline, showOutline] = useState<boolean | null>(null);
  const isPhone = useSyncExternalStore(onPhoneChange, () => phone.matches);
  const isText = outline ?? (isPhone && !atlas.chapter && current.projection==='layer');
  const compact = isPhone && atlas.chapter && current.projection==='layer';
  const previousView=useRef(current.projection);
  useEffect(()=>{
    if(previousView.current!==current.projection){
      previousView.current=current.projection;
      showOutline(false);
    }
  },[current.projection]);
  const inspect = useInspection();
  const [expandedLegend, toggleLegend] = useState(false);
  const [scope,setScope]=useState<LinkScope>('all');
  const layered=current.projection==='layer';
  const full=project(atlas,current);
  const picker=useRef<HTMLSelectElement>(null);
  const projection=layered?layerLinks(atlas,full,scope,current.selectedId,current.traceId):full;
  const restricted=layered&&scope!=='all';
  const countLinks=counted(projection.edges.length,'link');
  const scopeLabel=scope==='selection'?'for this selection':scope==='step'?'into and out of this step':'on the reference trace';
  const graph = current.projection === 'graph';
  const matrix = current.projection === 'matrix';
  const [notice, announce] = useState('');
  const center = atlas.componentOf(atlas.get(current.selectedId));
  const count = Object.keys(current.filters).length;
  const fallback = <Outline projection={projection} />;
  function view(projection: 'graph' | 'layer' | 'matrix' | 'sequence') {
    dispatch({ type: 'view', projection }); showOutline(false); announce('');
  }
  return <section id="architecture-workspace" className="surface architecture" aria-label="Architecture explorer" data-style={atlas.chapter?.id==='windows'?'overview':atlas.chapter?'sequence':'classic'} tabIndex={-1}>
    <div className="atlas-toolbar"><div className="bar tools">
      <div className="actions button-tabs">
        {atlas.hasSequence && <button type="button" data-action="sequence" aria-pressed={current.projection==='sequence'&&!isText}
          onClick={()=>view('sequence')}><Icon name="trace"/>Sequence</button>}
        <button type="button" data-action="layer" aria-pressed={current.projection==='layer'&&!isText} onClick={() => view('layer')}><Icon name="layers" />Layers</button>
        <button type="button" data-action="graph" aria-pressed={graph&&!isText} onClick={() => view('graph')}><Icon name="graph" />Graph</button>
        <button type="button" data-action="matrix" aria-pressed={matrix&&!isText} onClick={()=>view('matrix')}><Icon name="matrix"/>Matrix</button>
        <button type="button" aria-pressed={isText} onClick={() => showOutline(!isText)}>
          <Icon name="list" />Outline
        </button>
      </div>
      <button type="button" aria-haspopup="dialog" onClick={dialogOpener(() => { dispatch({ type: 'pause' }); showFilters(true); })}><Icon name="filter" />Filters{count > 0 && ` (${count})`}</button>
    </div>
    <div className="legend" data-layered={layered}>
      {layered&&<select ref={picker} className="link-scope" title="Choose which arrows to show on the layered map" aria-label="Visible links" data-limited={restricted}
        value={scope} onChange={event=>setScope(event.currentTarget.value as LinkScope)}>
        <option value="all">All links</option>
        <option value="selection">Selection</option>
        <option value="path">Trace links</option>
        <option value="step">Step links</option>
      </select>}
      {restricted?<button className="scope-reset" type="button" title={countLinks+' '+scopeLabel+'. Show all links.'}
        aria-label="Show all links" onClick={()=>{setScope('all');picker.current?.focus({preventScroll:true});}}>
        <b>{projection.edges.length}</b><Icon name="close" size={13}/>
      </button>:atlas.chapter ? <span className="map-count">{counted(projection.nodes.length,'component')} · {countLinks}</span> : <>
        <span><Icon name="next" size={13} /> Request</span>
        <span><Icon name="conditional" size={13} /> Conditional</span>
        <span><Icon name="returning" size={13} /> Return</span>
        <span><b>●</b> Trace</span>
      </>}
      <button type="button" className="connect-topics" title="Find a route between any two components" aria-label="Find a connection" aria-haspopup="dialog" onClick={dialogOpener(connect)}>
        <Icon name="route" size={16}/><span>Connect</span>
      </button>
      <button type="button" aria-expanded={expandedLegend} onClick={() => toggleLegend(!expandedLegend)}>Key {expandedLegend ? '−' : '+'}</button>
    </div>
    </div>
    {restricted&&<div className={!projection.edges.length||projection.hidden&&!full.hidden?'scope-summary':'sr'}>
      <span role="status" aria-atomic="true">{projection.edges.length?countLinks:'No links'} {scopeLabel}{count?' with these filters':''}.
        {scope==='selection'&&' Select a box to follow its links.'}
        {projection.hidden&&!full.hidden&&' Selected link outside this set. Its dossier stays open.'}</span>
      {(!projection.edges.length||projection.hidden&&!full.hidden)&&<span>Choose All links to restore the view.</span>}
    </div>}
    {count>0 && <div className="filter-chips actions">
      {Object.entries(current.filters).map(([key,value])=><button key={key} type="button" aria-label={'Remove '+key+' filter '+value} onClick={()=>{
        const filters={...current.filters};
        delete filters[key as keyof typeof filters];
        dispatch({type:'filters',filters});
      }}>{value}<Icon name="close" size={13}/></button>)}
      <button type="button" className="text-link" onClick={()=>dispatch({type:'filters',filters:{}})}>Clear all</button>
      {projection.contextOnly.size>0 && <small role="status">Dashed borders · {projection.contextOnly.size} shown for context</small>}
    </div>}
    {expandedLegend && <div className="box map-key">
      {layered&&<>
        <div className="connection-key">
          <span><i/>Request</span>
          {atlas.chapter&&<span><i data-line="extra"/>Additional link</span>}
          {!atlas.chapter&&<span><i data-line="extra"/>Conditional</span>}
          <span><i data-line="return"/>Return</span>
          <span><i data-line="active"/>Active step</span>
        </div>
        <p>Choose Selection to isolate one link or the links touching a component. Choose Trace links for the reference path or Step links for the arrows into and out of the current step. The number beside × counts visible links. Press × to bring back the other arrows. Filters still apply.</p>
      </>}
      {matrix ? <p>Row numbers identify the source. Column numbers match the destination row. Select an arrow for the link and its evidence. Arrow keys move between links in the same row or column.</p> :
      graph ? <p>The center shows one component. Select a link to read its direction, conditions and sources. The dot marks the current trace step. Playing or stepping through a trace recenters the expanded graph unless you have filters on. Focus a component or start dragging to pause.</p> :
      atlas.chapter ? <><p>A dot shows the current trace step. A double outline marks your selection. {compact?
        'Open the links in a layer to see where each request goes. Select a connection to read its explanation and sources. Outline lists the visible components and connections.':
        'Solid arrows follow the teaching path. Dots mark a return. Dashed arrows add context. A dash followed by dots marks an additional return. Focus a line to follow it from a round start to an arrowhead. Select it for its explanation and sources. Use the arrow keys to move along the connections, or open Outline to read the visible links and their conditions.'}</p>
      {atlas.hasSequence && <p>Sequence follows the lesson in order. Layers groups components by role and includes {atlas.chapter.extra.length} additional connections. Arrows point to the next participant, including when a response travels back up.</p>}
      <p>{atlas.chapter.model} {atlas.chapter.limit}</p></> :
      <p>Read the layer labels from top to bottom. Select a box for its role or the marker on an arrow for its direction and evidence. The outline lists the same components and links.</p>}
      {graph && <p>Choose Center on selection to explore a neighbor. Near opens connections across topics. On the desktop graph, Left and Right move between a component and its links. Up and Down cycle through branches or links. Home finds the center. Enter selects and Escape returns to the Graph button.</p>}
      {layered&&atlas.chapter?.id==='windows'&&!compact&&<p>The native tiles have a second top line. Kernel tiles have a notched corner, drivers a double underline and hardware an end bar. The boundary band splits user and kernel work.</p>}
      <div className="key">{[...new Set(atlas.nodes.map(n=>n.layer))].map((id) =>
        <span key={id} data-layer={id}><Icon name={layers[id][1]} />{layers[id][0]}</span>)}</div>
    </div>}
    {graph && <div className="bar graph-tools"><NeighborhoodButton id={current.graphId} compact/>
      {projection.outside && <button type="button" className="missing-trace" aria-label="Reveal trace participant"
        title="Trace participant outside this view. Bring the current step into focus."
        onClick={() => dispatch({ type: 'reveal', id: atlas.event(current.traceId).componentId })}>
        <Icon name="trace" size={15}/><span>Show trace</span>
      </button>}
      {center && center !== current.graphId && !projection.hidden &&
        <button type="button" onClick={() => dispatch({ type: 'view', projection: 'graph' })}>Center on selection</button>}
      <button type="button" data-action="expand" aria-expanded={current.expanded} onClick={() => {
        const after = project(atlas, { ...current, expanded: !current.expanded });
        announce(`${Math.abs(after.nodes.length - projection.nodes.length)} components ${current.expanded ? 'removed' : 'added'}`);
        dispatch({ type: 'expand' });
      }}>{current.expanded ? 'Collapse' : 'Expand one hop'}</button>
      <span className="sr" aria-live="polite">{notice}</span></div>}
    {full.hidden && <div className="banner">Selection outside this view. Its dossier stays available.
      <button type="button" onClick={() => dispatch({ type: 'reveal', id: atlas.componentOf(atlas.get(current.selectedId)) ?? current.graphId })}>Reveal selection</button>
    </div>}
    {!graph && projection.outside && <div className="banner">Trace participant outside this view.
      <button type="button" onClick={() => dispatch({ type: 'reveal', id: atlas.event(current.traceId).componentId })}>Reveal trace participant</button></div>}
    {!projection.nodes.length ? <div className="box"><p>No components match {Object.values(current.filters).filter(Boolean).join(' and ')||'these filters'} in this view.</p>
      <button type="button" onClick={() => dispatch({ type: 'filters', filters: {} })}>Clear filters</button></div>
      : <div className="projections" data-mode={outline === null ? 'auto' : outline ? 'outline' : 'map'}>
        {isText ? <div className="semantic">{fallback}</div> : <div className="visual">
          {matrix ? <Matrix projection={projection} inspect={inspect}/> :
          graph && isPhone ? <CompactGraph projection={projection} inspect={inspect}/> :
          graph ? <Enhancement loading={fallback} fallback={<><p>Graph unavailable. Inspect the same neighborhood below.</p>{fallback}</>}>
            <Graph atlas={atlas} projection={projection} graphId={current.graphId} zoomLevels={zoomLevels} selectedId={selectedComponent(atlas,current.selectedId) ?? current.selectedId}
              follow={current.expanded && count===0 && (state.playing || state.traceMovement)}
              travelSeconds={state.playing && !state.reduced && !state.discrete && !state.study.preferences?.reduceMotion ? 1.95/state.speed : undefined}
              traceId={current.traceId} select={inspect} layerName={layer=>layerLabels[layer][0]} />
          </Enhancement> : compact ? <CompactLayers projection={projection} inspect={inspect}/> :
            atlas.chapter ? <Diagram projection={projection} inspect={inspect}/> : <Layers projection={projection} />}
        </div>}
      </div>}
    {filters && <Filters close={() => showFilters(false)} />}
  </section>;
}
