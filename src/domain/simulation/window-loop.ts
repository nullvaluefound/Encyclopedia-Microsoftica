import type { Operation } from '../content/catalog-schema.ts';
import { viewTitles } from './flows.ts';
import type { ProgramFrame } from './program.ts';

export type WindowSnapshot={line:number;title:string;width:number;height:number;which:'Current step'|'Earlier step'|'Draft preview'|'Starter'};

export function visibleSnapshot(programSteps:readonly ProgramFrame[],at:number):WindowSnapshot|undefined{
  // A preview may run ahead of an unstepped program. Once the learner has
  // stepped, do not silently skip forward over a hidden or missing window.
  for(let i=at<0?programSteps.length-1:Math.min(at,programSteps.length-1);i>=0;i--){
    const frame=programSteps[i];
    const state=frame?.after.flow;
    if(!frame||frame.kind==='stopped'||state?.id!=='viewLife'||state.phase!=='Live'||!state.visible)continue;
    const title=viewTitles[state.title];
    if(title)return {line:frame.range.line,title,width:state.width,height:state.height,
      which:at<0?'Draft preview':i===at?'Current step':'Earlier step'};
  }
  return undefined;
}

export type Spot={x:number;y:number};
export function clientPoint(view:WindowSnapshot,horizontal:number,vertical:number):Spot{
  const scalePixel=(n:number,max:number)=>Math.max(0,Math.min(max-1,Math.floor((Number.isFinite(n)?n:0.5)*max)));
  return {x:scalePixel(horizontal,view.width),y:scalePixel(vertical,view.height)};
}

type Message='WM_LBUTTONDOWN'|'WM_LBUTTONUP'|'WM_KEYDOWN'|'WM_CHAR'|'WM_KEYUP'|'WM_CLOSE'|
  'WM_DESTROY'|'WM_NCDESTROY'|'WM_QUIT'|'WM_PAINT';
export type Letter='a'|'b';
export type Surface={point:Spot|null;letter:Letter|null};
export type Gesture={kind:'click';point:Spot}|{kind:'key';letter:Letter}|{kind:'redraw'}|{kind:'close';confirm:boolean};
export type Policy={translate:boolean;invalidate:boolean};
export type Area='Input'|'Queue'|'Loop'|'Procedure'|'Paint';
type Topic='windows-ui'|'keyboard'|'message-result'|'message-dispatch'|'painting'|'window-shutdown';
type Model={
  status:'Live'|'Destroying'|'Destroyed'|'Exited';
  queue:readonly Message[];
  record:Message|null;
  handling:Message|null;
  region:'Clean'|'Invalid'|'Drawing';
  data:Surface;
  drawn:Surface;
};
export type WindowStep=Model&{
  area:Area;heading:string;detail:string;
  topic:Topic;component:string;source:string;op?:Operation;
};
export const startSurface:Surface={point:null,letter:null};
export const ready:WindowStep={
  area:'Input',heading:'Your window has focus',
  detail:'Click the grid to place a marker or send a sample key. Step through the messages to see when the display changes.',
  topic:'windows-ui',component:'client-area',source:'wmloop',
  status:'Live',queue:[],record:null,handling:null,region:'Clean',data:startSurface,drawn:startSurface,
};
export function surfaceText(surface:Surface){
  const {letter,point}=surface;
  return [letter&&'“'+letter+'”',point&&'('+point.x+', '+point.y+')'].filter(Boolean).join(' · ')||'Blank';
}
export function actionName(input:Gesture){
  switch(input.kind){
    case 'click':return 'Click ('+input.point.x+', '+input.point.y+')';
    case 'key':return 'Key '+input.letter.toUpperCase();
    case 'redraw':return 'Repaint';
    case 'close':return input.confirm?'Accept close':'Decline close';
  }
}

