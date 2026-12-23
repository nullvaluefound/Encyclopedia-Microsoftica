// Companion vignettes for the illustrated Windows stories. The text and
// branch diagrams in StoryArt carry the meaning at every size.
import type {Glyph} from './Icon';

export type Context={step:number;branch:number;offset:number};
export const range=(n:number)=>Array.from({length:n},(_,i)=>i);

export function Screen({children}:{children:React.ReactNode}){
  return <>
    <rect x="10" y="9" width="140" height="84" rx="7" fill="var(--bench)"/>
    <path d="M11 24h138M20 16h2m4 0h2m4 0h2M128 16h12M71 93l-3 10h24l-3-10m-30 10h42" strokeOpacity=".65"/>
    {children}
  </>;
}

function Launch({step,branch,offset}:Context){
  const end=branch===1&&offset>0;
  return <>
    <rect x="8" y="18" width="70" height="76" fill="var(--bench)" rx="7"/>
    <path d="M9 33h68m-61-8h2m4 0h2m4 0h2"/>
    {[0,1].map(i=><g key={i} transform={'translate(23 '+(51+24*i)+')'}>
      <circle r="6" fill="currentColor" fillOpacity={branch===0&&(offset===i||offset===2)?1:.2}/>
      <path d="M8 0H43" strokeDasharray="5 4" strokeWidth="3"/>
    </g>)}
    <path className="st-trail" pathLength="1" d={end?'M108 69H78l6-6m-6 6 6 6':'M78 45h30l-6-6m6 6-6 6'}/>
    <g className="st-page" opacity={step?1:.6}>
      <rect x="108" y="25" width="43" height="63" rx="6" fill="var(--bench)"/>
      <path d="M109 38h41M116 32h6"/>
      {end?<><circle cx="129" cy="62" r="13"/><path d="M129 53v11m0 6v.2" strokeWidth="3"/></>:
        <><circle cx="129" cy="54" r="7" fill="currentColor" fillOpacity=".4"/><path d="M117 70h23m-23 6h16"/></>}
    </g>
  </>;
}

function Service({step,branch,offset}:Context){
  const lost=branch===1;
  return <>
    <g transform={'translate(53 54) rotate('+step*15+')'}>
      <circle r="33" fill="var(--bench)"/>
      {range(8).map(i=><path key={i} transform={'rotate('+i*45+')'} d="M-5-33v-9H5v9" strokeWidth="2.5"/>)}
      <circle r="22" strokeDasharray="16 5"/>
      <circle r="9" fill="currentColor" fillOpacity=".3"/>
    </g>
    <path d="M99 15v82" opacity=".4"/>
    {range(3).map(i=><g key={i} transform={'translate(111 '+(29+i*26)+')'} opacity={i<=Math.max(step-1,0)?1:.4}>
      <rect width="38" height="16" y="-8" rx="4" fill="currentColor" fillOpacity={i===Math.max(0,Math.min(2,offset))? .24:0}/>
      {lost&&offset===3&&i===2?<path d="M16-4l7 8m-7 0 7-8"/>:
        <path className="st-trail" pathLength="1" d={lost?'M12-4a5 5 0 1 0 2 6M12-4v6H7M22 0h10':'M6 0l3 3 5-6m6 3h12'}/>}
    </g>)}
  </>;
}

function Terminal({branch,step,offset}:Context){
  const count=branch===0?(offset<2?4:offset===2?2:0):branch===1?(offset<2?2:0):step+1;
  return <Screen>
    <path d="M21 35l8 7-8 7m15-1h13M58 42h53" strokeWidth="2.5"/>
    {range(4).map(i=><rect key={i} x={21+25*i} y="59" width="20" height="21" rx="3"
      strokeOpacity={i<count?1:.45} fill="currentColor" fillOpacity={i<count? .24:0}/>)}
    {range(count).map(i=><path key={i} className="st-trail" pathLength="1"
      transform={'translate('+(26+25*i)+' 65)'} d={branch===1?'M5 0l5 5-5 5-5-5z':'M0 1h10M0 5h7M0 9h9'}/>)}
    <path d="M124 69h16m-7-7 7 7-7 7"/>
    {offset>=2&&<circle cx="130" cy="42" r="9" fill="currentColor" fillOpacity=".5" className="st-page"/>}
  </Screen>;
}

