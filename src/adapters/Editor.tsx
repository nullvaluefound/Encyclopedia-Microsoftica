import { useEffect, useLayoutEffect, useRef } from 'react';
import { EditorState, Compartment, StateField } from '@codemirror/state';
import { EditorView, Decoration, keymap, lineNumbers } from '@codemirror/view';
import { cpp } from '@codemirror/lang-cpp';
import type { EditorProps } from '../application/ports.ts';
import { byteLimit } from '../domain/simulation/recognizer.ts';
import { tokens } from '../application/snippet.ts';

function syntaxFor(doc: string) {
  return Decoration.set(tokens(doc).map(({from,to,tone}) =>
    Decoration.mark({class:`syntax-${tone}`}).range(from,to)));
}
const syntax = StateField.define({
  create(state) { return syntaxFor(state.doc.toString()); },
  update(value, transaction) { return transaction.docChanged ? syntaxFor(transaction.newDoc.toString()) : value; },
  provide: (state) => EditorView.decorations.from(state),
});

// A shared extension registers a single set of rules, even when language
// changes replace the editor and its shadow root many times.
const editorTheme = EditorView.theme({
  '&': { color: 'var(--ink)', backgroundColor: 'var(--code)', fontSize: 'var(--editor-font-size,13px)', height:'100%', minHeight:0 },
  '&.cm-focused': { outline:'2px solid var(--focus)', outlineOffset: '-2px' },
  '.cm-content': { caretColor:'var(--focus)', padding: 'var(--editor-inset,8px) 0' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: 'var(--editor-leading,1.5)', minHeight:0, height:'100%', overflow:'auto' },
  '.syntax-string': { color:'var(--syntax-string)' },
  '.syntax-keyword': { color:'var(--syntax-keyword)' },
  '.syntax-call': { color:'var(--syntax-call)' },
  '.syntax-literal': { color:'var(--syntax-literal)' },
  '.syntax-type': { color:'var(--syntax-type)' },
  '.cm-gutters': { backgroundColor: 'var(--bench)', color: 'var(--ink2)', borderRight: '1px solid var(--border)' },
  '.cm-active-mapping': { backgroundColor:'var(--selected)', color:'var(--focus)', textDecoration: 'underline' },
  '.cm-issue': { textDecoration:'underline wavy var(--error)', textUnderlineOffset:'3px' },
}, { dark: true });

