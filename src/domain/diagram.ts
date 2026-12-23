import type { Atlas, Component, Edge } from './atlas.ts';
import type { Box } from './layout.ts';

type Band = {y:number; height:number; layer:Component['layer']};
export type Figure = {
  width:number; height:number; gutter:number; bands:Band[]; boxes: Map<string,Box>;
  links: Map<string,string>; main: Set<string>;
};

const mid = (n:Box)=>n.x+n.width/2;
const center = (n:Box)=>n.y+n.height/2;
const point=(n:number)=>Math.round(n*2)/2;
const path=(coordinates:number[][])=>coordinates.map(pair=>pair.map(point).join(',')).join(' L');

function route(a:Box,b:Box,edge:Edge,lane?:number,sequence=false) {
  const start=mid(a), end=mid(b);
  const direction = Math.sign(end-start);
  if (a.y===b.y) {
    const from = start+direction*a.width/2, to=end-direction*b.width/2;
    if (sequence||Math.abs(to-from)<a.width*.75) return 'M'+path([[from,center(a)],[to,center(b)]]);
    // Long same-band links follow a lane just above or below the row.
    const top = direction<0;
    const y=top?a.y:a.y+a.height;
    const lane=y+(top?-6:6);
    return 'M'+path([[start,y],[start,lane],[end,lane],[end,y]]);
  }
  const down=center(b)>center(a);
  const step=down ? 1:-1;
  const y1=down ? a.y+a.height : a.y;
  const y2=down ? b.y : b.y+b.height;
  const gap=Math.abs(y2-y1);
  const shift = sequence?0:edge.order%3-1;
  const spread=Math.min(a.width,b.width)*0.14;
  const x1=start+shift*spread;
  const x2=end+shift*spread;
  if (lane!==undefined) {
    // A connection across bands stays in a clear side channel until the destination.
    return 'M'+path([[x1,y1],[x1,y1+step*7],[lane,y1+step*7],[lane,y2-step*8],[x2,y2-step*8],[x2,y2]]);
  }
  const bend = (y1+y2)/2+(Math.abs(start-end)>a.width*.66 ? shift*Math.min(4,gap/4):0);
  return 'M'+path([[x1,y1],[x1,bend],[x2,bend],[x2,y2]]);
}

