import type {Story} from '../../domain/content/catalog-schema.ts';
import type {Position} from '../../domain/stories.ts';
import {Icon,type Glyph} from './Icon';
import {type Context,range,Screen,taskPictures} from './StoryScenes';

// One illustration for the task, another for its changing state. Keep the
// labels in HTML so they remain readable when the two views move closer.
type Props={story:Story;position:Position;};
const inks:Record<string,string>={open:'user',boot:'native',typing:'boundary',picture:'driver',web:'hardware',
  waiting:'kernel',sensor:'driver',guest:'user',compatibility:'boundary',pages:'native',sound:'kernel',diagnose:'driver',owner:'user',preference:'boundary',printer:'native'};

function Paper({x,y}:{x:number;y:number}){
  return <g transform={'translate('+x+' '+y+')'}>
    <path d="M0 0h29l12 12v40H0z" fill="var(--bench)"/><path d="M28 1v12h12M7 21h26M7 28h22M7 35h14"/>
  </g>;
}

function Access({step,branch,offset}:Context){
  return <Screen>
    <path d="M19 36h20l7 6h25v36H19z" fill="currentColor" fillOpacity=".16"/>
    <path d="M19 78l9-27h53L70 78z" fill="var(--bench)"/>
    <path d="M24 78l8-23h46L68 78z" fill="currentColor" fillOpacity=".3" stroke="none"/>
    <g className="st-page"><Paper x={90} y={30}/></g>
    {step>0&&<g transform="translate(115 63)">
      <circle cx="12" cy="12" r="14" fill="var(--selected)"/>
      <Icon name={branch===1?'network':offset>=0?'drive':'check'} size={24}/>
    </g>}
  </Screen>;
}

function Circuit({step,branch}:Context){
  return <>
    {range(5).map(i=><g key={i} strokeOpacity={i<=step?1:.42}>
      <path d={'M46 '+(29+i*13)+'H21l-5 '+(i-2)*4+'m98 '+(2-i)*4+'h24l6 '+(i-2)*4}/>
      <circle cx="14" cy={29+i*13+(i-2)*4} r="2"/><circle cx="146" cy={29+i*13+(i-2)*4} r="2"/>
    </g>)}
    <path d="M67 19V8m13 11V5m13 14V8M67 91v10m13-10v14m13-14v10"/>
    <rect x="44" y="18" width="72" height="74" rx="7" fill="var(--bench)"/>
    <rect x="51" y="25" width="58" height="60" rx="6" fill="currentColor" fillOpacity=".15" strokeOpacity=".4"/>
    <g transform="translate(62 34)"><Icon name={branch===1?'shield':branch===0?'pc':step>=4?'user':'chip'} size={36}/></g>
    {range(5).map(i=><circle key={i} cx={62+9*i} cy="77" r="2" fill={i<=step?'currentColor':'none'}/>)}
  </>;
}

function Typing({step,branch}:Context){
  return <Screen>
    <path d="M24 37h88M24 47h64M24 57h39" strokeWidth="3" opacity=".42"/>
    <g className="st-type">
      <text x="70" y="64" fill="currentColor" stroke="none" fontSize="23" fontWeight="600">{step===0?'A':'a'}</text>
      <path d="M86 44v22" className="st-caret"/>
    </g>
    {branch===1&&<rect x="60" y="40" width="40" height="28" rx="3" strokeDasharray="3 3"/>}
    <path d="M30 72h100l12 31H18z" fill="var(--bench)"/>
    {range(3).map(row=><g key={row} transform={'translate('+(36-row*2)+' '+(77+8*row)+')'}>
      {range(9).map(i=><rect key={i} width={7+row*.4} height="4" rx="1" x={i*(10+row*.5)}
        fill="currentColor" stroke="none" opacity={row===1&&i===0?1:.44}/>)}
    </g>)}
  </Screen>;
}

