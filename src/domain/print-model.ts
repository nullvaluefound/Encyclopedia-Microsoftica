import type { Drawing } from './illustration.ts';

export const paperQueries=[
  {name:'DC_PAPERNAMES',items:['Letter','Legal','A4'],unit:'64 wide characters'},
  {name:'DC_BINS',items:['Upper','Lower'],unit:'WORD'},
  {name:'DC_MEDIAREADY',items:['Letter'],unit:'64 wide characters'},
] as const;

export const sheet={width:5100,height:6600,left:150,top:150,printable:4800,rows:6300} as const;
export const limits=[0,sheet.left-1,sheet.left,sheet.left+sheet.printable-1,sheet.left+sheet.printable,sheet.width-1] as const;
export function locateInk(column:number) {
  if(!Number.isInteger(column) || column<0 || column>=sheet.width)return 'Outside the sheet';
  if(column<sheet.left)return 'Left margin';
  if(column>=sheet.left+sheet.printable)return 'Right margin';
  return 'Printable';
}

export const printRuns=[
  {name:'Report',job:41,pages:2},
  {name:'Label',job:72,pages:1},
  {name:'Draft',job:0,pages:0},
] as const;
export function submission(pages:number) {
  if(pages===0)return ['StartDocW failed'];
  const steps=['StartDocW'];
  for(let i=1;i<=pages;i++)steps.push('StartPage '+i,'Draw page '+i,'EndPage '+i);
  return [...steps,'EndDoc'];
}

export const snapshots=[
  {name:'Studio',status:'Printing',queue:[41,72,86,104]},
  {name:'Labels',status:'Paused',queue:[33]},
  {name:'Archive',status:'Offline',queue:[]},
] as const;
export function jobList(first:number,count=2){
  return snapshots[0].queue.slice(first,first+count);
}

export type PrintDrawing=Drawing<'printing'>|Drawing<'jobs'>;
export function printResult(picture:PrintDrawing){
  if(picture.kind==='jobs'){
    const jobs=jobList(picture.chosen);
    return jobs.length===1?'Job '+jobs[0]:'Jobs '+jobs.join(' and ');
  }
  const {scene,chosen}=picture;
  switch(scene){
    case 'area':
      return chosen===2?sheet.printable+' pixels':(chosen===0?sheet.width:sheet.left)+' device units';
    case 'paper': {
      const {items,unit}=paperQueries[chosen];
      return items.length+' × '+unit;
    }
    case 'submission': {
      const {pages}=printRuns[chosen];
      return pages===0?'0 · no page started':pages+' planned page'+(pages>1?'s':'');
    }
    case 'printer': {
      const jobs=snapshots[chosen].queue.length;
      return jobs+' job'+(jobs===1?'':'s');
    }
  }
}
