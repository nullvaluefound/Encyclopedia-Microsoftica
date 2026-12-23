// Match familiar questions to terms, calls and scenarios in the local atlas.
// These phrases are navigation hints. Explanations come from indexed records.
import phrases from './search-phrases.json' with {type:'json'};

export const taskNames:Record<string,string[]>=phrases.tasks;
export const operationNames:Record<string,string[]>=phrases.operations;
export const mapNames:Record<string,string[]>=phrases.topics;
export const vocabulary=new Map(Object.entries(phrases.terms));

const taskIds=new Map(Object.entries(taskNames).flatMap(([id,keys])=>keys.map(term=>[term,id] as const)));
const operationIds=new Map(Object.entries(operationNames).flatMap(([id,keys])=>keys.map(term=>[term,id] as const)));
const mapIds=new Map(Object.entries(mapNames).flatMap(([id,keys])=>keys.map(term=>[term,id] as const)));
// Only use a subject alias as a coding request if a matching example is available.
const exampleIds=new Map(Object.entries(phrases.exampleTopics).flatMap(([id,keys])=>keys.map(term=>[term,id] as const)));
export const exampleFor=(subject:string)=>exampleIds.get(plain(subject));
const plain=(input:string)=>input.trim().replace(/^(?:a|an|the) /,'').replace(/^[\x60“"']|[\x60”"']$/g,'');
export function conceptName(text:string,comparison=false){
  const term=plain(text);
  if(comparison&&term==='user')return 'user mode';
  return vocabulary.get(term)??term;
}
export type QueryPlan={
  terms:string[]; intent:'definition'|'action'|'lookup'|'compare';
  task?:string;map?:string;
};

// These are query forms, never instructions. Keep unrecognized words in
// the search. "A vs B" is handled only when both terms have exact entries.
export function questionPlan(input:string):QueryPlan|undefined{
  const text=input.replace(/[?!.]+$/,'').trim().replace(/ (?:using|with) (c(?:\/c)?\+\+|c#|c sharp|cpp|csharp|c|python|rust|powershell)$/,' in $1');
  if(!text)return;
  const target=mapIds.get(text);
  if(target&&text.startsWith('why '))return {intent:'action',terms:[text],map:target};
  const comparison=text.replace(/^(?:(?:what(?:'s|’s| is| are)|explain|show me) )?(?:the )?differences? between /,'')
    .replace(/^compare /,'');
  const pair=comparison.split(comparison===text?/ (?:vs?\.?|versus) /:/ (?:and|with|to|vs?\.?|versus) /);
  if(pair.length===2&&pair[0]&&pair[1]){
    const terms=pair.map(term=>conceptName(term,true));
    if(terms[0]==='kernel'&&terms[1]==='user mode')terms[0]='kernel mode';
    if(terms[1]==='kernel'&&terms[0]==='user mode')terms[1]='kernel mode';
    if(terms[0]!==terms[1])return {terms,intent:'compare'};
  }
  const defined=/^(?:what(?:'s|’s| is| are)|define|definition of|meaning of|what does) (.+)$/.exec(text);
  const asked=/^(?:(?:how (?:can|do|would|should) (?:i|we|you|windows|an app|a program)|how to|how (?:does (?:an? (?:application|app|program)|my (?:application|app|program))|does|do|is|are)|show me how to|how)|(?:can|could) you (?:explain|show me)|show me|tell me about|i (?:want|need|would like) to(?: learn about| understand)?|i(?:'|’)d like to|please show me how to|learn about|explain|where (?:can i find|is)|what happens (?:when|if)(?: i)?|why did i get|why am i getting) (.+)$/.exec(text);
  const query=defined?.[1]??asked?.[1]??text;
  let phrase=mapIds.has(plain(query))?plain(query):plain(query.replace(/ (?:mean|stand for|do|work|works|in windows|on windows)$/,''));
  if(!phrase||!/[a-z0-9]/.test(phrase))return;
  if(asked&&text.startsWith('how does windows ')&&phrase.startsWith('windows ')&&!mapIds.has(phrase)){
    const without=phrase.slice(8).replace(/^(?:use|call) /,'');
    if(taskIds.has(without)||operationIds.has(without)||mapIds.has(without))phrase=without;
  }
  const action=phrase.replace(/\(\)(?= |$)/g,'');
  // Keep verbs that belong to a known action, including "try to enter".
  const bare=action.replace(/ in (?:c(?:\/c)?\+\+|c#|c sharp|cpp|csharp|c|python|rust|powershell)$/,'');
  const subject=plain(operationIds.has(bare)||taskIds.has(bare)?action:
    action.replace(/^(?:use|call|simulate|invoke|try|see|interact with|work with|write code for|code to|sample of|example of) /,''));
  const task=taskIds.get(subject);
  const operation=operationIds.has(subject);
  const map=target??mapIds.get(subject)??mapIds.get(phrase);
  const byLanguage=/^(?:c(?:\/c)?\+\+|c#|c sharp|cpp|csharp|c|python|rust|powershell) | (?:python|rust|c#|cpp|c\+\+|powershell|c sharp|csharp|c\/c\+\+|c)$/.test(text);
  if(!asked&&!defined&&!task&&!operation&&!map&&subject===input&&!vocabulary.has(subject)&&!byLanguage)return;
  const term=operation?subject:conceptName(subject);
  if(term.length<2)return;
  const intent=defined?'definition':asked||task||operation?'action':'lookup';
  return {terms:[term],intent,...(task?{task}:{}),...(map?{map}:{})};
}

export function topicFor(text:string){
  return mapIds.get(plain(text));
}

export function operationFor(text:string){
  return operationIds.get(plain(text.replace(/^(?:use|call|invoke|how to|show me|code to) /,'')));
}

export function taskFor(text:string){
  return taskIds.get(plain(text.replace(/^(?:use|call|invoke|how to|show me|code to) /,'')));
}

// A single insertion, deletion, replacement or adjacent transposition.
// Avoid suggesting a different architecture or status by changing a number.
export function nearSpelling(text:string,other:string){
  if(Math.abs(text.length-other.length)>1||text===other)return false;
  let i=0;
  while(i<text.length&&text[i]===other[i])i++;
  if(other.length!==text.length){
    const [a,b]=text.length<other.length?[text,other]:[other,text];
    return /[a-z]/.test(b.charAt(i))&&a.slice(i)===b.slice(i+1);
  }
  if(!/[a-z]/.test(text.charAt(i))||!/[a-z]/.test(other.charAt(i)))return false;
  return text.slice(i+1)===other.slice(i+1)||
    (text[i]===other[i+1]&&other[i]===text[i+1]&&text.slice(i+2)===other.slice(i+2));
}

export type FileRequest='header'|'library'|'link'|'file'|'include';
const fileFilters:Record<string,FileRequest>={
  header:'header','header file':'header',dll:'library',library:'link','import library':'link',lib:'link',
  file:'file','include file':'include',
};
const filePart='(dll|header file|header|include file|import library|library|lib|file)';
const prefix=new RegExp('^(?:(?:which|what) )?'+filePart+' (?:(?:do i |should i |does |is |can i )?(?:include |use |need )?for |(?:contains|provides|declares|exports|defines|has) |(?:do i need to |should i )?(?:include|link) for |is )([a-z_][a-z0-9_]*)(?: in| from| defined in| declared in| exported by| found in| provided by| part of)?$');
const suffix=new RegExp('^(?:which|what) '+filePart+' does ([a-z_][a-z0-9_]*) (?:use|require|need|come from|belong to)$');
const short=new RegExp('^([a-z_][a-z0-9_]*) '+filePart+'$');
export function fileRequest(text:string){
  const query=text.replace(/\(\)/g,'').replace(/[?!]+$/,'').trim();
  const front=prefix.exec(query)??suffix.exec(query);
  const tail=front?null:short.exec(query);
  const type=front?.[1]??tail?.[2];
  const call=front?.[2]??tail?.[1];
  if(!type||!call||!(type in fileFilters)||(tail&&type==='file'))return;
  return {type:fileFilters[type],call};
}