// One complete interaction per trace. The next one takes only the prior
// application data and the pixels that were actually redrawn, never its queue.
export function windowSteps(previous:WindowStep,action:Gesture,policy:Policy):WindowStep[]{
  if(previous.status!=='Live'||previous.handling||previous.record||previous.queue.length||previous.region!=='Clean')return [];
  const steps:WindowStep[]=[];
  let state:Model={status:'Live',queue:[],handling:null,record:null,region:'Clean',data:previous.data,drawn:previous.drawn};
  function step(area:Area,heading:string,detail:string,topic:Topic,component:string,source:string,change:Partial<Model>,op?:Operation){
    state={...state,...change};
    steps.push({...state,area,heading,detail,topic,component,source,...(op?{op}:{})});
  }
  function take(message:Message){
    step('Loop','Retrieve '+message,'GetMessageW fills the MSG record and returns a positive value. This loop can continue. A result of −1 would need error handling.',
      'message-result','wm-get','getmessage',{record:message,queue:state.queue.slice(1)},'readLoop');
  }
  function send(message:Message){
    step('Procedure','Dispatch '+message,'DispatchMessageW uses the window handle in MSG to call the procedure registered for this window. The loop waits for it to return.',
      'message-dispatch','wm-dispatch','disptch',{handling:message},'sendPosted');
  }
  function redraw(){
    step('Paint','Request a repaint','InvalidateRect adds the whole client to the update region. No pixels change yet. Further invalidations could share this paint.',
      'painting','dirty','invalidate',{region:'Invalid'},'markRect');
  }
  function finish(){
    const changed=surfaceText(state.drawn)!==surfaceText(state.data);
    step('Input',changed?'The display is behind':'Ready for another event',changed?
      'The procedure has newer data. With no invalid region, this example can wait without painting. Choose Repaint to make the data visible.':
      'The procedure has returned. This model is idle. The next GetMessageW can wait for more work.',
      changed?'painting':'message-result',changed?'dirty-region':'wm-pump',changed?'updatearea':'wmloop',{handling:null,record:null});
  }
  const idle={record:null,handling:null};
  switch(action.kind){
    case 'click':{
      const {x,y}=action.point;
      step('Queue','A click arrives','The button goes down and up at ('+x+', '+y+'). This model has no mouse capture. Both messages have arrived before the loop reads them.',
        'windows-ui','client-area','wmlbutton',{queue:['WM_LBUTTONDOWN','WM_LBUTTONUP']});
      take('WM_LBUTTONDOWN');
      send('WM_LBUTTONDOWN');
      step('Procedure','Wait for release','The sample handles the press without changing the marker. Its WM_LBUTTONDOWN branch returns zero.',
        'windows-ui','wndproc','wmlbutton',idle);
      take('WM_LBUTTONUP');
      send('WM_LBUTTONUP');
      step('Procedure','Move the marker','The WM_LBUTTONUP handler reads client coordinates ('+x+', '+y+') from lParam. It stores them for the next paint.',
        'windows-ui','client-area','wmlift',{data:{...state.data,point:{...action.point}}});
      break;
    }
    case 'key':{
      const key=action.letter.toUpperCase();
      step('Queue','A key goes down','The focused window gets WM_KEYDOWN for the '+key+' key. Its virtual-key code identifies the key. It does not tell us which text to draw.',
        'keyboard','key-msg','keydown',{queue:['WM_KEYDOWN']});
      take('WM_KEYDOWN');
      if(policy.translate)step('Loop','Queue “'+action.letter+'”','TranslateMessage posts WM_CHAR for this unmodified key on the sample US layout. MSG still holds WM_KEYDOWN. Both messages have work to do.',
        'keyboard','key-translate','translate',{queue:['WM_CHAR']},'translateKey');
      else step('Loop','Skip translation','The loop deliberately omits TranslateMessage. This sample receives no WM_CHAR for the key, so its text handler will have nothing to draw.',
        'keyboard','key-translate','translate',{});
      send('WM_KEYDOWN');
      step('Procedure','Keep the previous text','The procedure handles the key press and returns zero. Only WM_CHAR changes the letter in this program.',
        'keyboard','key-msg','keydown',idle);
      if(policy.translate){
        take('WM_CHAR');
        send('WM_CHAR');
        step('Procedure','Store “'+action.letter+'”','The WM_CHAR handler reads the UTF-16 code unit in wParam. One unit is enough for this letter. The display is unchanged.',
          'keyboard','char-msg','character',{data:{...state.data,letter:action.letter}});
        if(policy.invalidate)redraw();
      }
      step('Queue','Release the '+key+' key','In this example the release arrives after the press has been handled and before the loop asks for more work. Input can precede a pending paint.',
        'keyboard','key-msg','wmkeyup',{...idle,queue:['WM_KEYUP']});
      take('WM_KEYUP');
      send('WM_KEYUP');
      step('Procedure','Finish the keystroke','This sample handles WM_KEYUP without changing any text. It returns to the loop.',
        'keyboard','key-msg','wmkeyup',idle);
      break;
    }
    case 'close':{
      step('Procedure','A close request arrives','Start inside the procedure with a sent WM_CLOSE. The sample can decline or explicitly destroy the window. Closing this simulation leaves the program draft intact.',
        'window-shutdown','wm-close','wmclose',{handling:'WM_CLOSE'});
      if(!action.confirm){
        step('Procedure','Keep the window','The WM_CLOSE handler returns zero without calling DestroyWindow or passing the request to the default procedure. The HWND is still live.',
          'window-shutdown','wndproc','winclose',idle);
        finish();
        return steps;
      }
      step('Procedure','Accept the request','The owner calls DestroyWindow. Destruction sends messages to the procedure before this call returns.',
        'window-shutdown','wm-destroy','wmwindow',{status:'Destroying'},'destroyView');
      step('Procedure','Receive WM_DESTROY','Windows has removed the window from the screen. The sample uses the destruction of this one main window to signal the end of the thread’s loop.',
        'window-shutdown','wm-dying','wmdestroy',{handling:'WM_DESTROY'});
      step('Queue','Request thread exit','PostQuitMessage records exit code 0 for this thread. WM_QUIT has no destination window. The nested destruction calls still have to return.',
        'window-shutdown','wm-post-quit','wmquit',{queue:['WM_QUIT']},'askExit');
      step('Procedure','Final window cleanup','WM_NCDESTROY follows WM_DESTROY. The sample finishes its per-window cleanup and lets the default procedure handle this message.',
        'window-shutdown','wm-nc','wmnc',{handling:'WM_NCDESTROY'});
      step('Procedure','Retire the handle','DestroyWindow has returned and the sample finishes WM_CLOSE. The class can remain registered after its HWND is gone.',
        'window-shutdown','wm-destroy','wmwindow',{...idle,status:'Destroyed'});
      step('Loop','GetMessageW returns zero','The loop retrieves WM_QUIT with wParam set to 0. It exits without dispatching the message. Reset the sample to try another sequence.',
        'window-shutdown','wm-quit','wmexit',{status:'Exited',record:'WM_QUIT',queue:[]},'readLoop');
      return steps;
    }
    case 'redraw':break;
  }
  if(action.kind==='redraw'||(action.kind==='click'&&policy.invalidate))redraw();
  if(state.region==='Invalid'){
    step('Loop','Retrieve WM_PAINT','With no other work waiting here, GetMessageW returns a paint message. The update region is still invalid. Reading the message alone does not clear it.',
      'painting','paint-msg','paint',{handling:null,record:'WM_PAINT'},'readLoop');
    send('WM_PAINT');
    step('Paint','Validate the update region','BeginPaint prepares a drawing context, clips to the update region and validates it. The application still needs to draw.',
      'painting','begin-paint','beginpaint',{region:'Drawing'},'openPaint');
    step('Paint','Draw the current data','The prepared drawing routine fills the client background and draws the latest marker and letter. This preview shows drawing commands, without modeling screen composition.',
      'painting','context','winredraw',{drawn:state.data});
    step('Paint','Finish painting','EndPaint releases the display context obtained by BeginPaint. The procedure then returns to the loop.',
      'painting','end-paint','endpaint',{region:'Clean'},'closePaint');
  }
  finish();
  return steps;
}
