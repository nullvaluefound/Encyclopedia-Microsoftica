import { useId, type ReactNode } from 'react';
import { parts, type Part } from '../../domain/system-view.ts';

export const points={
  desktop:{x:129,y:45,targetX:164,targetY:100,symbol:'folder'},
  runtimes:{x:77,y:159,targetX:146,targetY:158,symbol:'terminal'},
  operations:{x:86,y:275,targetX:244,targetY:166,symbol:'settings'},
  media:{x:328,y:44,targetX:315,targetY:129,symbol:'gpu'},
  essentials:{x:449,y:162,targetX:429,targetY:215,symbol:'layers'},
  execution:{x:331,y:305,targetX:405,targetY:273,symbol:'chip'},
  files:{x:413,y:451,targetX:464,targetY:383,symbol:'drive'},
  devices:{x:106,y:450,targetX:185,targetY:391,symbol:'usb'},
  infrastructure:{x:619,y:54,targetX:600,targetY:127,symbol:'blocks'},
  connectivity:{x:637,y:441,targetX:602,targetY:367,symbol:'network'},
} as const;

type Zone=Part['area'];
const marks=(count:number)=>Array.from({length:count},(_,i)=>i);
function Surface({area,active,children}:{area:Zone;active:Zone;children:ReactNode}){
  return <g data-hit={area} data-zone={area} data-lit={active===area} className="pc-surface" stroke="currentColor">{children}</g>;
}
function Display({active,glass}:{active:Zone;glass:string}){
  return <>
    <g className="pc-housing" data-hit="desktop">
      <path d="M181 298 258 294 292 311 209 317 181 304Z" fill="var(--pc-side)" />
      <path d="M181 298 254 291 292 305 209 312Z" fill="var(--pc-metal)" />
      <path d="M212 253H246V293L257 299 225 302 209 294Z" fill="var(--pc-metal)" />
      <path d="M212 262V293L226 301 225 262" fill="var(--pc-side)" />
      <path d="M110 88 120 80 350 93 359 99V262L347 274 111 255Z" fill="var(--pc-side)" />
      <g transform="matrix(1 .07 0 1 104 86)">
        <rect width="245" height="172" rx="6" fill="var(--pc-metal)"/>
        <rect x="7" y="8" width="231" height="148" rx="2" fill={glass}/>
        <path d="M111 164H134M121 4h2" strokeWidth="2"/>
        <path d="M219 164h9" stroke="var(--user)" strokeWidth="2"/>
      </g>
    </g>
    <g transform="matrix(1 .07 0 1 104 86)">
      <Surface area="desktop" active={active}>
        <rect x="7" y="8" width="231" height="148" rx="2" fill="none"/>
        <path d="M8 149H238M16 13H24L27 16H37V27H16ZM17 20H36" fill="var(--pc-dark)"/>
        <path d="M16 147v-8H24V147ZM29 143h21m148 0h11m7 0h12" strokeWidth="2"/>
        {marks(5).map(i=><rect key={i} x={60+i*14} y="139" width="8" height="8" rx="1.4" fill="var(--pc-deck)"/>)}
        <rect x="47" y="12" width="114" height="74" rx="2" fill="var(--pc-panel)"/>
        <path d="M48 24H161M73 25V84M54 18h32M53 31h13m-13 6h9m-9 6h13" fill="none"/>
        {marks(3).map(i=><g key={i} transform={'translate('+(81+25*i)+' 31)'}>
          <path d="M0 0H6L9 3H18V14H0Z" fill="var(--pc-deck)"/>
          <path d="M0 6H18M3 18h12"/>
        </g>)}
      </Surface>
      <Surface area="media" active={active}>
        <rect x="155" y="20" width="71" height="84" rx="3" fill="var(--pc-panel)"/>
        <path d="M155 31H226M163 26h14M219 26h2"/>
        <rect x="162" y="37" width="57" height="47" fill="var(--pc-dark)"/>
        <path d="M163 77 179 58 191 68 205 50 219 70V84H163Z" fill="currentColor" fillOpacity=".25"/>
        <circle cx="176" cy="48" r="6" fill="currentColor" stroke="none"/>
        <path d="M166 91 171 94 166 97ZM178 94H215" fill="var(--pc-deck)"/>
        <circle cx="194" cy="94" r="2.7" fill="currentColor"/>
      </Surface>
      <Surface area="runtimes" active={active}>
        <rect x="23" y="51" width="99" height="74" rx="3" fill="var(--pc-dark)"/>
        <path d="M23 63H122M31 57h14M112 57h4M32 72l4 3-4 3M40 78h7" fill="none" strokeWidth="1.6"/>
        <path d="M54 75h31M89 75h16M33 86h16M54 86h27M33 94h8M46 94h18M69 94h11M33 102h48M33 113h24" opacity=".8"/>
        <path d="M63 113h6" strokeWidth="4"/>
      </Surface>
      <Surface area="operations" active={active}>
        <rect x="104" y="59" width="82" height="70" rx="3" fill="var(--pc-panel)"/>
        <path d="M104 70h82M110 64h29M176 64h4"/>
        <path d="M110 106h10l5-12 6 22 7-35 5 24 4-8 7 9h25" fill="none" strokeWidth="2"/>
        <path d="M111 121H178M111 78h17"/>
      </Surface>
    </g>
  </>;
}