function Message({branch,step,offset}:Context){
  const letter=branch===1;
  const preview=branch<0;
  const amount=letter?(offset===1||offset===3?0:3):preview?(step===0?0:step===1?1:3):[0,1,3][offset]??0;
  return <>
    <rect x="8" y="12" width="84" height="34" rx="6" fill="var(--bench)"/>
    {range(3).map(i=><rect key={i} x={15+i*25} y="19" width="19" height="20" rx="3" fill="currentColor"
      fillOpacity={preview||letter||i>=amount? .42:0}/>)}
    <path d="M12 55h33v40h16" strokeDasharray="4 4" opacity=".6"/>
    <path className="st-trail" pathLength="1" d="M92 29h26v35m-6-7 6 7 6-7" strokeWidth="2.5"/>
    {letter?<g className="st-page"><rect x="67" y="68" width="83" height="34" rx="6" fill="currentColor" fillOpacity={amount? .23:0}/>
      {amount?<path d="M68 70l40 20 41-20"/>:<path d="M99 77l18 16m-18 0 18-16"/>}</g>:
      <g>{range(3).map(i=><rect key={i} x={67+29*i} y="72" width="23" height="26" rx="4"
        fill="currentColor" fillOpacity={i<amount? .5:0}/>)}</g>}
  </>;
}

function Render({step,branch,offset}:Context){
  const grid=branch===1&&offset>1,scaled=branch===1&&offset===1;
  return <Screen>
    {grid?<g transform="translate(36 30)">
      {range(48).map(i=>{
        const inside=offset===2&&i>=8&&i<40&&i%8>=2&&i%8<6;
        return <rect key={i} x={(i%8)*11} y={Math.floor(i/8)*9} width="9" height="7"
          strokeWidth="1" strokeOpacity={inside?1:.48} fill="currentColor" fillOpacity={inside? .45:0}/>;
      })}
    </g>:branch===0?<g>
      {range(4).map(i=><g key={i} transform={'translate('+(20+([0,63,96,114][i]??0))+' 42) scale('+1/2**i+')'}>
        <rect width="56" height="32" fill="currentColor" fillOpacity=".18"/>
        <path d="M0 24h56M0 16h56M0 8h56M14 0v32M28 0v32M42 0v32"/>
      </g>)}
      {offset>1&&range(offset===2?4:8).map(i=><circle className="st-type" key={i} cx={26+i*13} cy="34" r="2" fill="currentColor"/>)}
    </g>:<g transform={scaled?'translate(14 0) scale(.5 1)':''}>
      <path d="M27 81l32-46 39 46z" fill="currentColor" fillOpacity=".15"/>
      <path d="M58 74l38-38 39 38z" fill="currentColor" fillOpacity={step>1? .36:.15}/>
      <path className="st-trail" pathLength="1" d="M27 81l69-45 2 45-39-46 76 39"/>
      {[[27,81],[59,35],[98,81],[58,74],[96,36],[135,74]].map(([x,y])=>
        <circle key={x} cx={x} cy={y} r="3.5" fill="var(--bench)"/>)}
    </g>}
  </Screen>;
}