// The overview is a fixed six-band schematic. Give intersecting buses their
// own ports and tracks instead of drawing every route through the cell center.
// Coordinates stay relative to the cards when the inspector is resized.
function overviewRoute(a:Box,b:Box,edge:Edge,space:number,boundaryGap:number) {
  const top=a.y+a.height, bottom=b.y;
  const out=(offset:number)=>mid(a)+offset*a.width;
  const into=(offset:number)=>mid(b)+offset*b.width;
  const bend=(level:number)=>top+(bottom-top)*level;
  const join=(source:number,target:number,level:number)=>{
    const x1=out(source), x2=into(target), lane=bend(level);
    return 'M'+path([[x1,top],[x1,lane],[x2,lane],[x2,bottom]]);
  };
  const key=edge.fromId.slice(10)+'>'+edge.toId.slice(10);
  switch (key) {
    case 'application>win32': return join(-.3,-.3,.5);
    case 'svchost>win32': return join(-.12,.27,.25);
    case 'shell>win32': return join(-.18,.05,.75);
    case 'subsystems>ntdll': return join(.05,.25,.24);
    case 'application>com':
    case 'application>runtime': {
      // Use the column gutters for the two long diagonal app connections.
      const outer=edge.toId==='component.runtime';
      const x1=out(outer ? .16 : .37);
      const gutter=into(outer ? .57 : -.58);
      const target=into(outer ? .5 : -.5);
      const y=outer?Math.max(2,a.y-7):bend(.49);
      // COM sends a different link back from its left edge at mid-height.
      const entry=outer?center(b):b.y+b.height*.23;
      return 'M'+path([[x1,outer?a.y:top],[x1,y],[gutter,y],[gutter,entry],[target,entry]]);
    }
    case 'ntdll>system-service-boundary': {
      // Drop straight into the boundary on the denser laptop layouts.
      const end=into(-.36),start=Math.max(out(.14),Math.min(end,out(.34)));
      if(end<=start)return 'M'+path([[start,top],[start,bottom]]);
      const y=bend(.36);
      return 'M'+path([[start,top],[start,y],[end,y],[end,bottom]]);
    }
    case 'system-service-boundary>io-manager': return join(-.24,0,.32);
    case 'system-service-boundary>scheduler': return join(.35,-.24,.24);
    case 'io-manager>file-system-driver': return join(-.28,-.28,.5);
    case 'io-manager>network-driver': return join(.22,-.18,.52);
    case 'io-manager>pnp': {
      // The boundary button stays 44px high while the other cells grow.
      // Keep this cross-stack path inside the gap under that button, below
      // both of its outgoing links, even with a short or very tall map.
      const lane=a.y-boundaryGap*.26;
      const side=b.x-4;
      return 'M'+path([[out(.28),a.y],[out(.28),lane],[side,lane],[side,center(b)],[b.x,center(b)]]);
    }
    case 'pnp>filter': return join(.31,.31,.5);
    case 'pnp>display-driver': return join(-.27,-.22,.25);
    case 'pnp>bus': return join(0,.14,.75);
    case 'memory-manager>display-driver': return join(-.3,.3,.75);
    case 'bus>device': return join(.25,.04,.52);
    case 'file-system-driver>storage-driver': {
      // Enter at a different port from the outgoing storage-to-disk line.
      // The final rise needs enough space for a readable arrowhead.
      const y=top+Math.max(5,space*.57);
      return 'M'+path([[out(.12),top],[out(.12),y],[into(-.26),y],[into(-.26),top]]);
    }
    case 'storage-driver>disk': return join(.18,.18,.5);
    case 'network-driver>nic': return join(.2,-.28,.77);
    case 'display-driver>gpu': return join(.17,-.15,.24);
    case 'scheduler>cpu': {
      const lane=a.x-4.25;
      const x1=out(-.24),x2=into(-.05);
      const drop=top+space*.48, approach=bottom-space*.76;
      return 'M'+path([[x1,top],[x1,drop],[lane,drop],[lane,approach],[x2,approach],[x2,bottom]]);
    }
    case 'memory-manager>ram': {
      const lane=a.x-4.25;
      const tail=b.y+b.height;
      const lower=tail+Math.min(7,space*.5);
      return 'M'+path([[out(.1),top],[out(.1),top+space*.48],[lane,top+space*.48],[lane,lower],[into(-.18),lower],[into(-.18),tail]]);
    }
    default: return route(a,b,edge);
  }
}

// Round just the bends in the overview's SVG. The center lines and the
// pointer targets use the same path, including the short turns at 720p.
export function roundedWire(line:string){
  type Point=[number,number];
  const points=line.slice(1).split(' L').map(p=>p.split(',').map(Number) as Point);
  const first=points[0],last=points.at(-1);
  if(!first||!last||points.length<=2)return line;
  const toward=([x,y]:Point,[u,v]:Point,r:number)=>[x+Math.sign(u-x)*r,y+Math.sign(v-y)*r].join(',');
  let d='M'+first.join(',');
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    if(!a||!b||!c||a[0]===c[0]||a[1]===c[1])continue;
    const radius=Math.min(5,(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]))/2,(Math.abs(c[0]-b[0])+Math.abs(c[1]-b[1]))/2);
    if(radius)d+=' L'+toward(b,a,radius)+' Q'+b.join(',')+' '+toward(b,c,radius);
  }
  return d+' L'+last.join(',');
}

