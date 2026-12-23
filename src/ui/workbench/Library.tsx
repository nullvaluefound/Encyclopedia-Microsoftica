import type { Experiment } from './ExperimentButton';
import type { ListingTarget } from './ListingButton';
import type { FileTarget } from '../../domain/system-files.ts';
import type { ResultTarget } from '../../domain/results.ts';
import { lazy, useEffect, useRef, useState } from 'react';
import { counted } from './labels';
import { Saved } from './Saved';
import { WorkbenchHelp } from './WorkbenchHelp';
import { exportStudy, maxImportBytes, readImport, type Study } from '../../domain/learning.ts';
import { Courses, type CoursePage } from './Courses';
import { Index } from './Index';
import { Dialog, Enhancement } from './Controls';
import { useBench } from './session';
import type { ProgramTarget } from './ProgramButton';

const ExperimentsPanel=lazy(()=>import('./ExperimentsPanel'));
const Listings=lazy(()=>import('./Listings'));
const ProgramLab=lazy(()=>import('./ProgramLab'));
export type LibraryPage = 'jump' | 'investigations' | 'office' | 'system' | 'stories' | 'listings' | 'experiments' | 'programs' | 'help' | 'saved' | 'storage' | 'glossary' | 'notes' | 'bookmarks' | CoursePage;
const names = { help: 'Workbench help', saved: 'Bookmarks and notes', storage: 'Learning state', glossary: 'Glossary',
  notes:'Saved notes',bookmarks:'Bookmarks',paths:'Learning paths',progress:'Learning progress',topics:'Encyclopedia index',index:'Encyclopedia index',
  settings:'Display settings',labs:'Guided labs',updates:'Study reminders',experiments:'Interactive experiments',programs:'Multi-call labs',listings:'Complete examples' };

