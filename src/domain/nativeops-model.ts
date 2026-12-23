import type {Drawing} from './illustration.ts';

export const wideInputs=[
  {text:'A',units:['0041']},
  {text:'G clef',units:['D834','DD1E']},
  {text:'NT',units:['004E','0054']},
] as const;
export const classes=[
  {bits:'00',label:'success',first:'00000000',last:'3FFFFFFF'},
  {bits:'01',label:'informational',first:'40000000',last:'7FFFFFFF'},
  {bits:'10',label:'warning',first:'80000000',last:'BFFFFFFF'},
  {bits:'11',label:'error',first:'C0000000',last:'FFFFFFFF'},
] as const;
export const waitCases=[
  {signal:true,alert:false,limit:'Zero',reason:'STATUS_SUCCESS'},
  {signal:false,alert:false,limit:'Zero',reason:'STATUS_TIMEOUT'},
  {signal:false,alert:true,limit:'None',reason:'STATUS_USER_APC'},
] as const;
export const versionFields=[
  {name:'dwMajorVersion',value:10},
  {name:'dwMinorVersion',value:0},
  {name:'dwBuildNumber',value:22621},
] as const;

export function nativeopsResult({scene,chosen}:Drawing<'nativeops'>){
  switch(scene){
    case 'text':return 'Length '+2*wideInputs[chosen].units.length+' · '+['1 unit','1 scalar','2 scalars'][chosen];
    case 'conversion':return chosen===0?'NT · caller storage':'NT · release required';
    case 'wait':return waitCases[chosen].signal?'Proceed with event work':waitCases[chosen].alert?'No signal · user APC':'No signal · timeout';
    case 'status':{
      const status=classes[chosen+1];
      return status?.bits+' · '+status?.label;
    }
    case 'version':return versionFields[chosen].name+' = '+versionFields[chosen].value;
  }
}
