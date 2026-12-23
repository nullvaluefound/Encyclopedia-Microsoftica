import { Component, createContext, Suspense, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { useBench } from './session';
import { trackDialogOrigin } from './focus';

export function Tabs<T extends string>({ values, value, label, choose, panel }: {
  values: readonly T[]; value: T; label: string; choose(item: T): void; panel: string;
}) {
  return <div className="tabs" role="tablist" aria-label={label}>
    {values.map((item, index) => <button key={item} type="button" role="tab"
      id={`${panel}-tab-${index}`} aria-selected={item === value} tabIndex={item === value ? 0 : -1}
      aria-controls={panel} aria-label={item} title={panel==='example'?item:undefined} onClick={() => choose(item)} onKeyDown={(event) => {
        const offsets = { ArrowLeft: index-1, ArrowRight: index+1, Home: 0, End: values.length-1 };
        if (!Object.hasOwn(offsets, event.key)) return;
        event.preventDefault();
        const to = offsets[event.key as keyof typeof offsets];
        event.currentTarget.parentElement?.querySelectorAll('button')[(to+values.length)%values.length]?.focus();
      }}>{panel==='example'&&(item==='PowerShell'||item==='Python')?<><span className="full-lang">{item}</span>
        <span className="short-lang">{item==='PowerShell'?'PS':'Py'}</span></>:item}</button>)}
  </div>;
}

export const DialogCommands=createContext<HTMLSpanElement|null>(null);
const ParentDialog=createContext<RefObject<HTMLDialogElement|null>|null>(null);

export function Dialog({ title, close, children, locked = false }: { title: string; close(): void; locked?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [commands,attach]=useState<HTMLSpanElement|null>(null);
  const parent=useContext(ParentDialog);
  const host=parent&&document.getElementById('top');
  useLayoutEffect(() => {
    const dialog=ref.current;
    if(!dialog)return;
    // A shadow host (notably the enhanced editor) is not necessarily
    // focusable. Remember the control that was actually active.
    const release=trackDialogOrigin(dialog,document.activeElement);
    let origin=document.activeElement;
    while(origin?.shadowRoot?.activeElement)origin=origin.shadowRoot.activeElement;
    // Unpinning can remove a shortcut while its dialog is still open.
    // Keep the adjacent reading control as a return point in the same row.
    const adjacent=origin?.closest('.crumbs')?.querySelector<HTMLElement>('.read-topic');
    // Park the previous screen with its state intact. Only one native
    // modal can own focus, including when the new screen uses a portal.
    const prior=document.querySelector<HTMLDialogElement>('#top dialog[open]');
    const top=prior?.scrollTop??0;
    prior?.close();
    dialog.showModal();
    return () => {
      release();
      dialog.close();
      if(prior?.isConnected&&(!parent||parent.current===prior)){
        prior.showModal();
        prior.scrollTop=top;
      }
      if(!(origin instanceof HTMLElement))return;
      if(!origin.isConnected){
        if(adjacent?.isConnected&&!document.querySelector('#top dialog[open]')){
          adjacent.focus({preventScroll:true});
          adjacent.scrollIntoView({block:'nearest'});
        }
        return;
      }
      if(origin.getClientRects().length){
        origin.focus({preventScroll:true});
      }else if(!document.querySelector('#top dialog[open]')){
        // A resize may hide the opening control, e.g. when a desktop
        // pane gives way to a single active pane on a phone.
        const fallback=document.querySelector<HTMLElement>('.pane-switcher button[aria-pressed=true]');
        const destination=fallback?.getClientRects().length?fallback:document.getElementById('workbench-content');
        destination?.focus({preventScroll:true});
        destination?.scrollIntoView({block:'nearest'});
      }
    };
  }, [parent]);
  const body=<dialog ref={ref} aria-labelledby={id} aria-busy={locked} onCancel={(event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!locked) close();
  }}>
    <div className="bar"><h2 id={id}>{title}</h2><span ref={attach} className="dialog-commands"/><button type="button" aria-label="Close" disabled={locked} onClick={close}><Icon name="close" /></button></div>
    <ParentDialog.Provider value={ref}>
      <DialogCommands.Provider value={commands}>{children}</DialogCommands.Provider>
    </ParentDialog.Provider>
  </dialog>;
  return host?createPortal(body,host):body;
}

export function Confirm({ title, message, cancel, accept }: {
  title: string; message: string; cancel(): void; accept(): void;
}) {
  return <Dialog title={title} close={cancel}>
    <p>{message}</p>
    <div className="actions"><button type="button" onClick={cancel}>Cancel</button>
      <button type="button" className="danger" onClick={accept}>{title}</button></div>
  </Dialog>;
}

export function EvidenceButton({ id, label = 'Sources' }: { id: string; label?: string }) {
  const { dispatch } = useBench();
  return <button type="button" className="text-link" onClick={() => dispatch({ type: 'select', id, sources: true })}>
    <Icon name="book" size={15} />{label}
  </button>;
}

export class Enhancement extends Component<{ children: ReactNode; fallback: ReactNode; loading: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    return this.state.failed ? this.props.fallback : <Suspense fallback={this.props.loading}>{this.props.children}</Suspense>;
  }
}