function Socket({step,branch,offset}:Context){
  const received=branch===1&&offset===1;
  return <>
    <path d="M12 26H47v30H12zM18 63h23M29 56v7M17 31h25v19H17z"/>
    {range(2).map(i=><g key={i} transform={'translate(110 '+(18+i*28)+')'} opacity={step===1||i===0?1:.54}>
      <rect width="40" height="20" rx="4" fill="currentColor" fillOpacity=".14"/>
      <path d="M6 10h16m8 0h3" strokeWidth="3"/>
    </g>)}
    <path className="st-trail" pathLength="1" d={step===1?'M47 41H75V28H110M75 41V56H110':
      'M110 28H85Q77 28 77 37V68Q77 80 65 80H21'}/>
    <circle cx={step===1?75:77} cy={step===1?41:58} r="5" fill="currentColor"/>
    <path d="M72 95H9M83 74h66v28H83z" opacity=".7"/>
    {range(4).map(i=><rect key={i} x={89+i*14} y="81" width="11" height="14" rx="2"
      fill="currentColor" fillOpacity={(branch<0?i<=step:branch===0?offset<2||i<2:received&&i<2)? .5:0}/>)}
  </>;
}

function Permissions({step,branch,offset}:Context){
  const rows=branch===1;
  return <>
    <rect x="11" y="18" width="87" height="76" rx="6" fill="var(--bench)"/>
    <path d="M12 31h85m-76-6h18"/>
    {rows?range(3).map(i=><g key={i} transform={'translate(23 '+(44+i*18)+')'}
      opacity={offset===1? .3:offset<2||offset-2===i?1:.55}>
      <circle cx="5" r="6" fill="currentColor" fillOpacity=".2"/>
      <path d={'M20-3h'+(i===2?27:48)+'M20 3h16'}/>
    </g>):<>
      <circle cx="36" cy="52" r="9" fill="currentColor" fillOpacity=".18"/>
      <path d="M20 79q1-15 16-15t16 15zM57 47h30M57 55h20M57 63h26M57 71h13"/>
    </>}
    <path d="M120 24q11 10 32 13v24q-4 18-32 29-26-10-31-29V37q19-3 31-13z" fill="var(--bench)"/>
    {branch===0&&offset>0?<rect x="107" y="46" width="26" height="24" rx="3" strokeDasharray={offset===2?'4 4':''}/>:
      <path className="st-trail" pathLength="1" strokeWidth="3" d={rows&&offset===2?'M110 47l19 19m0-19-19 19':step?'M105 56l10 10 20-23':'M108 54h24M120 42v24'}/>}
  </>;
}

function Managed({branch,step,offset}:Context){
  const heap=branch===1;
  return <>
    <path d="M65 11h30l12 13-12 14H65L53 24z" fill="currentColor" fillOpacity=".18"/>
    <path d="M68 19l-6 5 6 5m23-10 6 5-6 5M82 17l-5 14"/>
    <path className="st-trail" pathLength="1" d="M80 38v11H41v12m39-12h39v12"/>
    {[0,1].map(i=><g key={i} transform={'translate('+(10+78*i)+' 61)'} opacity={step===0&&i? .4:1}>
      <rect width="62" height="39" rx="6" fill="var(--bench)"/>
      {heap?range(8).map(j=><rect key={j} x={6+j%4*13} y={6+15*Math.floor(j/4)} width="11" height="12"
        fill="currentColor" fillOpacity={i===0||j<3||offset===0? .5:0}/>):
        <>
          <path d="M6 9h19M6 16h12M6 23h19M6 30h13"/>
          <g transform="translate(45 19)" fill="currentColor" fillOpacity={offset===i? .5:.1}>
            {i?<path d="M0-10l10 10-10 10-10-10z"/>:<rect x="-9" y="-9" width="18" height="18"/>}
          </g>
        </>}
    </g>)}
  </>;
}