export function overviewFigure(atlas:Atlas,available:number,tall:number):Figure {
  const width=Math.max(600,Math.floor(available));
  const height=Math.max(312,Math.floor(tall));
  const boxes = new Map<string,Box>();
  const links = new Map<string,string>();
  const bands:Band[]=[];
  const gutter=width>1480 ? 188 : width>970 ? 155 : Math.max(105, Math.floor(width*.152));
  const grid=atlas.directory.catalog?.overview ?? [];
  const full = width-gutter-10;
  const boundary = Math.round(Math.min(61,Math.max(48,height*.121)));
  const rowHeight=(height-boundary-6)/5;
  const ceiling=width>=1200?Math.min(124,Math.max(64,rowHeight*.55)):64;
  const nodeHeight=Math.max(44,Math.min(rowHeight*.68,ceiling));
  let y=3;
  for (const [i,row] of grid.entries()) {
    const height=i===2?boundary:rowHeight;
    const pitch=full/row.length;
    const gap=row.length===4 ? Math.max(10,pitch*.15) : Math.max(8,pitch*.09);
    const cellWidth=row.length===1? Math.min(248,full*.41) : pitch-gap;
    const h=i===2?44:nodeHeight;
    for(const [col,id] of row.entries()) {
      const key='component.'+id;
      boxes.set(key,{x:gutter+pitch*(col+.5)-cellWidth/2,y:y+(height-h)/2,width:cellWidth,height:h});
    }
    const layer = atlas.node('component.'+row[0]).layer;
    bands.push({y,height,layer});
    y+=height;
  }
  for(const edge of atlas.records.relationships){
    const a=boxes.get(edge.fromId), b=boxes.get(edge.toId);
    if(!a||!b)continue;
    const gap=rowHeight-nodeHeight;
    links.set(edge.id,overviewRoute(a,b,edge,gap,(gap+boundary-44)/2));
  }
  return {width,height,gutter,bands,boxes,links,main:new Set(atlas.events.map(e=>e.relationshipId ?? ''))};
}

export { groupedFigure } from './layer-layout.ts';

// Numbered rows follow the lesson sequence. A connector never jumps across
// a filtered event. Reference links remain available in the other projections.
export function sequenceFigure(atlas:Atlas,available:number,tall:number):Figure {
  const width=Math.max(294,Math.floor(available));
  const count=atlas.events.length;
  const columns=Math.min(width<466 ? 2 : width<606 ? 3 : 4, count<=3 ? count : Math.ceil(count/(count<=8?2:3)));
  const rows=Math.ceil(count/columns);
  // Fixed gaps keep the 44 px link buttons out of the node hit areas.
  // Spend surplus height on the margins and the space between rows.
  const air=width<900?10:24;
  const xGap=width<900?48:62;
  const minRow=width<606||columns===4&&width<730?65:60;
  const height=Math.max(minRow*rows+46*(rows-1)+18,Math.floor(tall));
  const boxes=new Map<string,Box>();
  const links=new Map<string,string>();
  const dx=(width-2*air+xGap)/columns;
  const w=Math.min(282,dx-xGap);
  const h=Math.min(134,(height-18-46*(rows-1))/rows,Math.max(68,height/rows*.65));
  const dy=rows===1?0:Math.min((height-h-18)/(rows-1),Math.max(h+46,height/rows));
  const top=(height-(rows-1)*dy-h)/2;
  for (const [i,event] of atlas.events.entries()) {
    const row=Math.floor(i/columns);
    const col=row%2===0 ? i%columns : columns-1-i%columns;
    const b={x:air+dx*col+(dx-xGap-w)/2,y:top+dy*row,width:w,height:h};
    const prev=atlas.events[i-1];
    const a=prev && boxes.get(prev.componentId);
    boxes.set(event.componentId,b);
    if (!a || !prev?.relationshipId) continue;
    links.set(prev.relationshipId,route(a,b,atlas.edge(prev.relationshipId),undefined,true));
  }
  return {width,height,gutter:0,bands:[],boxes,links,main:new Set(links.keys())};
}