function Photo({step,branch}:Context){
  return <>
    <rect x="37" y="9" width="110" height="77" rx="5" opacity=".36"/>
    <rect x="25" y="17" width="110" height="77" rx="5" fill="var(--bench)" strokeOpacity=".6"/>
    <rect x="13" y="25" width="110" height="77" rx="5" fill="var(--bench)"/>
    <path d="M22 92V35h92v57z" fill="currentColor" fillOpacity=".075" strokeOpacity=".38"/>
    <circle cx="74" cy="49" r="8" fill="currentColor"/>
    <path d="M22 81l28-26 21 18 16-13 27 23v9H22z" fill="currentColor" fillOpacity=".25"/>
    {step>1&&<path d="M47 38h48v36H47z" stroke="var(--link)" strokeDasharray="4 3" strokeWidth="2"/>}
    {branch>=0&&<g transform="translate(104 65)">
      <rect x="-5" y="-5" width="43" height="43" rx="9" fill="var(--panel)"/>
      <Icon name={branch===0?'expand':'note'} size={33}/>
    </g>}
  </>;
}

function Site({step,branch}:Context){
  return <Screen>
    <circle cx="52" cy="57" r="23"/>
    <ellipse cx="52" cy="57" rx="11" ry="23"/>
    <path d="M29 57h46M32 45q20 7 40 0M32 69q20-7 40 0"/>
    {[0,1,2].map(i=><g key={i} transform={'translate(91 '+(32+i*18)+')'}>
      <rect width="49" height="14" rx="3" fill="currentColor" fillOpacity={step>=i ? 0.17:0}/>
      <circle cx="8" cy="7" r="2" fill={step>=i?'currentColor':'none'}/>
      <path d="M20 7h21" opacity=".66"/>
    </g>)}
    <path d={branch===1?'M76 57h14m-9-4-5 4 5 4':'M76 57h14m-5-4 5 4-5 4'}/>
  </Screen>;
}

function Waiting({step,branch,offset}:Context){
  return <>
    <g transform="translate(53 49)">
      <circle r="38" fill="var(--bench)"/>
      {range(12).map(i=><path d="M0-29v-4" transform={'rotate('+i*30+')'} key={i}/>)}
      <path d="M0 0v-19M0 0l14 4" strokeWidth="3" transform={'rotate('+step*27+')'}/>
      <circle r="4" fill="currentColor"/>
    </g>
    <g transform="translate(102 29)">
      {range(8).map(i=><rect key={i} x={11*(i%4)} y={13*Math.floor(i/4)} width="8" height="10"
        fill="currentColor" fillOpacity={offset===2&&branch===0?1:.16}/>)}
      <path d="M-7 33h48M-7 40h34M-7 47h24" strokeOpacity=".55"/>
    </g>
    <path d="M14 100h132" strokeOpacity=".18" strokeWidth="4"/>
    <path className="st-trail" d={'M14 100h'+(18+step*22)} strokeWidth="4" pathLength="1"/>
  </>;
}

function Stack({step,branch,offset}:Context){
  return <>
    {[2,1,0].map(i=><g transform={'translate(82 '+(29+i*23)+')'} key={i}>
      <path d="M-59 0v9l59 25 59-25V0" fill="var(--bench)"/>
      <path d="M-59 0 0-24 59 0 0 25z" fill="var(--bench)"/>
      <path d="M-59 0 0-24 59 0 0 25z" fill="currentColor" fillOpacity={i===offset ? 0.38:.12}/>
      <path d="M34 14v4m6-7v4m6-7v4" strokeWidth="2"/>
    </g>)}
    <g transform="translate(65 12)"><Icon name={branch===1?'arrow':step>1?'layers':'usb'} size={33}/></g>
  </>;
}