function Interface({branch,step,offset}:Context){
  return <>
    <g transform="translate(38 50)">
      <circle r="26" fill="currentColor" fillOpacity=".12"/>
      <path d="M-12-8l12-7 12 7V7L0 15-12 7zM0 0l-12-8M0 0l12-8M0 0v15"/>
    </g>
    <path d="M79 11v70" strokeDasharray="4 5" opacity=".45"/>
    <path className="st-trail" pathLength="1" d="M64 50h30q0-15 15-15t15 15-15 15h-9"/>
    <path d="M110 24h26v53h-26M139 31h10m-10 12h10m-10 12h10m-10 12h10"/>
    <circle cx="109" cy="50" r="9" fill="currentColor" fillOpacity={step>=2? .55:0}/>
    {branch>=0&&<g transform="translate(15 85)">
      {range(branch===0?8:4).map(i=><rect key={i} x={17*i} width="13" height="13" rx="2"
        strokeOpacity={offset===3? .48:1} fill="currentColor"
        fillOpacity={branch===0?(i<(offset===0?3:5)? .45:0):(i===0||i===2)? .5:0}/>)}
      {branch===1&&<path d="M19 6h9m48 0h36l-6-5m6 5-6 5"/>}
    </g>}
  </>;
}

function Calendar({step,branch,offset}:Context){
  const now=branch===0?1:branch===1?offset:step;
  return <>
    <rect x="10" y="18" width="106" height="77" rx="7" fill="var(--bench)"/>
    <path d="M10 35h106M29 11v14m66-14v14" strokeWidth="3"/>
    {range(12).map(i=><rect key={i} x={21+22*(i%4)} y={44+15*Math.floor(i/4)} width="16" height="11" rx="2"
      opacity={i<=now?1:.45} fill="currentColor" fillOpacity={i===now? .62:0}/>)}
    <g transform="translate(119 68)">
      <circle r="32" fill="var(--bench)"/>
      {range(12).map(i=><path key={i} transform={'rotate('+i*30+')'} d="M0-24v3"/>)}
      {branch===1&&offset===2?<path d="M-9-9 9 9m0-18-18 18" strokeWidth="3"/>:<>
        <path d="M0 0v-17" strokeWidth="3"/>
        <path d="M0 0v-12" strokeWidth="3.5" transform={'rotate('+(270+now*30)+')'}/>
        {branch===0&&offset===2&&<path d="M-13 0h13" strokeDasharray="2 3"/>}
        <circle r="2.5" fill="currentColor"/>
      </>}
    </g>
  </>;
}

function Battery({branch,step,offset}:Context){
  const dim=branch===1&&offset===1;
  return <>
    <rect x="22" y="12" width="116" height="71" rx="6" fill="var(--bench)"/>
    <rect x="30" y="20" width="100" height="55" rx="3" fill="currentColor" fillOpacity={dim? .04:.15}/>
    <path d="M22 83 9 96q-2 4 6 4h130q8 0 6-4l-13-13M66 84l-3 6h34l-3-6"/>
    <rect x="50" y="33" width="54" height="28" rx="5"/>
    <path d="M105 41h5v12h-5"/>
    {range(5).map(i=><rect key={i} x={56+9*i} y="38" width="6" height="18" rx="1" stroke="none" fill="currentColor" opacity={i<2&&!dim? .78:.2}/>)}
    {branch===0?<g>{range(3).map(i=><circle key={i} r="4" cx={66+i*14} cy="69" fill="currentColor"
      fillOpacity={i<(offset===0?3:offset===3?0:2)? .6:0}/>)}</g>:<g className="st-page" transform={'translate(123 '+(step>1?34:48)+')'}>
       <circle r="20" fill="var(--bench)"/>
       {dim?<path d="M3-12a12 12 0 1 0 9 16A12 12 0 0 1 3-12z"/>:<path d="M3-13-9 2h8l-2 12L10-2H2z" fill="currentColor" fillOpacity=".35"/>}
    </g>}
  </>;
}