// The open shadow root lets style-mod use a shared constructed stylesheet.
// Do not mount into the document or relax the static CSP for the editor.
export default function Editor(props: EditorProps) {
  const container = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const synchronize = useRef<((text: string) => void) | null>(null);
  const marks = useRef(new Compartment());
  const last = useRef(props);
  last.current = props;
  const { language, label, highlight, secondHighlight, jump, issue, issueRange, description } = props;
  useEffect(() => {
    const host = container.current;
    if (!host || !('adoptedStyleSheets' in ShadowRoot.prototype)) throw new Error('Constructed stylesheets unavailable.');
    const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    type Snapshot={text:string;anchor:number;head:number};
    function snapshot(state:EditorState):Snapshot{
      const {anchor,head}=state.selection.main;
      return {text:state.doc.toString(),anchor,head};
    }
    const undo: Snapshot[] = [];
    const redo: Snapshot[] = [];
    let replacing = false;
    let external = false;
    let composingChange = false;
    // Convert the actual pointed character to a source offset, including
    // wrapped lines. Empty space beyond the line has no source meaning.
    let pending=0;
    function dismiss(){
      cancelAnimationFrame(pending);
      last.current.probe?.();
    }
    function restore(source: Snapshot[], target: Snapshot[]) {
      const view = editor.current;
      const saved = source.pop();
      if (!view || !saved) return true;
      replacing = true;
      target.push(snapshot(view.state));
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: saved.text },
        selection:{anchor:saved.anchor,head:saved.head},scrollIntoView:true });
      replacing = false;
      return true;
    }
    // Native editing in a contenteditable shadow root can merge adjacent
    // blank lines. Insert line breaks through the same bounded transaction
    // path as typing and preserve IME and modified shortcut handling.
    function lineBreak(target:EditorView){
      if(target.composing)return false;
      target.dispatch({...target.state.replaceSelection('\n'),scrollIntoView:true,userEvent:'input.type'});
      return true;
    }
    const view = new EditorView({
      parent: root, root,
      state: EditorState.create({
        doc: last.current.text,
        extensions: [
          lineNumbers(), EditorView.lineWrapping, marks.current.of([]), syntax,
          ...(language === 'c' ? [cpp()] : []),
          // Firefox can finish the composition before the matching
          // document change arrives. Each new composition still starts
          // its own undo group, even on adjacent IME commits.
          EditorView.domEventObservers({
            compositionstart(){composingChange=false;},
          }),
          EditorView.domEventHandlers({
            keydown(event,view) {
              if(!last.current.probe)return false;
              dismiss();
              if(event.key!=='F2'||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.isComposing)return false;
              if(!event.repeat)last.current.probe({offset:view.state.selection.main.from});
              return true;
            },
            pointermove(event,view) {
              if(!last.current.probe||event.pointerType!=='mouse')return;
              if(event.buttons||!view.state.selection.main.empty){dismiss();return;}
              const x=event.clientX,y=event.clientY;
              cancelAnimationFrame(pending);
              pending=requestAnimationFrame(()=>{
                const hit=view.posAndSideAtCoords({x,y});
                const offset=hit?hit.pos-(hit.assoc<0?1:0):-1;
                const box=offset>=0&&offset<view.state.doc.length?view.coordsForChar(offset):null;
                if(!box||x<box.left-1||x>box.right+1||y<box.top-1||y>box.bottom+1){
                  last.current.probe?.();
                  return;
                }
                last.current.probe?.({offset,box:{x:box.left,y:box.top,width:box.right-box.left,height:box.bottom-box.top}});
              });
            },
            pointerleave(){dismiss();},
            pointerdown(){dismiss();},
          }),
          keymap.of([{key:'Enter',run:lineBreak,shift:lineBreak}, { key: 'Mod-z', run: () => restore(undo,redo) }, { key: 'Mod-y', run: () => restore(redo,undo) },
            { key: 'Mod-Shift-z', run: () => restore(redo,undo) }]),
          EditorView.contentAttributes.of({ 'aria-label': label, 'aria-description': 'Simulation only. Tab leaves the editor. Ctrl or Command Z undoes an edit.',
            tabindex: '0', spellcheck: 'false', autocorrect: 'off', autocapitalize: 'none' }),
          EditorState.changeFilter.of((transaction) => {
            if (!transaction.docChanged) return true;
            const text = transaction.newDoc.length > 16384 ? null : transaction.newDoc.toString();
            if (text !== null && byteLimit(text) === text.length) return true;
            queueMicrotask(() => last.current.rejectSize());
            return false;
          }),
          editorTheme,
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              // CodeMirror tags the candidate updates made by a single
              // input method session. Back up the original selection once,
              // so Undo never restores a half-composed character.
              const composition=update.transactions.some(tr=>tr.isUserEvent('input.type.compose'));
              const first=update.transactions.some(tr=>tr.isUserEvent('input.type.compose.start'));
              if (!replacing) {
                if(!composition||first||!composingChange){
                  undo.push(snapshot(update.startState));
                  if (undo.length > 80) undo.shift();
                }
                redo.length = 0;
              }
              composingChange=composition;
              if (!external) last.current.change(update.state.doc.toString());
            }
            if (update.selectionSet || update.docChanged) {
              const offset = update.state.selection.main.head;
              const line = update.state.doc.lineAt(offset);
              last.current.locate(line.number, offset-line.from+1);
            }
          }),
        ],
      }),
    });
    editor.current = view;
    synchronize.current = (text) => {
      const before = view.state.doc.toString();
      if (before === text) return;
      let from = 0;
      while (from < before.length && before[from] === text[from]) from++;
      let tail = 0;
      while (tail < Math.min(before.length,text.length)-from && before[before.length-1-tail] === text[text.length-1-tail]) tail++;
      external = true;
      try {
        // A preset or translated program can update an unfocused editor.
        // Its next measurement must not pull the page away from the answer.
        view.dispatch({ changes: {from,to:before.length-tail,insert:text.slice(from,text.length-tail)}, scrollIntoView:view.hasFocus });
      } finally { external = false; }
    };
    return () => { cancelAnimationFrame(pending); view.destroy(); editor.current = null; synchronize.current = null; };
  }, [language, label]);

  // Commit external edits before another input can reach CodeMirror. A
  // passive effect could otherwise write the previous value back between
  // two keystrokes and collapse the caret to the previous line.
  useLayoutEffect(() => { synchronize.current?.(props.text); }, [props.text]);
  useEffect(() => {
    const view = editor.current;
    if (!view) return;
    const marker=Decoration.set([highlight,secondHighlight,issueRange].flatMap(item=>
      item && item.end<=view.state.doc.length && item.start<item.end ?
        [Decoration.mark({class:item===issueRange?'cm-issue':'cm-active-mapping'}).range(item.start,item.end)]:[]),true);
    view.dispatch({ effects: marks.current.reconfigure(EditorView.decorations.of(marker)) });
  }, [highlight,secondHighlight,issueRange]);
  useEffect(() => {
    const view = editor.current;
    if (!view) return;
    view.contentDOM.setAttribute('aria-invalid', issue ? 'true' : 'false');
    view.contentDOM.setAttribute('aria-description', issue || description || 'Simulation only. F2 explains the expression. Ctrl Space edits inputs. Tab leaves the editor. Ctrl or Command Z undoes an edit.');
  }, [issue,description]);
  useEffect(() => {
    const view = editor.current;
    if (view && jump) {
      view.focus();
      view.dispatch({ selection: { anchor: Math.min(jump.start, view.state.doc.length), head: Math.min(jump.end, view.state.doc.length) }, scrollIntoView: true });
    }
  }, [jump]);
  useEffect(()=>{
    const view=editor.current;
    const n=props.followLine;
    if(!view||!n||n>view.state.doc.lines)return;
    // Playback follows a line inside the editor only. An editor-wide
    // scrollIntoView also moves the containing dialog away from the result.
    view.requestMeasure({
      key:editor,
      read(current){
        // A language or exercise switch may replace the editor before the
        // measurement runs, even when the new example follows the same line.
        if(editor.current!==current||last.current.language!==language||last.current.label!==label||
          last.current.followLine!==n||n>current.state.doc.lines)return null;
        const box=current.scrollDOM;
        const line=current.lineBlockAt(current.state.doc.line(n).from);
        const top=current.documentTop+line.top-box.getBoundingClientRect().top;
        const bottom=top+Math.min(line.height,box.clientHeight);
        if(top<0)return box.scrollTop+top;
        if(bottom>box.clientHeight)return box.scrollTop+bottom-box.clientHeight;
        return null;
      },
      write(offset,current){
        if(offset!==null)current.scrollDOM.scrollTop=offset;
      },
    });
  },[props.followLine,language,label]);
  return <div className="editor" ref={container} />;
}
