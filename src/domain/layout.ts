import { layers, type Component, type Edge } from './atlas.ts';

export interface Box { x: number; y: number; width: number; height: number }
export interface Connector { path: string; x: number; y: number }
const middle = (box: Box) => box.x + box.width / 2;
const center = (box: Box) => box.y + box.height / 2;
const right = (box: Box) => box.x + box.width;

export function lineStyle(edge: Edge) {
  if (edge.relationshipType === 'returns-to') return 'return';
  return edge.condition.startsWith('lower-stack') ? 'conditional' : 'forward';
}

// Preserve a three-column reading order while letting labels reflow within a
// minimum plotting width. Additional fixture records wrap into another row.
export function layerLayout(nodes: Component[], edges: Edge[], available: number, plotHeight = 394) {
  const width = Math.floor(Math.max(620, available));
  const gap = 46;
  const col = Math.floor((width - 130 - 3*gap) / 3);
  const boxes = new Map<string, Box>();
  const bands: { layer: Component['layer']; y: number; height: number }[] = [];
  const row = Math.min(88, Math.max(55, Math.floor((plotHeight - 16) / 6)));
  const boxHeight = Math.max(44, Math.min(row - 14, 56));
  const inset = Math.floor((row - boxHeight) / 2);
  let cursor = 3;
  for (const layer of layers) {
    const members = nodes.filter((n) => n.layer === layer);
    if (!members.length) continue;
    const height = Math.ceil(members.length / 3) * row + (layer === 'kernel-services' ? 10 : 0);
    bands.push({ layer, y: cursor, height });
    members.forEach((node, index) => {
      let column = index % 3;
      if (layer === 'native-api') column = index ? 0 : 2;
      if (layer === 'native-api' && members.length > 2) column = 2 - index % 3;
      if (layer === 'completion' && members.length === 1) column = 2;
      boxes.set(node.id, {
        x: 130 + column * (col + gap), y: cursor + inset + Math.floor(index/3)*row,
        width: col, height: boxHeight,
      });
    });
    cursor += height;
  }
  const lines = new Map<string, Connector>();
  const markers: Connector[] = [];
  for (const link of edges) {
    const a = boxes.get(link.fromId);
    const b = boxes.get(link.toId);
    if (!a || !b) continue;
    const ay = center(a);
    const by = center(b);
    const ax = middle(a);
    const bx = middle(b);
    const backwards = link.relationshipType === 'returns-to';
    if (ay === by && backwards) {
      const y = a.y + a.height + 10;
      const x = right(a) + 23;
      lines.set(link.id, { path: `M${right(a)} ${ay}H${x}V${y}H${bx}V${b.y + b.height + 1}`, x, y: ay });
    } else if (ay === by) {
      const from = ax < bx ? right(a) : a.x;
      const to = ax < bx ? b.x - 1 : right(b) + 1;
      lines.set(link.id, { path: `M${from} ${ay}H${to}`, x: (from + to)/2, y: ay });
    } else if (by < ay) {
      lines.set(link.id, { path: `M${a.x} ${ay}H83V${by}H${b.x-1}`, x: a.x-60, y: ay });
    } else if (ax === bx) {
      const left = a.x === 130;
      const side = left ? a.x : right(a);
      const x = side + (left ? -23 : 23);
      lines.set(link.id, { path: `M${side} ${ay}H${x}V${by}H${side + (left ? -1 : 1)}`, x, y: (ay+by)/2 });
    } else {
      const x = (ax + bx)/2;
      const y = (ay + by)/2;
      lines.set(link.id, { path: `M${ax} ${a.y + a.height}V${y}H${bx}V${b.y}`, x, y });
    }
    const line = lines.get(link.id);
    if (!line) continue;
    // Keep the full 44 px hit area clear of boxes and earlier markers.
    // An additional rule between the same pair gets a lane below the bands.
    const obscured = markers.some((point) => Math.abs(point.x-line.x) < 44 && Math.abs(point.y-line.y) < 44)
      || [...boxes.values()].some((box) => line.x+22 > box.x && line.x-22 < right(box)
        && line.y+22 > box.y && line.y-22 < box.y+box.height);
    if (obscured) {
      const exit = right(a) + gap/2;
      const enter = ax === bx ? b.x - gap/2 : right(b) + gap/2;
      const y = cursor + 24;
      const alternate = {
        x: (exit+enter)/2, y,
        path: `M${right(a)} ${ay}H${exit}V${y}H${enter}V${by}H${ax === bx ? b.x-1 : right(b)+1}`,
      };
      lines.set(link.id, alternate);
      markers.push(alternate);
      cursor += 48;
    } else markers.push(line);
  }
  return { width, height: cursor+3, boxes, bands, lines };
}

