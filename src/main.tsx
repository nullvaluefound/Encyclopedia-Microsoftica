import { lazy, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { watchStartupAssets } from './adapters/startup-assets.ts';
import { tabHistory } from './adapters/tab-history.ts';
import { staticContentManifest } from './adapters/content/static-content-manifest.ts';
import catalogIdentity from './generated/windows/catalog.json' with {type:'json'};
import openingData from './generated/windows/opening.json' with {type:'json'};
import { Opening } from './ui/workbench/Opening';
import type { EditorSource } from './ui/workbench/session';
import type { Context } from './domain/learning.ts';
import { createAtlas, atlasFor, prepareAtlas } from './domain/atlas.ts';
import { prepareSearch } from './domain/lookup.ts';
import { stableSerialize } from './domain/content/ordering.ts';
import './ui/styles/tokens.css';
import './ui/styles/global.css';
import './ui/styles/workbench.css';
import './ui/styles/playground.css';
import './ui/styles/map-tools.css';
import './ui/styles/maps.css';
import './ui/styles/matrix.css';
import './ui/styles/header.css';
import './ui/styles/desktop.css';
import './ui/styles/study-dock.css';
import './ui/styles/shell-layout.css';
import './ui/styles/compact-layout.css';
import './ui/styles/dossier.css';
import './ui/styles/panels.css';
import './ui/styles/courses.css';
import './ui/styles/models.css';
import './ui/styles/routes.css';
import './ui/styles/neighbors.css';
import './ui/styles/trace-controls.css';
import './ui/styles/walkthrough.css';
import './ui/styles/sequence.css';
import './ui/styles/practice-links.css';
import './ui/styles/conditions.css';
import './ui/styles/reference.css';
import './ui/styles/code-guide.css';
import './ui/styles/input-editor.css';
import './ui/styles/library.css';
import './ui/styles/lookup.css';
import './ui/styles/arguments.css';
import './ui/styles/experiment-player.css';
import './ui/styles/opening.css';
import './ui/styles/tour.css';
import './ui/styles/wide.css';
import './ui/styles/themes.css';

const element = document.getElementById('root');
if (!element) throw new Error('Application root is missing.');
const root = createRoot(element);
const Graph = lazy(() => import('./adapters/Graph.tsx'));
// Make an already downloaded editor available synchronously. Never hold
// the verified atlas back for the optional editor chunk.
let enhanced:ReturnType<EditorSource['current']>;
let download:ReturnType<EditorSource['load']>|undefined;
const editor:EditorSource={
  current:()=>enhanced,
  load:()=>{
    download??=import('./adapters/Editor.tsx').then(module=>{
      enhanced=module;
      return enhanced;
    },()=>{
      enhanced=null;
      return null;
    });
    return download;
  },
};

function stage(message:string) {
  const line=document.querySelector('.atlas-load [role=status]');
  if(line)line.textContent=message;
}

const assets=watchStartupAssets();

function unavailable() {
  async function retry(button:HTMLButtonElement){
    assets.stop();
    button.disabled=true;
    button.textContent='Retrying…';
    try{await assets.refresh();}
    finally{location.reload();}
  }
  root.render(<main className="atlas-load failed">
    <div className="load-wordmark"><img alt="" src={`${import.meta.env.BASE_URL}atlas.svg`} width="38" height="38"/><span><b>Micro</b>softica</span></div>
    <h1>Atlas unavailable</h1>
    <p role="alert">The atlas could not load and verify this copy. Check that all files belong to the same release and open it again.</p>
    <small>{import.meta.env.MODE==='pages'?'Reconnect and try again. The atlas needs its scripts and data files to start.':'For the Windows folder, keep the launcher running. For the portable edition, use the complete HTML file.'}</small>
    <button type="button" onClick={e=>void retry(e.currentTarget)}>Try again</button>
  </main>);
}

async function digest(text:string){
  const raw=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return 'sha256:'+Array.from(new Uint8Array(raw),x=>x.toString(16).padStart(2,'0')).join('');
}
// Give input, layout and paint a turn while the large index is checked.
// On engines without scheduler.yield a fresh MessageChannel per batch can
// incur a frame of latency. Reserve it for background tabs with slow timers.
async function nextTask(){
  const {scheduler}=globalThis as typeof globalThis & {scheduler?:{yield?:()=>Promise<void>}};
  if(scheduler?.yield)return scheduler.yield();
  if(!document.hidden)return new Promise<void>(done=>window.setTimeout(done,0));
  await new Promise<void>(done=>{
    const ports=new MessageChannel();
    ports.port1.onmessage=()=>{ports.port1.close();ports.port2.close();done();};
    ports.port2.postMessage(null);
  });
}

async function mount() {
  if (staticContentManifest.status !== 'ready') return unavailable();
  const { manifest } = staticContentManifest;
  const hash=location.hash;
  stage('Checking the opening maps…');
  const content = `${stableSerialize({ pack: manifest.pack, ...manifest.records })}\n--examples--\n${stableSerialize(manifest.examples)}`;
  const [fileId,openingId]=await Promise.all([digest(content),digest(stableSerialize(openingData))]);
  if(fileId!==manifest.digest||openingId!==catalogIdentity.openingDigest)return unavailable();
  // Show only independently checked content. The index and the learning
  // store must both be ready before saved records or edits are available.
  const navigation=tabHistory();
  let selection:Context|undefined;
  let viewedAddress=hash;
  if(!hash||hash==='#top'||hash==='#/file-open'){
    const first=createAtlas(manifest,openingData,openingId);
    const chosen=hash==='#/file-open'?atlasFor(first,manifest.pack.entryWorkflowId):first;
    root.render(<Opening atlas={chosen} address={hash} navigation={navigation}
      select={value=>{selection=value;viewedAddress=value?navigation.readHash():hash;}}/>);
  }
  stage('Loading the topic index…');
  const [{windowsCatalog},{AppShell},{browserEnvironment}]=await Promise.all([
    import('./adapters/content/catalog-data.ts'),import('./ui/workbench/AppShell'),import('./adapters/browser.ts'),
  ]);
  // On a wide fresh visit the code playground is visible immediately.
  // Fetch the optional editor while validating the catalog. Mount it only
  // after verification and keep the plain-text fallback for a failed load.
  if(!hash&&matchMedia('(width >= 1199.5px)').matches)void editor.load();
  await nextTask();
  stage('Verifying the atlas…');
  const catalogHash=await digest(stableSerialize(windowsCatalog));
  if(catalogHash!==catalogIdentity.digest)return unavailable();
  await nextTask();
  let started=performance.now();
  const interval='scheduler' in globalThis?8:14;
  const pause=()=>{
    if(performance.now()-started>=interval)return nextTask().then(()=>{started=performance.now();});
    return undefined;
  };
  stage('Linking components, diagrams and labs…');
  const atlas=await prepareAtlas(manifest,windowsCatalog,catalogHash,pause);
  assets.stop();
  const env=browserEnvironment(atlas,navigation);
  stage('Opening your workspace…');
  const initial=await env.repository.load();
  const opening=selection&&viewedAddress===location.hash?{opening:selection}:{};
  const target=document.activeElement?.closest<HTMLElement>('[data-node-id],[data-edge-id]')?.dataset;
  const focused=document.activeElement?.closest('.opening')&&viewedAddress===location.hash?
    {openingFocus:target?.nodeId??target?.edgeId??'reading'}:{};
  // Commit the handoff before accepting another input on the opening map.
  flushSync(()=>root.render(<StrictMode><AppShell atlas={atlas} env={env} initial={initial} Graph={Graph}
    editor={editor} {...opening} {...focused}/></StrictMode>));
  await nextTask();
  await prepareSearch(atlas,pause);
}
if(import.meta.env.MODE==='pages'&&window.self!==window.top){
  root.render(<main className="atlas-load">
    <h1>Encyclopedia Microsoftica</h1>
    <a href={location.href} target="_blank" rel="noopener noreferrer">Open the atlas in its own tab</a>
  </main>);
}else{
  mount().catch(unavailable);
}