function Server({active}:{active:Zone}){
  return <>
    <g className="pc-housing" data-hit="infrastructure">
      <path d="M536 121 569 99H663L630 121Z" fill="var(--pc-metal)"/>
      <path d="M630 121 663 99V269L629 296Z" fill="var(--pc-side)"/>
      <path d="M536 121H630V296H536Z" fill="var(--pc-panel)"/>
      {marks(5).map(i=><path key={i} d={'M640 '+(132+i*6)+'l16 -11'}/>)}
    </g>
    <Surface area="infrastructure" active={active}>
      {marks(6).map(i=><g key={i} transform={'translate(543 '+(129+i*27)+')'}>
        <rect width="80" height="21" rx="2" fill="var(--pc-dark)"/>
        <path d="M1 5H79M6 10h15M57 10h16" strokeOpacity=".48"/>
        {marks(5).map(k=><rect key={k} x={7+9*k} y="9" width="5" height="8" fill="var(--pc-deck)"/>)}
        <circle cx="60" cy="15" r="1.6" fill="currentColor"/>
        <circle cx="69" cy="15" r="1.6" fill={i%3?'var(--user)':'var(--driver)'} stroke="none"/>
      </g>)}
    </Surface>
    <Surface area="connectivity" active={active}>
      <path d="M536 354 579 326H687L643 354ZM643 354 687 326V358L643 388Z" fill="var(--pc-side)"/>
      <path d="M536 354H643V388H536Z" fill="var(--pc-panel)"/>
      <path d="M561 354 604 326M657 354l19-13M657 361l19-13" opacity=".55"/>
      {marks(6).map(i=><g key={i} transform={'translate('+(543+i*16)+' 364)'}>
        <path d="M0 0H12V11H8V14H4V11H0Z" fill="var(--pc-dark)"/>
        <path d="M2 4h8M2 -5h3" strokeWidth="2"/>
      </g>)}
      <path d="M580 375c-1 28-31 23-38 11s11-23 3-37l-22-29c-5-9-1-25 13-33" fill="none" strokeWidth="2.6"/>
      <path d="M630 375c2 21 33 28 55 16" fill="none" strokeDasharray="3 4"/>
    </Surface>
  </>;
}