function Guest({branch,offset}:Context){
  return <>
    <rect x="12" y="9" width="136" height="93" rx="7" fill="var(--bench)"/>
    <rect x="21" y="17" width="118" height="61" rx="4" strokeDasharray="4 4" strokeOpacity=".6"/>
    {range(2).map(i=><g key={i} transform={'translate('+(28+i*56)+' 25)'}>
      <rect width="48" height="45" rx="5" fill="currentColor" fillOpacity={i===0 ? 0.18:.04}/>
      <g transform="translate(8 6)"><Icon name={i?'cube':branch===0?'chip':'pc'} size={32}/></g>
    </g>)}
    {branch===1?<path d="M24 90h23l5-4 5 8 9-19 8 23 6-8h56" strokeWidth="2" strokeDasharray={offset>=1?'4 4':undefined}/>:
      range(8).map(i=><rect key={i} x={23+i*15} y="86" width="9" height="8" rx="2" fill={i<4?'currentColor':'none'}/>)}
  </>;
}

function Views({step,branch}:Context){
  return <>
    <rect x="71" y="12" width="77" height="83" rx="7" fill="var(--bench)"/>
    <path d="M71 25h77M80 19h10m44 0h5" strokeOpacity=".6"/>
    <rect x="15" y="32" width="75" height="70" rx="6" fill="var(--bench)"/>
    <path d="M15 46h75M21 39h12m42 0h5" strokeOpacity=".66"/>
    <g fill="currentColor" stroke="none" fontSize="22" fontWeight="600" textAnchor="middle">
      <text x="52" y="77">x86</text><text x="118" y="61">x64</text>
    </g>
    <g transform="translate(69 73)">
      <rect width="34" height="26" rx="6" fill="var(--panel)"/>
      <g transform="translate(6 2)"><Icon name={step>2?(branch?'chip':'folder'):'swap'} size={22}/></g>
    </g>
  </>;
}

function Pages({step,branch,offset}:Context){
  const filled=step===0?0:branch===0&&offset===2?0:2;
  return <>
    {range(4).map(i=><g key={i} transform={'translate('+(10+i*36)+' 14)'}>
      <rect width="32" height="56" rx="4" fill="currentColor" fillOpacity={i<filled ? 0.24:.03} strokeDasharray={i<filled?undefined:'4 4'}/>
      {range(5).map(j=><path key={j} d={'M6 '+(10+j*9)+'h20'} opacity={i<filled ? 0.8:.2}/>)}
    </g>)}
    <path d="M13 80h134M45 77v6m36-6v6m36-6v6" strokeOpacity=".7"/>
    {step===1&&<path d="M38 76h14" strokeWidth="4" stroke="var(--driver)"/>}
    {range(12).map(i=><rect key={i} x={10+12*i} y="90" width="8" height="10" rx="1" fill="currentColor" fillOpacity={branch===1||branch===0&&offset<2 ? 0.6:.04}/>)}
  </>;
}

const wave=[8,13,9,19,26,16,9,18,31,39,32,15,21,30,21,15,8,10,19,23,12,7,11]
  .map((height,slot)=>({height,slot,x:14+slot*6}));
function Wave({step,branch,offset}:Context){
  return <>
    <path d="M7 55h146" strokeOpacity=".38"/>
    {wave.map(({height:h,slot:i,x})=><g key={x} transform={'translate('+x+' 55)'}>
      <path d={'M0 -'+h+'v'+h*2} className="st-amplitude" strokeWidth="3.5" opacity={branch===1&&offset===1&&i>7 ? 0.26:1} style={{animationDelay:i*40+'ms'}}/>
    </g>)}
    <path d={'M'+(15+(step*25))+' 8v94'} stroke="var(--ink)" strokeWidth="1.4"/>
    <rect x="9" y="100" width="142" height="4" rx="2" fill="currentColor" opacity=".34"/>
  </>;
}

function Report({step,branch}:Context){
  return <Screen>
    <path d="M23 33v48h113" strokeOpacity=".5"/>
    {branch===0?range(4).map(i=><g key={i} transform={'translate(36 '+(39+i*11)+')'}>
      <circle r="3" fill={i===step-3?'currentColor':'none'}/>
      <path d={'M9 0h'+(i%2?52:86)} opacity={i===step-3?1:.55}/>
    </g>):<>
      <path d="M25 77l18-15 17 8 19-32 22 23 16-12 17 9v21H25z" fill="currentColor" fillOpacity=".13" stroke="none"/>
      <path className="st-trail" d="M25 77l18-15 17 8 19-32 22 23 16-12 17 9" pathLength="1" strokeWidth="2.5"/>
      <circle cx="79" cy="38" r="4" fill="var(--bench)"/>
    </>}
  </Screen>;
}

