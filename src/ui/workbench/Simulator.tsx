import { ResultButton } from './ResultButton';
import { useEffect, useRef, useState } from 'react';
import type { EditorProps } from '../../application/ports.ts';
import { replacementReason } from '../../application/workbench.ts';
import { inputLinks } from '../../domain/content/file-open.ts';
import { byteLimit, recognize, withSharing, type Mapping, type Range } from '../../domain/simulation/recognizer.ts';
import { Confirm, EvidenceButton, Tabs } from './Controls';
import { EditorSlot, useEditorSlot } from './EditorSlot';
import { PanePosition } from './PanePosition';
import { Icon } from './Icon';
import { Outcome } from './Outcome';
import { RunHistoryButton } from './RunHistoryButton';
import { CompareButton } from './Compare';
import { useCodeGuide } from './CodeGuide';
import { useInputEditor } from './InputEditor';
import { AnimateResult } from './AnimateResult';
import { useStepTarget } from './StepButton';
import { useBench } from './session';
import { useResultPane } from './useResultPane';

export function PlainEditor({ text, label, issue, jump, locate, change, probe }: EditorProps) {
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (jump && box.current) {
      box.current.focus();
      box.current.setSelectionRange(jump.start, jump.end);
    }
  }, [jump]);
  return <textarea ref={box} className="plain-editor" aria-label={label} value={text} rows={10}
    aria-invalid={!!issue} spellCheck={false} aria-describedby={issue ? 'diagnostic editor-help' : 'editor-help'}
    onChange={(e) => change(e.target.value)}
    aria-keyshortcuts={probe?'F2':undefined}
    onKeyDown={e=>{
      if(!probe||e.key!=='F2'||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.nativeEvent.isComposing)return;
      e.preventDefault();
      if(!e.repeat)probe({offset:e.currentTarget.selectionStart});
    }}
    onSelect={(e) => {
      const before = e.currentTarget.value.slice(0, e.currentTarget.selectionStart).split('\n');
      locate(before.length, (before.at(-1)?.length ?? 0)+1);
    }} />;
}