function Mounted({branch,offset,step}:Context){
  const missing=branch===0&&offset===2;
  return <>
    <rect x="8" y="15" width="85" height="62" rx="6" fill="var(--bench)"/>
    <path d="M9 28h83M16 21h2m6 0h2M67 21h17M19 39l8 7-8 7m15 0h13"/>
    <path className="st-trail" pathLength="1" d={branch===1?'M24 65h12m5 0h4m4 0h22':'M21 65h40'}/>
    <g className="st-page" transform={'translate('+(step?71:77)+' 38)'}>
      <path d="M0 0h29l9 9h37v51H0z" fill="var(--bench)"/>
      <path d="M1 19h73"/>
      {missing?<path d="M28 29l20 20m-20 0 20-20"/>:<>
        <path d="M11 27v20h9M11 33h9"/>
        <path d="M26 33h36M26 47h25" strokeWidth={offset>0?3:2}/>
        <circle r="3" fill="currentColor" cx="11" cy={offset===1?47:33}/>
      </>}
    </g>
  </>;
}

function Package({branch,offset,step}:Context){
  return <>
    <path d="M10 32 58 9l48 23v47L58 103 10 79z" fill="var(--bench)"/>
    <path d="M10 32l48 24 48-24M58 56v47M32 21l49 24v22l13-6V38L45 15z" fill="currentColor" fillOpacity=".24"/>
    <path d="M21 51l26 13m-26-4 17 9" strokeWidth="3"/>
    <g className="st-type" transform={'translate(81 '+(step<2?27:34)+')'}>
      <rect width="70" height="53" rx="5" fill="var(--bench)"/>
      {branch===0?<g>
        {range(4).map(i=><rect key={i} x={7+15*i} y="11" width="10" height="18" fill="currentColor" fillOpacity={i===2? .68:.14}/>)}
        <path d="M8 39h22m6 0h15"/>
      </g>:<>
        <path d="M9 13h37m-37 9h21"/>
        {range(3).map(i=><rect key={i} x={9+19*i} y="30" width="14" height="14" rx="3"
          fill="currentColor" fillOpacity={i===Math.max(0,offset-1)? .5:0}/>)}
      </>}
    </g>
  </>;
}

function Signals({step,branch,offset}:Context){
  const closing=branch===1;
  return <>
    {range(3).map(i=>{
      const y=24+i*32;
      const active=closing?i>offset:branch===0?i===(offset===2?0:1):i<=step;
      return <g key={i} opacity={active?1:.45}>
        <rect x="10" y={y-10} width="39" height="20" rx="4" fill="currentColor" fillOpacity={active? .24:0}/>
        <path d={'M18 '+y+'h23'} strokeDasharray="5 4"/>
        <path className="st-trail" pathLength="1" d={'M49 '+y+'H73L105 '+(branch<0&&i<2?24:y)}/>
        <circle cx="119" cy={y} r="13" fill="var(--bench)"/>
        {active?<path d={'M113 '+y+'l4 4 8-9'} strokeWidth="3"/>:<path d={'M113 '+y+'h12'}/>}
      </g>;
    })}
    <path d="M140 11h8v90h-8"/>
  </>;
}

function Remote({branch,step,offset}:Context){
  const fit=branch===1&&offset===2;
  const resized=branch===1&&offset===3;
  return <>
    <rect x="9" y="10" width="97" height="61" rx="5" fill="var(--bench)"/>
    <path d="M9 22h96M18 16h4m5 0h3M53 72v8H32m20 0h12"/>
    {range(4).map(i=><rect key={i} x={17+i%2*26} y={29+Math.floor(i/2)*18} width="21" height="14" rx="2"
      fill="currentColor" fillOpacity={i===step%4? .44:0}/>)}
    <path className="st-trail" pathLength="1" d="M111 19h19v21m-6-7 6 7 6-7M47 87H31l6-6m-6 6 6 6"/>
    <g className="st-page" transform={'translate(64 '+(resized?39:49)+')'}>
      <rect width="87" height={resized?63:53} rx="5" fill="var(--bench)"/>
      <path d="M1 11h85m-79-6h4m5 0h2"/>
      {branch===0?<path d="M20 16v29m0-22h14m-14 16h14M35 18h36v10H35zM35 34h36v10H35z"/>:
        <g transform={fit?'translate(20 16) scale(.64)':'translate(7 15)'}>
          <rect width="73" height={resized?43:33} rx="2" fill="currentColor" fillOpacity=".14"/>
          <path d="M2 31l24-21 17 13 12-7 16 15M34 5h7"/>
        </g>}
    </g>
  </>;
}