function LogRow({step,branch,offset}:Context){
  const row=branch<0?step:branch===0?(offset===1?0:1):offset===1?2:0;
  const active=branch===1&&offset===2;
  return <Screen>
    {[0,1,2].map(i=><g key={i} transform={'translate(20 '+(32+18*i)+')'} opacity={i===row?1:.55}>
      <rect x="0" y="0" width="68" height="14" rx="3" fill="currentColor" fillOpacity={row===i? .23:.05}/>
      <path d={'M7 7h'+(i===2?9:17)+'M34 7h'+(i===0?12:26)} strokeWidth="3"/>
    </g>)}
    <path className="st-trail" pathLength="1" d={'M88 '+(39+18*row)+'H96V57H105'}/>
    {branch===1?<g>
      <rect x="105" y="39" width="32" height="36" rx="5" fill="currentColor" fillOpacity={active? .28:0}/>
      {offset===1||offset===3?<path d="M115 51l12 12m0-12-12 12"/>:
        <><circle cx="121" cy="52" r="5"/><path d="M121 57V66h6"/></>}
    </g>:<g>
      <path d="M105 57h5V43h10M110 57v14h10"/>
      {[0,1].map(i=><circle key={i} cx="129" cy={43+i*28} r="9"
        fill={row===i?'currentColor':'var(--bench)'} fillOpacity={row===i? .5:1}/>)}
    </g>}
  </Screen>;
}

function Preference({step,branch,offset}:Context){
  const reading=branch===0,watching=branch===1;
  const route=watching&&offset!==1?2:reading?0:step===0?2:1;
  return <Screen>
    <path d="M29 36v39m0-27h12m-12 13h12m-12 14h12" opacity=".55"/>
    <path d="M20 30h9l3 3h11v7H20z" fill="currentColor" fillOpacity=".2"/>
    {range(3).map(i=><g key={i} opacity={i===route?1:.45}>
      <rect x="41" y={43+i*13.5} width="15" height="10" rx="2"/>
      <path d={'M60 '+(48+i*13.5)+'h14'}/>
    </g>)}
    <path className="st-trail" pathLength="1" d={'M74 '+(48+route*13.5)+'H82V57H92'}/>
    {reading?<g>
      {range(4).map(i=><rect key={i} x={92+12*i} y="45" width="10" height="25" rx="2"
        fill={offset===3||offset>0&&i<2?'currentColor':'none'} fillOpacity=".45"/>)}
      <path d={'M92 76v3h'+(offset===1||offset===2?22:46)+'v-3'}/>
    </g>:watching?<g className="st-type" transform="translate(99 40)">
      <Icon name={offset===3?'reset':'bell'} size={33}/>
      {offset===2&&<path d="M2 4l-4-4m32 4 4-4M16-2v-6"/>}
    </g>:<g transform="translate(94 35)"><Icon name="settings" size={43}/></g>}
  </Screen>;
}