// Keep incoming and outgoing participants in separate lanes. Place both
// ends of any cross-lane links at stable offsets in canonical order.
export function graphLayout(nodes: Component[], edges: Edge[], anchor: string, available=636, space=176) {
  const left = nodes.filter(node=>node.id!==anchor && edges.some(e=>e.fromId===node.id && e.toId===anchor));
  const right = nodes.filter(node=>node.id!==anchor && !left.includes(node));
  const width=Math.max(636,Math.min(1150,Math.floor(available)));
  const nodeWidth=Math.min(192,Math.floor(width*.21));
  const side=18;
  const stride=(width-2*side-nodeWidth)/2;
  const count=Math.max(left.length,right.length,1);
  const steps=Math.max(1,count-1);
  // Put each label 70% of the way out toward its neighbor. Even in a
  // short pane adjacent directions get separate 44px keyboard targets.
  const pitch=Math.max(72,Math.min(148,Math.floor((space-80)/steps)));
  const height=Math.max(168,(count-1)*pitch+80,Math.min(space,556));
  const positions = new Map<string,{x:number;y:number}>();
  positions.set(anchor,{x:side+stride,y:height/2-32});
  for(const group of [left,right]){
    group.forEach((node,i)=>{
      positions.set(node.id,{x:group===left?side:side+stride*2, y:height/2-32+(i-(group.length-1)/2)*pitch});
    });
  }
  // Route first-order links through their own labels. Cross-lane,
  // same-lane and parallel links use separate tracks above or below.
  const bridges=new Map<string,Connector>();
  const direct=new Map<string,Connector>();
  let bottom=height;
  let topFree=true;
  for (const edge of edges){
    const from=positions.get(edge.fromId);
    const to=positions.get(edge.toId);
    if(!from || !to)continue;
    const y1=from.y+32;
    const y2=to.y+32;
    const delta=to.x-from.x;
    if(Math.abs(delta)===stride){
      const x1=from.x+(delta>0?nodeWidth:0);
      const x2=to.x+(delta<0?nodeWidth:0);
      const x=(x1+x2)/2;
      const y=(edge.toId===anchor?y1:y2)*.7+height*.15;
      if(!Array.from(direct.values()).some(p=>Math.abs(p.x-x)<80 && Math.abs(p.y-y)<48)){
        const gap=(x2-x1)/4;
        const path=`M${x1} ${y1}C${x1+gap} ${y1} ${x-gap} ${y} ${x} ${y}S${x2-gap} ${y2} ${x2} ${y2}`;
        direct.set(edge.id,{path,x,y});
        continue;
      }
    }
    const over=topFree && Math.abs(delta)===stride*2;
    const y=over ? 26 : bottom+26;
    if(over)topFree=false;
    else bottom+=52;
    const a=from.x+(delta>=0?0:nodeWidth);
    const b=to.x+(delta>=0?nodeWidth:0);
    const x1=a+(delta>=0?-12:12);
    const x2=b+(delta>=0?12:-12);
    const path=`M${a} ${y1}H${x1}V${y}H${x2}V${y2}H${b}`;
    bridges.set(edge.id,{path,x:(x1+x2)/2,y});
  }
  return {positions,bridges,direct,nodeWidth,width,height:bottom};
}