function Pointer({step,branch,offset}:Context){
  const x=step===0?42:step===1?57:branch===1?100:80;
  return <Screen>
    {branch===1?<g>
      <rect x="25" y="33" width="106" height="50" rx="3"/>
      <rect x="45" y="44" width="74" height="27" rx="4" fill="currentColor" fillOpacity={offset>0? .14:0}/>
      <path d="M52 58h35m7-8v15m5-7h12"/>
    </g>:<>
      <path d="M22 36h116v24H22zM80 31v34"/>
      <rect x={x<80?22:80} y="36" width="58" height="24" fill="currentColor" fillOpacity=".25"/>
      <path d="M41 48h21m36 0h21M22 75h72"/>
    </>}
    <g transform={'translate('+x+' 49)'}>
      {branch===0&&<circle className="st-trail" pathLength="1" r={9+offset*3} strokeWidth="2"/>}
      <path d="M0 0v30l8-8 6 13 7-3-7-13h11z" fill="var(--bench)" strokeWidth="2.5"/>
    </g>
  </Screen>;
}

function Update({step,branch,offset}:Context){
  const which=step<3?step:(offset+1)%3;
  return <>
    <path d="M12 20h91v76H12zM12 35h91M20 27h2m7 0h2M57 27h36" fill="var(--bench)"/>
    {range(3).map(i=><g key={i} transform={'translate(23 '+(48+i*17)+')'} opacity={i===which?1:.55}>
      <rect x="-3" y="-5" width="10" height="10" rx="2" fill="currentColor" fillOpacity={i===which? .7:0}/>
      <path d={'M16 0h'+(i===1?33:48)} strokeWidth="3"/>
    </g>)}
    <g className="st-page" transform="translate(120 63)">
      <circle r="32" fill="var(--bench)"/>
      {branch===1?<><path className="st-trail" pathLength="1" d="M0-22A22 22 0 1 0 22 0M0-22l-6-5m6 5-5 6"/>
        <path d={offset<2?'M0-11v22m-6-6 6 6 6-6':offset===2?'M-6-6 6 6M-6 6 6-6':'M-8 0l6 6 11-13'}/></>:
        <path d="M0-18l18 9v18L0 18l-18-9V-9zM-18-9l18 9 18-9M0 0v18" fill="currentColor" fillOpacity=".14"/>}
    </g>
  </>;
}

export const taskPictures:Record<string,{art:(p:Context)=>React.ReactNode;ink:string;glyph:Glyph}>={
  launch:{art:Launch,ink:'native',glyph:'graph'},
  delivery:{art:Service,ink:'driver',glyph:'settings'},
  console:{art:Terminal,ink:'user',glyph:'terminal'},
  message:{art:Message,ink:'boundary',glyph:'copy'},
  frames:{art:Render,ink:'hardware',glyph:'gpu'},
  net:{art:Socket,ink:'native',glyph:'network'},
  identity:{art:Permissions,ink:'kernel',glyph:'shield'},
  platform:{art:Managed,ink:'user',glyph:'blocks'},
  objects:{art:Interface,ink:'boundary',glyph:'cube'},
  clock:{art:Calendar,ink:'driver',glyph:'clock'},
  sleep:{art:Battery,ink:'hardware',glyph:'moon'},
  wsl:{art:Mounted,ink:'user',glyph:'terminal'},
  installer:{art:Package,ink:'native',glyph:'layers'},
  events:{art:Signals,ink:'kernel',glyph:'bell'},
  desktop:{art:Remote,ink:'hardware',glyph:'pc'},
  input:{art:Pointer,ink:'user',glyph:'dialog'},
  repair:{art:Update,ink:'driver',glyph:'chart'},
};
