import type { Lab } from '../domain/content/catalog-schema.ts';
import {
  type Diagnostic, type Language, type Range, readLab, readValues, recognize,
} from '../domain/simulation/recognizer.ts';

type FileField = 'path' | 'read' | 'share';
type FieldId = 'argument' | 'factor' | FileField;
type Choice = { value:string; label:string };
type Bounds = { min:number; max:number };
type Field = {
  id:FieldId; name:string; range:Range; choices:Choice[]; bounds?:Bounds|undefined;
};
export type EditField = Field & { original:string; suggested:string };
export type EditPlan = { fields:EditField[]; diagnostic?:Diagnostic };
type Reading = { fields:Field[]; diagnostic?:Diagnostic };

function labFields(lab:Lab, language:Language, text:string):Reading {
  const result=readLab(lab,language,text);
  if(!result.ok)return {fields:[],diagnostic:result.error};
  const calc=lab.calculation;
  const fields:Field[]=[{
    id:'argument',name:lab.parameter,range:result.range,choices:lab.options,bounds:calc,
  }];
  if(result.factor&&calc&&'factor'in calc){
    const {name,min,max,initial}=calc.factor;
    const values=new Set([initial,min,max]);
    fields.push({id:'factor',name,range:result.factor,bounds:calc.factor,
      choices:[...values].map(value=>({value:String(value),label:value===initial?'Reviewed':value===min?'Minimum':'Maximum'}))});
  }
  return {fields};
}

function fileFields(language:Language,text:string):Reading{
  const result=recognize(language,text);
  if(!result.ok)return {fields:[],diagnostic:result.error};
  const {path,read,share}=result.ranges;
  const options=readValues(language);
  return {fields:[
    {id:'share',name:'Sharing',range:share,choices:options.share.map(value=>({
      label:value==='0'?'Block another reader':'Allow another reader',value,
    }))},
    {id:'path',name:'File name',range:path,choices:['notes','report'].map(name=>({
      label:name+'.txt', value:'"C:/Atlas/'+name+'.txt"',
    }))},
    {id:'read',name:'Read access',range:read,choices:options.read.map(value=>({
      label:value.startsWith('0x')?'Hexadecimal':value.startsWith('G')?'Named constant':'Decimal', value,
    }))},
  ]};
}

function inspect(lab:Lab|undefined,language:Language,text:string) {
  return lab?labFields(lab,language,text):fileFields(language,text);
}

// A proposal is only useful if the complete example still parses AND the
// requested replacement occupies exactly one recognized input.
export function proposeEdit(lab:Lab|undefined,language:Language,text:string,field:Field,value:string) {
  if(value.length>128 || !value.length)return;
  const {start,end}=field.range;
  const draft=text.slice(0,start)+value+text.slice(end);
  const found=inspect(lab,language,draft).fields.find(f=>f.id===field.id);
  if(!found||found.range.start!==start||found.range.end!==start+value.length)return;
  return {draft,range:found.range};
}

type Repair = { id:FieldId; start:number; end:number; literal:string };
function fileRepair(language:Language,d:Diagnostic):Repair|undefined{
  const options=readValues(language);
  const {code,start,end}=d;
  if(code==='PATH')return {id:'path',start,end,literal:'"C:/Atlas/report.txt"'};
  if(code==='SHARE'||code==='ACCESS'){
    const id=code==='SHARE'?'share':'read';
    return {id,start,end,literal:options[id][0]??''};
  }
}

// Keep the template and any other input byte for byte. In a broken lab we
// will only offer to replace a missing or single mistyped literal. Extra
// statements, edits to the setup and ambiguous matches require manual edits.
function labRepairs(lab:Lab,language:Language,text:string,d:Diagnostic):Repair[] {
  if(d.code!=='ARGUMENT'&&d.code!=='FORM')return [];
  const source=text.replaceAll('\r\n','\n');
  const [prefix='',tail='']=lab.templates[language].split('@value');
  const [between='',suffix]=tail.split('@factor');
  if(!source.startsWith(prefix))return [];
  const after=suffix??between;
  const skip=source.endsWith(after+'\n')?1:0;
  if(!skip&&!source.endsWith(after))return [];
  const end=source.length-after.length-skip;
  const start=prefix.length;
  if(end<start)return [];
  const candidates:Repair[]=[];
  function offset(index:number){
    let pos=0;
    for(let i=0;i<index;i++)pos+=text[pos]==='\r'&&text[pos+1]==='\n'?2:1;
    return pos;
  }
  function add(id:'argument'|'factor',a:number,b:number,literal:string){
    if(!literal||b<a||b-a>128)return;
    const original=source.slice(a,b);
    const token=original.trim();
    if(/[\r\n]/.test(original))return;
    if(!/^(?:[-+a-zA-Z0-9_.]*|"[a-zA-Z0-9._ /-]*")$/.test(token))return;
    // A stray space can surround an otherwise correct input. Offer to
    // keep it only if re-reading the entire fragment confirms that input.
    const suggestion=token&&token!==original?token:literal;
    candidates.push({id,start:offset(a),end:offset(b),literal:suggestion});
  }
  const value=lab.options[0]?.value??'';
  const calc=lab.calculation;
  if(suffix===undefined)add('argument',start,end,value);
  else if(calc&&'factor'in calc&&between.length) {
    const mid=source.indexOf(between,start);
    if(mid<start||mid+between.length>end||source.lastIndexOf(between,end-between.length)!==mid)return [];
    add('argument',start,mid,value);
    add('factor',mid+between.length,end,String(calc.factor.initial));
  }
  return candidates;
}

export function inputPlan(lab:Lab|undefined,language:Language,text:string):EditPlan {
  const {fields,diagnostic}=inspect(lab,language,text);
  if(!diagnostic){
    return {fields:fields.map(f=>{
      const original=text.slice(f.range.start,f.range.end);
      return {...f,original,suggested:original};
    })};
  }
  const repairs=lab?labRepairs(lab,language,text,diagnostic):[fileRepair(language,diagnostic)];
  const verified:EditField[]=[];
  for(const repair of repairs) {
    if(!repair)continue;
    const {start,end,literal,id}=repair;
    const draft=text.slice(0,start)+literal+text.slice(end);
    const match=inspect(lab,language,draft).fields.find(f=>f.id===id);
    if(!match||match.range.start!==start||match.range.end!==start+literal.length)continue;
    verified.push({...match,range:{...match.range,end},original:text.slice(start,end),suggested:literal});
  }
  return {fields:verified.length===1?verified:[],diagnostic};
}

export function repairHint(field:EditField) {
  if(field.original!==field.suggested&&field.original.trim()===field.suggested){
    return 'Remove the extra spaces or tabs around this value. The lesson checks spacing outside the editable value.';
  }
  return 'This replacement fixes the highlighted input. Review the change before applying.';
}
