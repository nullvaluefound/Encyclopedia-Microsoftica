import type {Drawing} from './illustration.ts';

export const features=[
  {label:'ACLs',bit:8,name:'FILE_PERSISTENT_ACLS',note:'Check the destination before relying on file access rules.'},
  {label:'Sparse',bit:64,name:'FILE_SUPPORTS_SPARSE_FILES',note:'A file on a capable volume can still use ordinary allocation.'},
  {label:'Integrity',bit:0x04000000,name:'FILE_SUPPORTS_INTEGRITY_STREAMS',note:'Support alone cannot tell you which files have verification enabled.'},
] as const;
export const volumes=[
  {label:'NTFS',flags:8+64},{label:'exFAT',flags:0},{label:'ReFS',flags:8+64+0x04000000},{label:'FAT32',flags:0},
] as const;
export const clusterBytes=4096;
export const files=[
  {length:6000,allocated:[true,true]},
  {length:4096,allocated:[true]},
  {length:24576,allocated:[true,false,false,false,false,true]},
] as const;
export const allocatedBytes=(file:typeof files[number])=>file.allocated.filter(Boolean).length*clusterBytes;
export const names=[["C:\\ARTWOR~1\\SKETCH~1.PNG","C:\\Artwork 2026\\Sketch notes.png"],["C:\\ARTWOR~1\\grid.png","C:\\Artwork 2026\\grid.png"],["C:\\Art\\icon.png","C:\\Art\\icon.png"]] as const;
export const finalNames=["\\\\?\\R:\\Art\\icon.png","\\Device\\HarddiskVolume5\\Art\\icon.png","\\Art\\icon.png"] as const;
export const pathStyles=['Drive','NT device','No volume'] as const;
export const baseRecord={volume:7,id:'A',name:'Art'} as const;
export const candidates=[
  {volume:7,id:'A',name:'Link'},
  {volume:7,id:'B',name:'Copy'},
  {volume:8,id:'A',name:'Other'},
] as const;
export function compareFile(other:typeof candidates[number],field=0){
  return (field===2||baseRecord.volume===other.volume)&&(field===1||baseRecord.id===other.id);
}

export function filecapsResult({scene,chosen}:Drawing<'filecaps'>){
  switch(scene){
    case 'flags':{
      const v=volumes[chosen];
      return v.label+' · '+features.filter(f=>v.flags&f.bit).length+' of 3 flags';
    }
    case 'size':{
      const file=files[chosen];
      return file.length+' B · '+allocatedBytes(file)+' B allocated';
    }
    case 'names':return names[chosen][1]+' · '+names[chosen][1].length;
    case 'path':return finalNames[chosen];
    case 'identity':{
      const row=candidates[chosen];
      return row.volume+' · '+row.id+' · '+(compareFile(row)?'same':'different')+' file';
    }
  }
}