function Printer({step,branch,offset}:Context){
  const other=branch===0&&offset===2,details=branch===1;
  const location=step<2||other?33:79;
  return <>
    <rect x="8" y="42" width="63" height="34" rx="6" fill="var(--bench)"/>
    <path d="M19 43V15h31l10 10v18M50 16v9h9M27 25h14M27 32h22"/>
    <path d="M16 52h4m5 0h2m14 0h21M19 75V62h41v13"/>
    <g className="st-page">
      <path d="M21 68h37l3 28H18z" fill="var(--bench)"/>
      <path d="M28 76h22m-22 6h17m-17 6h21"/>
    </g>
    <path className="st-trail" pathLength="1" d={'M71 59H88V'+location+'H109'}/>
    {details?<g>
      {range(2).map(i=><g key={i} transform={'translate('+(100+i*22)+' '+(63-i*9)+')'} opacity={offset<2? .5:1}>
        <rect width={16+i*6} height={22+i*9} rx="2" strokeDasharray={offset<2?'3 4':''}/>
        {offset>=2&&<path d="M4 7h8m-8 5h6"/>}
      </g>)}
      <path d="M109 17h27l11 10v13h-38zM136 18v10h10"/>
    </g>:range(2).map(i=><g key={i} transform={'translate(125 '+(33+i*46)+')'} opacity={location===33+i*46?1:.45}>
      <circle r="16" fill="currentColor" fillOpacity=".1"/>
      {other&&!i?<path d="M0-7 7 0 0 7-7 0z" fill="currentColor"/>:<path d="M-7-7H7V7H-7z" fill="currentColor" fillOpacity=".45"/>}
    </g>)}
  </>;
}

const pictures:Record<string,(p:Context)=>React.ReactNode>={open:Access,boot:Circuit,typing:Typing,picture:Photo,web:Site,waiting:Waiting,
  sensor:Stack,guest:Guest,compatibility:Views,pages:Pages,sound:Wave,diagnose:Report,owner:LogRow,preference:Preference,printer:Printer};
const signs:Record<string,Glyph>={open:'folder',boot:'chip',typing:'dialog',picture:'expand',web:'network',waiting:'clock',
  sensor:'usb',guest:'cube',compatibility:'pc',pages:'ram',sound:'trace',diagnose:'chart',owner:'list',preference:'settings',printer:'network'};

export function StoryArt({story,position}:Props){
  const Frame=pictures[story.id]??taskPictures[story.id]?.art??Circuit;
  const {index,choice}=position;
  const offset=index-story.start.length;
  const branch=offset<0?-1:choice??-1;
  const tone='var(--'+(inks[story.id]??taskPictures[story.id]?.ink??'link')+')';
  return <svg className="story-picture" aria-hidden="true" viewBox="0 0 160 112" fill="none"
    style={{color:tone}} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8">
    <Frame step={index} branch={branch} offset={offset}/>
  </svg>;
}

export function StoryLens({story,position}:Props){
  const {index,choice}=position;
  const active=index>=story.start.length;
  const which=active?choice:null;
  const glyph=signs[story.id]??taskPictures[story.id]?.glyph??'compass';
  const first=story.paths[0],second=story.paths[1];
  const fork=story.start.length-1;
  const join=(i:number)=>i===0?'M44 53H80Q96 53 103 37T127 21H245':'M44 53H80Q96 53 103 69T127 85H245';
  return <svg viewBox="0 0 274 106" className="story-fork" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="3" y="32" width="42" height="42" rx="8" fill="var(--raised)"/>
    <g transform="translate(12 41)"><Icon name={glyph} size={24}/></g>
    {[first,second].map((path,i)=>{
      const y=i?85:21;
      return <g key={path.name} className={i===which?'st-on':''} opacity={which===null&&index===fork||i===which?1:.56}
        stroke={i===0?'var(--user)':'var(--boundary)'}>
        <path d={join(i)} strokeDasharray={which===i?'':'5 4'}/>
        {path.steps.map((x,j)=><circle key={x.label} cx={131+36*j} cy={y} r={which===i&&index-story.start.length===j?8:4}
          fill={which===i&&index-story.start.length>=j?(i===0?'var(--user)':'var(--boundary)'):'var(--bench)'}/>)}
        <path d={'M241 '+(y-5)+'l6 5-6 5'}/>
        <text x="133" y={i?69:46} fontSize="15" fontWeight="600" stroke="none" fill="var(--ink)">{i?'B':'A'} · {path.steps.length} steps</text>
      </g>;
    })}
    <circle cx={47+Math.min(fork,index)*31/fork} cy="53" r="5" fill="currentColor" stroke="var(--bench)"/>
  </svg>;
}