function Processor({active}:{active:Zone}){
  return <>
    <g className="pc-housing" data-hit="execution">
      <path d="M309 383 410 232H510L526 241V384L486 413H327Z" stroke="none" opacity=".38" fill="var(--pc-dark)"/>
      <path d="M310 384V375L405 197 522 245V379L481 404H346Z" fill="var(--pc-side)"/>
      <path d="M311 375 372 237 453 195 522 237V369L481 397H346Z" fill="var(--pc-panel)"/>
      <path d="M350 388 324 373 377 245 459 205 512 237V359L475 388Z" strokeDasharray="3 4" fill="var(--pc-deck)"/>
      <path d="M380 277 361 286 336 344 362 374H417M385 284 369 292 350 336 375 365H418M413 358H380L360 334 382 292
        M428 303V340H483L510 316M422 304V347H486L510 322M450 294V328H482M450 300H436V335H489L505 319
        M478 256 489 247 508 253M478 246 485 241H502M482 283H498V303M498 283V259M505 259V314" fill="none" opacity=".7"/>
      {[[377,248],[511,239],[479,387],[355,384],[494,363]].map(([x,y])=>
        <circle key={x} cx={x} cy={y} r="3" strokeWidth="1.5" fill="var(--pc-dark)"/>)}
      {marks(5).map(k=><rect key={k} width="7" height="10" x={372+k*10} y="324" rx="1" fill="var(--pc-metal)"/>)}
    </g>
    <Surface area="execution" active={active}>
      <g transform="matrix(1 .06 -.32 .94 384 245)">
        <rect x="-5" y="-5" width="77" height="77" rx="3" fill="var(--pc-dark)"/>
        {marks(10).map(i=><path key={i} strokeWidth="2" d={'M'+(6+6*i)+' -5v8m0 60v8M-4 '+(6+i*6)+'h8m59 0h8'}/>)}
        <rect width="66" height="66" rx="3" fill="var(--pc-metal)" strokeWidth="1.6"/>
        <rect x="7" y="7" width="52" height="52" rx="3" fill="var(--pc-panel)"/>
        {marks(4).map(i=>
          <rect key={i} x={13+(i%2)*21} y={13+Math.floor(i/2)*21} width="18" height="18"
            fill="currentColor" fillOpacity={i===2?'.52':'.22'}/>)}
      </g>
      {marks(2).map(i=><g key={i} transform={'matrix(1 0 -.11 1 '+(461+17*i)+' 238)'}>
        <rect width="13" height="82" rx="1" fill="var(--pc-panel)"/>
        {marks(5).map(k=><rect key={k} width="7" height="11" x="3" y={5+14*k} fill="var(--pc-dark)"/>)}
      </g>)}
    </Surface>
    <Surface area="files" active={active}>
      <rect x="362" y="348" width="121" height="37" rx="3" fill="var(--pc-side)"/>
      <rect x="369" y="354" width="100" height="24" rx="2" fill="var(--pc-panel)"/>
      {marks(4).map(i=><rect key={i} x={374+19*i} y="358" width="15" height="16" rx="1" fill="var(--pc-deck)"/>)}
      <circle cx="461" cy="366" r="4" fill="var(--pc-dark)"/>
      {marks(7).map(i=><path key={i} d={'m472 '+(356+i*3)+'h9'}/>)}
    </Surface>
    <Surface area="essentials" active={active}>
      {marks(3).map(i=><g key={i} transform={'translate(0 '+(i*-12)+')'}>
        <path d="M371 221 430 247 487 220V215L429 191 371 216Z" fill="var(--pc-side)"/>
        <path d="M371 216 429 190 487 215 430 242Z" fill="var(--pc-metal)"/>
        <path d="M371 216 429 190 487 215 430 242Z" fill="currentColor" fillOpacity={i===2?'.18':'.04'}/>
      </g>)}
      <path d="M380 236V250M478 235V248" fill="none" strokeDasharray="2 3"/>
      <path d="M425 180 448 189 431 198 409 190Z" fill="var(--pc-deck)" strokeWidth="2"/>
    </Surface>
  </>;
}