export function Simulator() {
  const { atlas, state, current, dispatch } = useBench();
  const dirty = state.draft!==atlas.examples[current.exampleId];
  const { draft, simulation, diagnostic } = state;
  const example = atlas.example(current.exampleId);
  const languages = atlas.records.languageExamples;
  const slot=useEditorSlot();
  const {plain}=slot;
  const [cursor, setCursor] = useState('1 · Col 1');
  const [jump, go] = useState<Range | null>(null);
  const [epoch, restart] = useState(0);
  const [question, ask] = useState<{ id: string; reason: string } | null>(null);
  const [sizeError, warn] = useState(false);
  const inputs=useInputEditor(go,()=>warn(false));
  const guide=useCodeGuide(go);
  const call = atlas.node(atlas.startNode);
  const activeInput = atlas.mappedInput(current.traceId,current.selectedId);
  // The dossier can also change the example. Retain the editor preference
  // but discard transient cursor and error state for the previous text.
  const activeExample = useRef(current.exampleId);
  useEffect(() => {
    if (activeExample.current === current.exampleId) return;
    activeExample.current = current.exampleId;
    go(null); warn(false); setCursor('1 · Col 1');
  }, [current.exampleId]);
  useStepTarget(go);
  function switchLanguage(id: string, replace = false) {
    ask(null); go(null); restart(epoch+1); warn(false); setCursor('1 · Col 1');
    dispatch({ type: 'language', id, replace });
  }
  function choose(id: string) {
    if (id === current.exampleId) return;
    const reason = replacementReason(atlas, state, id);
    if (reason) ask({ id, reason });
    else switchLanguage(id);
  }
  const issue = diagnostic ? diagnostic.code + ' · Line ' + diagnostic.line + ', column ' + diagnostic.column +
    ' · ' + diagnostic.message + ' ' + diagnostic.action : '';
  const props: EditorProps = {
    text: draft, language: example.language, label: `${example.title} simulation editor`,probe:guide.probe,
    revision: state.revision, issue, issueRange:diagnostic??undefined, jump, highlight: simulation && activeInput ? simulation.ranges[activeInput] : null,
    change(text) {
      const tooLarge = byteLimit(text) !== text.length;
      warn(tooLarge);
      if (tooLarge) return;
      go(null); dispatch({ type: 'edit', text });
    },
    locate(line, column) { inputs.locate(line,column);setCursor(`${line} · Col ${column}`); },
    rejectSize() { warn(true); },
  };
  function pointTo(key: Mapping) {
    if (!simulation) return;
    go({ ...simulation.ranges[key] });
    dispatch({ type: 'explain', point:key });
  }
  const shareClaim = atlas.get(atlas.explain('share').claimId);
  const resultClaim = atlas.get(atlas.explain('result').claimId);
  const outcome = simulation?.outcome;
  const parsed = recognize(example.language,draft);
  const output = useResultPane(sizeError);
  function setSharing(shared: boolean) {
    if (!parsed.ok || (parsed.value.share === 'read') === shared) return;
    const text = withSharing(example.language,draft,shared?'read':'none');
    if (text === undefined) warn(true);
    else props.change(text);
  }
  function submit(validateOnly: boolean) {
    dispatch({type:'simulate',validateOnly});
    output.current?.scrollTo({top:0});
  }
  return <div className="simulator">
    <div className="edit-column">
      <div className="editor-tabs">
        <Tabs label="Language" panel="example" values={languages.map((entry) => entry.title)} value={example.title}
          choose={(value) => { const item = languages.find((lang) => lang.title === value); if (item) choose(item.id); }} />
        {inputs.control}
        {guide.control}
        <button type="button" className="swap-editor" aria-label={plain?'Enhanced editor':'Plain editor'}
          aria-pressed={plain} title={plain?'Use syntax highlighting':'Use plain text'}
          onClick={() => { go(null); slot.toggle(); }}>
          <Icon name={plain?'code':'terminal'} size={15}/>
        </button>
      </div>
      <div id="example" role="tabpanel" aria-label={`${example.title} example`} onKeyDownCapture={inputs.shortcut}
        onKeyDown={event=>{
          if((event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing && event.key==='Enter'){
            event.preventDefault();
            submit(false);
          }
        }}>
        <div className="write-area" key={current.exampleId + epoch} onFocusCapture={slot.hold}>
          <EditorSlot slot={slot} options={props} Basic={PlainEditor}/>
        </div>
        <div id="editor-help" className="hint">Ln {cursor} · F2 explains · Tab exits · Ctrl/⌘ Z undoes · 16 KiB</div>
        <div className="actions sim-actions">
          <button type="button" className="primary" onClick={() => submit(false)}>
            <Icon name="play" size={15} />Simulate file open
          </button>
          <button type="button" onClick={() => submit(true)}>Validate</button>
          <button type="button" disabled={!dirty} onClick={() => ask({ id: example.id, reason: `Your draft will be replaced with the reviewed ${example.title} example. This cannot be undone.` })}>
            <Icon name="reset" size={15}/>Reset example
          </button>
        </div>
      </div>
    </div>
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users need a scroll target for the output pane. */}
    <section className="result" ref={output} aria-label="Simulation output and guidance" tabIndex={0}>
      <PanePosition/>
      <div className="result-title">
        <h3>{outcome ? 'Simulated result' : diagnostic ? 'Check your example' : 'File open'}</h3>
        <small>{dirty ? 'Edited in this tab' : 'Reviewed example'}</small>
        <CompareButton/>
        <RunHistoryButton/>
      </div>
      {sizeError && <p role="alert">SIZE · That change exceeded 16 KiB. The draft was left unchanged. Shorten the input and try again.</p>}
      {diagnostic && <div className="box error" role="alert" id="diagnostic">
        <p>{issue}</p><button type="button" onClick={() => go({ ...diagnostic })}>Focus issue</button>
      </div>}
      {state.stale && <p className="warning">Earlier result is stale. Simulate again to refresh it.</p>}
      {outcome && <div className="sim-status" role="status">
        <Outcome status={outcome.status}>{outcome.status} · {outcome.eventIds.length} modeled events</Outcome>
        <p>Another compatible reader · <b>{outcome.compatibleReader === 'blocked' ? 'blocked while open' : 'allowed by sharing'}</b></p>
        <div className="bar"><small>No code execution or file access.</small><AnimateResult/></div>
      </div>}
      {simulation && !outcome && <p className="positive" role="status">Valid teaching form. Choose Simulate file open to see a modeled result.</p>}
      {!simulation && !diagnostic && <p>Try both sharing modes. Can another reader open the same file at the same time?</p>}
      <fieldset className="actions sharing" aria-label="Set sharing in the example">
        <button type="button" disabled={!parsed.ok} aria-pressed={parsed.ok && parsed.value.share === 'read'} onClick={() => setSharing(true)}>Share read</button>
        <button type="button" disabled={!parsed.ok} aria-pressed={parsed.ok && parsed.value.share === 'none'} onClick={() => setSharing(false)}>Exclusive</button>
      </fieldset>
      {!simulation && <>
        <small>{call.title} · {atlas.pack.scenario.access} · {atlas.pack.scenario.disposition} · {atlas.pack.scenario.completion}</small>
        <p>{example.subset}</p>
        <p>Try a different file name in <code>C:/Atlas/</code>. Use a simple name such as <code>report.txt</code>.</p>
      </>}
      {simulation && <>
        {outcome && <button className="text-link" type="button"
          onClick={() => dispatch({type:'step', index:0, reveal:true})}>
          <Icon name="trace" />Follow this request <Icon name="next" size={15}/>
        </button>}
        {outcome&&<ResultButton/>}
        <h3>Normalized inputs · Simulation IR v1</h3>
        <small>Choose an input to find it in the code and inspect its meaning in the dossier.</small>
        <div className="actions mappings">
          {inputLinks.map((key) =>
            <button type="button" key={key} data-mapping={key} onClick={() => pointTo(key)}>
              {key} · {key === 'call' ? call.title : key === 'read' ? simulation.ir.access : simulation.ir[key]}
            </button>)}
        </div>
        <details><summary>Canonical IR</summary><pre data-ir>{JSON.stringify(simulation.ir,null,2)}</pre></details>
        {outcome && <>
          <button type="button" className="text-link" onClick={() => dispatch({type:'explain',point:'result'})}>Inspect the returned handle <Icon name="next" size={15}/></button>
          <p>{resultClaim.kind === 'claim' && resultClaim.statement}</p>
          <EvidenceButton id={resultClaim.id} label="Result evidence" />
          <p>{shareClaim.kind === 'claim' && shareClaim.statement}</p>
          <EvidenceButton id={shareClaim.id} label="Sharing evidence" />
          <details><summary>Determinism key</summary><pre data-key>{outcome.key}</pre></details>
          <h3>Explore the simulated trace</h3>
          <ol className="results-list">{outcome.eventIds.map((id,index) =>
            <li key={id}><button type="button" data-result-event={id} onClick={() => dispatch({ type: 'step', index, reveal: true })}>
              {index+1} · {atlas.event(id).title}
            </button></li>)}</ol>
        </>}
      </>}
      <details><summary>How simulation works</summary>
        <p>The editor recognizes one fixed teaching fragment per language. It checks up to 500 tokens and 16 levels of nesting. No code runs and no files are accessed. The model assumes the local target exists, access succeeds and no earlier open conflicts.</p>
        <p>Switching languages keeps compatible file and sharing values. Formatting and equivalent literal spellings return to the reviewed form. Drafts are kept in this tab only.</p>
      </details>
      <EvidenceButton id={example.id} label="Example evidence" />
    </section>
    {question && <Confirm title={question.id === example.id ? 'Reset example' : 'Replace edits'} message={question.reason}
      cancel={() => ask(null)} accept={() => switchLanguage(question.id, true)} />}
  </div>;
}