export function Library({ page, close, open, begin, experiment, program, listing, source, file, result, rebuild }: { page: Exclude<LibraryPage,'jump'|'stories'|'system'|'office'|'investigations'>; close(): void; open(page:LibraryPage):void; begin():void; experiment:Experiment; program:ProgramTarget; listing:ListingTarget; source:string|undefined; file:FileTarget|undefined; result:ResultTarget|undefined; rebuild(id:string):void }) {
  const { atlas, state, saved, saving, replace, env, exported, initial, needsBackup } = useBench();
  const { attempts, artifacts } = state.study;
  const entries = Object.entries(artifacts);
  const envelope = env.repository.inspect(state.study);
  const json = page==='storage'?exportStudy(envelope):'';
  const [message, say] = useState('');
  const [pending, ask] = useState<{ kind: 'reset' | 'import' | 'reload'; study: Study | null } | null>(null);
  const [blocked, block] = useState(false);
  const [download,requested]=useState<Study>();
  const trigger = useRef<HTMLElement | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (pending) cancel.current?.focus();
    else if (trigger.current) {
      trigger.current.focus();
      trigger.current = null;
    }
  }, [pending]);
  const portable=initial.mode==='portable';
  const modified = saved.mode === 'memory'||portable;
  const titleOf = pending?.kind === 'import' ? 'Replace learning state' : pending?.kind === 'reload' ? 'Reload saved version' : 'Reset learning state';
  const disabled = saved.mode === 'conflict' || saved.mode === 'readonly';
  async function inspect(file: File | null) {
    if (!file) return;
    say('');
    if (file.size > maxImportBytes) { say('Import exceeds 1 MiB. Nothing changed.'); return; }
    block(true);
    try {
      const parsed = readImport(atlas, new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
      if (!parsed.ok) { say(`Import rejected (${parsed.error}). Existing data is unchanged.`); return; }
      ask({ kind: 'import', study: parsed.value.study });
    } catch { say('This file could not be read as UTF-8. Nothing changed.'); }
    finally { block(false); }
  }
  async function confirm() {
    if (!pending || blocked) return;
    block(true);
    const ok = await replace(pending.kind === 'reload' ? 'reload' : pending.study);
    block(false);
    say(ok ? modified && pending.kind !== 'reload' ? 'Updated the session in this tab only.' :
      pending.kind === 'reset' ? 'Local learning records removed and deletion verified.' :
        pending.kind === 'reload' ? 'Saved version reloaded.' : 'Replacement verified.' : 'Could not verify the change. Your session is intact.');
    ask(null);
  }
  return <Dialog title={names[page]} close={close} locked={blocked}>
    {page==='experiments'?<Enhancement loading={<p role="status">Loading experiments…</p>}
      fallback={<p role="alert">Experiments could not load. Use the maps and visual examples in the workbench.</p>}>
      <ExperimentsPanel initial={experiment} close={close}/>
    </Enhancement>:page==='listings'?<Enhancement loading={<p role="status">Loading complete examples…</p>}
      fallback={<p role="alert">Complete examples could not load. Close and reopen the app to try again.</p>}>
      <Listings initial={listing} close={close}/>
    </Enhancement>:page==='programs'?<Enhancement loading={<p role="status">Loading multi-call labs…</p>}
      fallback={<p role="alert">Multi-call labs could not load. Close and reopen the app to try again.</p>}>
      <ProgramLab close={close} initial={program}/>
    </Enhancement>:page!=='help' && page!=='storage' && page!=='glossary' && page!=='notes' && page!=='bookmarks' && page!=='saved' &&
      <Courses system={()=>open('system')} key={result?JSON.stringify(result):file?.name??source??page} result={result} page={page} close={close} source={source} file={file} rebuild={rebuild}/>}
    {page === 'help' && <WorkbenchHelp begin={begin} open={open}/>}
    {page === 'glossary' && <div className="course-browser"><Index kind="Terms" close={close}/></div>}
    {(page==='saved'||page==='bookmarks'||page==='notes')&&<Saved page={page} close={close}/>}
    {page === 'storage' && <>
      {portable&&<section className="tour-intro">
        <h3>{needsBackup?'Export before closing':import.meta.env.MODE==='pages'?'Web edition':'Portable edition'}</h3>
        <p>Changes last only until this tab closes or reloads. Export JSON to keep your progress and private notes. Check that your download finished, then import the file the next time you open the atlas.</p>
      </section>}
      {!portable&&needsBackup&&<section className="tour-intro">
        <h3>Export before closing</h3>
        <p>Your latest changes are only in this tab. Export JSON and check the downloaded file before closing, reloading or replacing this session.</p>
      </section>}
      <p>{!portable&&'Notes, bookmarks, answers and navigation are stored in this browser when available. '}Draft code and results stay in memory and are excluded from export.</p>
      <dl className="facts">
        <dt>Storage</dt><dd>{import.meta.env.MODE==='pages'&&portable?'Web edition':saved.mode} · {saving ? 'Saving' : saved.mode === 'unsaved' ? 'Save failed' : ['durable','migrated'].includes(saved.mode)?'Local only':'This tab only'}</dd>
        <dt>Version</dt><dd>Schema {envelope.schemaVersion} · Revision {envelope.revision}</dd>
        <dt>Pack</dt><dd>{atlas.pack.packId}@{atlas.pack.version}</dd>
        <dt>Export size</dt><dd>{new TextEncoder().encode(json).length} bytes</dd>
        <dt>Contents</dt><dd>{[
          counted(entries.filter(([,v])=>v.note).length,'note'),
          counted(entries.filter(([,v])=>v.bookmark).length,'bookmark'),
          counted(Object.keys(attempts).length,'check')+' attempted',
          counted(Object.keys(state.study.practice??{}).length,'lab goal')+' met',
          counted(Object.keys(state.study.programGoals??{}).length,'multi-call goal')+' met',
          counted(Object.keys(state.study.traceGoals??{}).length,'trace')+' rebuilt',
          counted(entries.filter(([,v])=>v.walk).length,'saved route')+' in bookmarks',
        ].join(' · ')}</dd>
      </dl>
      {saved.message && <p className="warning">{saved.message}</p>}
      <p role="status">{message}</p>
      <details><summary>Inspect local JSON</summary><pre>{json}</pre></details>
      <div className="actions">
        <button type="button" className={portable||needsBackup?'primary':''} onClick={() => {
          env.download(json);
          if(portable||needsBackup){requested(state.study);say('Download requested. Check for microsoftica-learning.json before leaving.');}
        }}>Export JSON</button>
        {needsBackup&&download===state.study&&<button type="button" onClick={()=>{
          exported();say('Backup acknowledged. New changes will turn the export reminder back on.');
        }}>I saved this backup</button>}
        <button type="button" disabled={disabled || saving || blocked || !!pending} onClick={(e) => {
          trigger.current = e.currentTarget; ask({ kind: 'reset', study: null });
        }}>Reset learning state</button>
        {!portable&&<button type="button" disabled={saving || blocked || !!pending} onClick={(e) => {
          trigger.current = e.currentTarget; ask({ kind: 'reload', study: null });
        }}>Reload saved version</button>}
      </div>
      <label>Import local JSON · 1 MiB maximum
        <input type="file" accept=".json,application/json" disabled={disabled || saving || blocked || !!pending}
          onChange={(event) => {
            trigger.current = event.currentTarget;
            const file = event.target.files?.item(0); event.target.value = ''; void inspect(file ?? null);
          }} />
      </label>
      {pending && <section className="box warning" aria-label={titleOf}>
        <h3>{titleOf}</h3>
        <p>{pending.kind === 'reset' ? 'Delete' : 'Replace'} all notes, bookmarks, answers, saved routes, completed goals, preferences, saved navigation and editor drafts
          {pending.kind === 'reload' || modified ? ' in this tab.' : ' in this browser, including any quarantined record.'} This cannot be undone.</p>
        {pending.study && <p>Incoming state has {counted(Object.keys(pending.study.artifacts).length,'saved item')}, {
          counted(Object.keys(pending.study.attempts).length,'attempted check')}, {
          counted(Object.keys(pending.study.practice??{}).length,'lab goal')} met, {
          counted(Object.keys(pending.study.programGoals??{}).length,'multi-call goal')} met and {
          counted(Object.keys(pending.study.traceGoals??{}).length,'trace')} rebuilt.</p>}
        <div className="actions"><button type="button" ref={cancel} disabled={blocked} onClick={() => ask(null)}>Cancel</button>
          <button type="button" disabled={blocked} className="danger" onClick={() => void confirm()}>Confirm {pending.kind}</button></div>
      </section>}
    </>}
  </Dialog>;
}