function Accessories({active}:{active:Zone}){
  return <>
    <g className="pc-housing" data-hit="devices">
      <path d="M68 391 117 329H288L253 392 244 399 69 397Z" fill="var(--pc-side)"/>
      <path d="M68 391 117 328H288L244 392Z" fill="var(--pc-metal)"/>
      <g transform="matrix(1 0 -.67 1 121 335)">
        {marks(4).map(i=><g key={i} transform={'translate(0 '+(11*i)+')'}>
          {marks(12).map(k=><rect key={k} x={k*13.5} width="10.5" height="8" rx="1" fill="var(--pc-panel)"/>)}
        </g>)}
        <path d="M0 44H24V51H0ZM29 44H105V51H29ZM110 44H130V51H110ZM137 44H159V51H137Z" fill="var(--pc-panel)"/>
      </g>
    </g>
    <Surface area="devices" active={active}>
      <path d="M285 357C295 324 326 331 334 315S296 297 302 311L340 337" fill="none" strokeWidth="2.6"/>
      <path d="M310 318 296 308 306 301 321 314" fill="var(--pc-panel)"/>
      <g transform="rotate(23 286 386)">
        <rect x="268" y="355" width="36" height="54" rx="16" fill="var(--pc-metal)"/>
        <path d="M286 356V381M269 381H303" strokeWidth="1.4"/>
        <rect x="283" y="362" width="6" height="11" rx="3" fill="var(--pc-dark)"/>
        <path d="M274 399Q286 410 298 399" fill="none"/>
      </g>
      <path d="M80 384 113 341M107 383H183M276 329H245M160 328q10-12 24-4t6-12" fill="none" strokeWidth="1.7"/>
      <path d="M213 311h-23v9h23m0-8h10v7h-10" fill="var(--pc-side)"/>
    </Surface>
  </>;
}

export function Workstation({area,stops,index}:{area:Zone;stops:Zone[]|undefined;index:number}){
  const id=useId();
  const point=points[area];
  const prior=stops?.[index-1];
  const prev=prior&&points[prior];
  const target=(item:typeof point)=>[item.targetX,item.targetY].join(' ');
  const arc=prev&&prev!==point?'M'+target(prev)+' Q'+((prev.targetX+point.targetX)/2)+' '+(Math.min(prev.targetY,point.targetY)-84)+' '+target(point):'';
  return <svg className="pc-scene" aria-hidden="true" viewBox="0 0 720 490" fill="none" strokeWidth="1.2" strokeLinejoin="round">
    <defs>
      <linearGradient id={id} x2="0.8" y2="1">
        <stop stopColor="var(--pc-deck)" />
        <stop offset="1" stopColor="var(--pc-side)" />
      </linearGradient>
    </defs>
    <g className="pc-housing" opacity=".5">
      <path d="M50 422H274L365 462H518L692 361M145 314 89 309 28 380 87 417M250 62 461 76 683 103M500 302 671 314 699 296" strokeDasharray="3 6"/>
      <path d="M514 350C517 402 526 415 548 409Q565 405 548 380M342 268Q361 287 375 279" strokeWidth="2"/>
    </g>
    <Display active={area} glass={'url(#'+id+')'}/>
    <Processor active={area}/>
    <Server active={area}/>
    <Accessories active={area}/>
    {parts.map(part=>{
      const {x,y,targetX,targetY}=points[part.area];
      const selected=part.area===area;
      const cy=targetY<y?y-36:y+36;
      return <g key={part.area} pointerEvents="none" data-zone={part.area} stroke="currentColor" opacity={selected?1:.68}>
        <path d={'M'+x+' '+y+'V'+cy+'L'+targetX+' '+targetY} strokeDasharray={selected?undefined:'3 3'}
          strokeWidth={selected?2:1.5}/>
        <circle cx={targetX} cy={targetY} fill="var(--pc-dark)" data-hit={part.area} pointerEvents="all" r={selected?8:4}/>
        <circle cx={targetX} cy={targetY} fill="currentColor" stroke="none" r={selected?4:2}/>
      </g>;
    })}
    <g pointerEvents="none" key={index+area} data-zone={area} stroke="currentColor">
      {arc&&<><path d={arc} stroke="var(--pc-dark)" strokeWidth="6"/>
        <path d={arc} pathLength="1" className="pc-flight" strokeWidth="2.6"/></>}
      <circle cx={point.targetX} cy={point.targetY} r="13" strokeWidth="2" className="pc-beacon"/>
    </g>
  </svg>;
}
