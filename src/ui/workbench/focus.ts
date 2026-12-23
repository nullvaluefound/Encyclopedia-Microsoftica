// WebKit leaves pointer-activated buttons unfocused. Give the dialog a
// stable return target before it captures the previously active element.
export function dialogOpener(open:()=>void){
  return (event:{currentTarget:HTMLElement})=>{
    event.currentTarget.focus({preventScroll:true});
    open();
  };
}

// Enhanced editors live in a shadow root. A pending enhancement can still
// present the plain-text control, so resolve the active editor on demand.
export function editorTarget() {
  return document.querySelector<HTMLElement>('#workpad .editor')?.shadowRoot?.querySelector<HTMLElement>('.cm-content')
    ?? document.querySelector<HTMLElement>('#workpad .plain-editor');
}

// Moving between panes can require one paint for lazy content or dialog
// cleanup. A newer key, pointer or edit must always win the focus race.
export function focusNextFrame(focus:()=>void) {
  const origin=document.activeElement;
  const modal=document.querySelector<HTMLDialogElement>('#top dialog[open]');
  const returning=modal&&returnTargets.get(modal);
  const pending=new AbortController();
  const frame=requestAnimationFrame(()=>{
    pending.abort();
    // Selecting a field by voice, a focus command or assistive technology
    // can precede beforeinput by a frame. Never steal that new selection.
    // Native dialog restoration to the opener still belongs to this action.
    const now=document.activeElement;
    if(now!==origin&&now!==returning&&now?.matches('input,textarea,select,[contenteditable=true],.editor'))return;
    focus();
  });
  function cancel(){
    pending.abort();
    cancelAnimationFrame(frame);
  }
  for(const event of ['keydown','pointerdown','beforeinput','input']){
    document.addEventListener(event,cancel,{capture:true,signal:pending.signal});
  }
  return cancel;
}

// A lazy dialog can finish loading between a focus event from assistive
// technology and the key that activates its target. Only replace the
// initial focus on the dialog or its default close control.
export function initialDialogFocus(scope:HTMLElement|null,move:()=>void){
  return focusNextFrame(()=>{
    const dialog=scope?.closest('dialog');
    if(!dialog?.open)return;
    const active=document.activeElement;
    if(active!==dialog&&active!==document.body&&active!==dialog.querySelector(':scope > .bar > button'))return;
    move();
  });
}

// Closing a native dialog can refocus a search field before the next
// paint. That implicit restoration is part of the outgoing action.
const returnTargets=new WeakMap<HTMLDialogElement,Element>();
export function trackDialogOrigin(dialog:HTMLDialogElement,origin:Element|null){
  if(origin)returnTargets.set(dialog,origin);
  return ()=>returnTargets.delete(dialog);
}

export type WorkbenchTarget='article'|'api'|'editor'|'map'|'lesson'|'context'|'component'|'trace';
export function focusDestination(target:WorkbenchTarget) {
  const element=target==='editor'?editorTarget():document.getElementById({
    article:'article',api:'api-reference',map:'architecture-workspace',lesson:'learning-preview',context:'dossier-title',component:'component-entry',trace:'workbench-content',
  }[target]);
  (element?.getClientRects().length?element:document.getElementById('workbench-content'))?.focus({preventScroll:true});
}

export function focusAfterOpen(target:WorkbenchTarget) {
  const dialog=document.querySelector<HTMLDialogElement>('#top dialog[open]');
  if(!dialog){
    focusNextFrame(()=>focusDestination(target));
    return;
  }
  // A modal action has already scheduled its state change. Complete the
  // jump immediately after the native close restores its opener. A frame
  // later the same button may already have been chosen again.
  queueMicrotask(()=>{
    if(!dialog.open){
      if(!document.querySelector('#top dialog[open]'))focusDestination(target);
      return;
    }
    // An asynchronous close still needs the next paint. Preserve the
    // cancellation rules for input while waiting.
    focusNextFrame(()=>{
      if(!document.querySelector('#top dialog[open]'))focusDestination(target);
    });
  });
}
