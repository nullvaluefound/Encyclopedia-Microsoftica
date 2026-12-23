import type { Lab } from '../content/catalog-schema.ts';
import type { ContentManifest } from '../content/schemas.ts';

export type Language = ContentManifest['records']['languageExamples'][number]['language'];
export type Range = { start: number; end: number; line: number; column: number };
export type Mapping = 'call' | 'path' | 'read' | 'share' | 'disposition';
export type Diagnostic = Range & { code: string; message: string; action: string };
export type SimulationIR = {
  schemaVersion: 1;
  operation: 'file.open';
  path: string;
  access: 'read';
  share: 'read' | 'none';
  disposition: 'OPEN_EXISTING';
  locality: 'local';
  completion: 'synchronous';
};
export type Recognition =
  | { ok: false; error: Diagnostic }
  | { ok: true; value: SimulationIR; ranges: Record<Mapping, Range> };

type Token = Range & { value: string };
type Failure = Extract<Recognition, { ok: false }>;
const maxBytes = 16 * 1024;

// These closed token patterns form the whole grammar. No text is interpreted,
// loaded, interpolated into patterns or delegated to a language runtime.
const patterns: Record<Language, string> = {
  c: `#include <windows.h>

HANDLE file = CreateFileW(
    L@path, @read, @share,
    NULL, OPEN_EXISTING,
    FILE_ATTRIBUTE_NORMAL, NULL
);`,
  csharp: `using System;
using System.Runtime.InteropServices;

[DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
static extern IntPtr CreateFileW(string path, uint access, uint share,
    IntPtr security, uint disposition, uint flags, IntPtr template);

IntPtr file = CreateFileW(
    path: @path, access: @read, share: @share,
    security: IntPtr.Zero, disposition: 3,
    flags: 128, template: IntPtr.Zero
);`,
  rust: `use windows_sys::Win32::Storage::FileSystem::{
    CreateFileW, FILE_ATTRIBUTE_NORMAL, FILE_SHARE_READ, OPEN_EXISTING
};
use windows_sys::Win32::Foundation::GENERIC_READ;
use windows_sys::core::w;
use std::ptr::{null, null_mut};

let file = unsafe {
    CreateFileW(
        w!(@path), @read, @share,
        null(), OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL, null_mut()
    )
};`,
  python: `import ctypes as ct
from ctypes import wintypes as wt

open_file = ct.WinDLL("kernel32", use_last_error=True).CreateFileW
open_file.argtypes = [wt.LPCWSTR, wt.DWORD, wt.DWORD,
                      wt.LPVOID, wt.DWORD, wt.DWORD, wt.HANDLE]
open_file.restype = wt.HANDLE
path = @path
file = open_file(path, @read, @share, None, 3, 128, None)
print(file)`,
  powershell: `$path = @path
$access = @read
$share = @share
$file = [Atlas.Native]::CreateFileW(
    $path, $access, $share, [IntPtr]::Zero,
    3, 128, [IntPtr]::Zero
)`,
};
const pathPattern = /^"C:\/Atlas\/[A-Za-z][A-Za-z0-9_-]{0,39}\.txt"$/;
const reset = 'Restore the example, then edit only the file name, read argument or sharing.';
const position = (text: string, start: number, end = start + 1): Range => {
  const lines = text.slice(0, start).split(/\r\n?|\n/);
  return { start, end, line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 };
};
function failure(at: Range, code: string, message: string, action = reset): Failure {
  const { start, end, line, column } = at;
  return { ok: false, error: { start, end, line, column, code, message, action } };
}

export function byteLimit(text: string, maximum = maxBytes): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const point = text.codePointAt(i) ?? 0;
    bytes += point <= 127 ? 1 : point <= 2047 ? 2 : point <= 65535 ? 3 : 4;
    if (bytes > maximum) return i;
    if (point > 65535) i++;
  }
  return text.length;
}

export function scan(text: string): Token[] | Failure {
  const limit = byteLimit(text);
  if (limit < text.length) return failure(position(text, limit), 'SIZE', 'Input exceeds 16 KiB.', 'Shorten the example to at most 16 KiB.');
  const ambiguous = text.search(/[^ -~\r\n\t]/);
  if (ambiguous >= 0) return failure(position(text, ambiguous), 'CHARACTER', 'Ambiguous character or control code.', 'Use plain ASCII text.');
  const tokens: Token[] = [];
  let depth = 0;
  let line = 1;
  let lineStart = 0;
  let cursor = 0;
  for (const match of text.matchAll(/"[^"\n\r]*"|@[a-z]+|[A-Za-z_][A-Za-z_0-9]*|[0-9][A-Za-z_0-9]*|\S/g)) {
    const value = match[0];
    while (cursor < match.index) {
      const gap = text[cursor++];
      if (gap === '\n' || gap === '\r' && text[cursor] !== '\n') {
        line++;
        lineStart = cursor;
      }
    }
    cursor = match.index + value.length;
    const at = { start: match.index, end: cursor, line, column: match.index - lineStart + 1 };
    if (value === '"') return failure(at, 'STRING', 'String has no closing quote.', 'Use double quotes on one line.');
    if (value.length > 128) return failure(at, 'LITERAL', 'Literal or identifier exceeds 128 characters.');
    if (tokens.length >= 500) return failure(at, 'TOKENS', 'More than 500 tokens.');
    if ('([{'.includes(value) && ++depth > 16) return failure(at, 'DEPTH', 'More than 16 nested delimiters.');
    if (')]}'.includes(value) && --depth < 0) return failure(at, 'DELIMITER', 'Unexpected closing delimiter.');
    tokens.push({ ...at, value });
  }
  return tokens.length ? tokens : failure(position(text, 0, 0), 'EMPTY', 'The example is empty.');
}

export function readValues(language: Language) {
  const symbolic = language === 'c' || language === 'rust';
  const read = ['2147483648'];
  if (language !== 'powershell') read.unshift('0x80000000');
  if (symbolic) read.unshift('GENERIC_READ');
  return { read, share: symbolic ? ['FILE_SHARE_READ', '1', '0'] : ['1', '0'] };
}
const compiled = new Map<Language, Token[]>();
for (const key of Object.keys(patterns) as Language[]) {
  const grammar = scan(patterns[key]);
  if (Array.isArray(grammar)) compiled.set(key, grammar);
}

export function recognize(language: Language, text: string): Recognition {
  const tokens = scan(text);
  if (!Array.isArray(tokens)) return tokens;
  const grammar = compiled.get(language);
  if (!grammar) return failure(position(text, 0), 'LANGUAGE', 'The selected language is unavailable.');
  const allowed = readValues(language);
  const ranges: Partial<Record<Mapping, Range>> = {};
  const keys = new Set<string>();
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (!token) continue;
    const { value } = token;
    if (language === 'csharp' && tokens[index+1]?.value === ':' && keys.has(value)) {
      return failure(token, 'DUPLICATE', 'A named argument was supplied more than once.');
    }
    if (language === 'csharp' && tokens[index+1]?.value === ':') keys.add(value);
  }
  for (let index = 0; index < Math.max(tokens.length, grammar.length); index++) {
    const actual = tokens[index];
    const expected = grammar[index];
    if (!actual) return failure(position(text, text.length, text.length), 'INCOMPLETE', 'The example ends before the reviewed form.');
    if (!expected) return failure(actual, 'EXTRA', 'Additional statements are outside this example.');
    const { value, ...at } = actual;
    const previous = grammar[index-1];
    const prior = tokens[index-1];
    // Whitespace is significant inside a type operator or literal prefix,
    // on a preprocessing line and before a Python top-level statement.
    if (previous && prior) {
      const contiguous = language === 'c' && (previous.value === 'L'
        || expected.line === 1 && ['<', 'windows', '.', 'h'].includes(previous.value))
        || language === 'powershell' && previous.value === '$'
        || (language === 'rust' || language === 'powershell') && previous.value === ':' && expected.value === ':';
      if (contiguous && prior.end !== actual.start) return failure(actual, 'LAYOUT', 'This token must touch its prefix.');
      if (language === 'c' && (expected.line === 1 && prior.line !== actual.line
        || previous.line === 1 && expected.line > 1 && prior.line === actual.line)) {
        return failure(actual, 'LAYOUT', 'Keep the include directive on its own line.');
      }
    }
    if (language === 'python' && expected.column === 1 && actual.column !== 1) {
      return failure(actual, 'LAYOUT', 'Start top-level statements in the first column.');
    }
    if ((language === 'python' || language === 'powershell') &&
        expected.line - (grammar[index-1]?.line ?? expected.line) !== actual.line - (tokens[index-1]?.line ?? actual.line)) {
      return failure(actual, 'LAYOUT', 'This subset keeps the statement line breaks.');
    }
    switch (expected.value) {
      case '@path':
        if (!pathPattern.test(value) || /^"C:\/Atlas\/(?:con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(value)) {
          return failure(actual, 'PATH', 'Use the modeled local folder and a simple text-file name.', 'Try "C:/Atlas/report.txt". Use 1–40 letters, digits, underscores or hyphens starting with a letter. Avoid device names.');
        }
        ranges.path = at;
        break;
      case '@read':
        if (!allowed.read.includes(value)) return failure(actual, 'ACCESS', 'Only the reviewed read request is modeled.', `Use ${allowed.read.join(' or ')}.`);
        ranges.read = at;
        break;
      case '@share':
        if (!allowed.share.includes(value)) return failure(actual, 'SHARE', 'Unsupported sharing mode.', `Use ${allowed.share.join(' or ')}.`);
        ranges.share = at;
        break;
      default:
        if (value !== expected.value) return failure(actual, 'SYNTAX', 'Unexpected statement, call or argument.', `Expected ${expected.value}. ${reset}`);
        if (value === 'CreateFileW' || language === 'python' && value === 'open_file' && tokens[index+1]?.value === '(') ranges.call = at;
        if (value === 'OPEN_EXISTING' || value === '3') ranges.disposition = at;
    }
  }
  const { call, path, read, share, disposition } = ranges;
  if (!call || !path || !read || !share || !disposition) return failure(position(text, 0), 'MAPPING', 'Incomplete language mapping.');
  const value: SimulationIR = {
    schemaVersion: 1, operation: 'file.open', path: text.slice(path.start + 1, path.end - 1),
    access: 'read', share: text.slice(share.start, share.end) === '0' ? 'none' : 'read',
    disposition: 'OPEN_EXISTING', locality: 'local', completion: 'synchronous',
  };
  return { ok: true, value, ranges: { call, path, read, share, disposition } };
}

// Change just the recognized argument, retaining formatting, line endings
// and equivalent spellings everywhere else. Recheck the complete fragment
// so a growing edit can never cross the byte budget or change the grammar.
export function withSharing(language: Language, draft: string, share: SimulationIR['share']) {
  const parsed = recognize(language, draft);
  if (!parsed.ok) return;
  if (parsed.value.share === share) return draft;
  const { start, end } = parsed.ranges.share;
  const replacement = share === 'none' ? '0' : readValues(language).share[0];
  const text = draft.slice(0,start) + replacement + draft.slice(end);
  const check = recognize(language,text);
  if (check.ok && check.value.share === share) return text;
}

export function mappedText(language: Language, reviewed: string, value: SimulationIR): string | undefined {
  const parsed = recognize(language, reviewed);
  if (!parsed.ok) return;
  const { path, share } = parsed.ranges;
  const sharing = value.share === 'none' ? '0' : readValues(language).share[0];
  const text = reviewed.slice(0, path.start) + '"' + value.path + '"' + reviewed.slice(path.end, share.start)
    + sharing + reviewed.slice(share.end);
  const checked = recognize(language, text);
  return checked.ok && JSON.stringify(checked.value) === JSON.stringify(value) ? text : undefined;
}

export function examplesAgree(examples: ContentManifest['examples'], entries: ContentManifest['records']['languageExamples']): boolean {
  const reference = new Set<string>();
  if (Object.keys(examples).length !== entries.length) return false;
  for (const item of entries) {
    const parsed = recognize(item.language, examples[item.id] ?? '');
    if (!parsed.ok || parsed.value.share !== 'read') return false;
    reference.add(JSON.stringify(parsed.value));
  }
  return reference.size === 1;
}

// A reviewed fragment permits one named choice or one or two bounded
// decimal literals separated by fixed text. No part has a host binding.
export const renderLab = (lab:Lab, language:Language, input:number|string,factor?:string) => {
  const value=typeof input==='string'?input:lab.options[input]?.value??'';
  const template=lab.templates[language];
  const calc=lab.calculation;
  const [before='',after='']=template.split('@value');
  const tail=calc&&'factor'in calc?after.split('@factor').join(factor??''+calc.factor.initial):after;
  return before+value+tail;
};

export function withInput(lab:Lab, language:Language, draft:string, argument:string,part:'argument'|'factor'='argument') {
  const original = readLab(lab,language,draft);
  if (!original.ok) return;
  const target=part==='argument'?original.range:original.factor;
  if(!target)return;
  const { start, end } = target;
  const text = draft.slice(0,start) + argument + draft.slice(end);
  const check = readLab(lab,language,text);
  if (check.ok && (part==='argument'?check.ir.argument:check.ir.factor) === argument) return text;
}

export type LabReading = Failure | {
  ok:true; index:number; range:Range; call:Range; factor?:Range;
  ir:{schemaVersion:1;operation:string;argument:string;factor?:never}|
     {schemaVersion:2;operation:string;argument:string;factor:string};
};
export function readLab(lab:Lab, language:Language, text:string):LabReading {
  const tokens = scan(text);
  if (!Array.isArray(tokens)) return tokens;
  const template = lab.templates[language];
  if (!template) return failure(position(text,0), 'LANGUAGE', 'This example is unavailable.');
  const [prefix='',suffix=''] = template.split('@value');
  const normalized = text.split('\r\n').join('\n');
  let at = 0;
  while(at<prefix.length && normalized[at]===prefix[at]) at++;
  const place = (n:number) => {
    let offset=0;
    for(let i=0;i<n && offset<text.length;i++,offset++) {
      if(text[offset]==='\r' && text[offset+1]==='\n') offset++;
    }
    return offset;
  };
  const start = place(at);
  const form = 'Keep the surrounding code and spacing as shown. Inputs can help with a single editable value.';
  if (at!==prefix.length) return failure(position(text,start,start<text.length ? start+1 : start),
    'FORM','Keep the setup and function name as shown.',form);
  // Match an entire identifier. Prefer an invocation to an import,
  // qualifier or constant and the use site to a preceding declaration.
  let member:Range|undefined;
  let invocation:Range|undefined;
  for(let i=0;i<tokens.length;i++){
    const token=tokens[i];
    if(!token || (token.value!==lab.call && token.value!=='get_'+lab.call))continue;
    const {start,end,line,column}=token;
    member={start,end,line,column};
    if(tokens[i+1]?.value==='(')invocation=member;
  }
  const call=invocation??member;
  if(!call)return failure(position(text,0),'FORM','The modeled operation is missing.',form);
  if(lab.calculation) {
    const calc=lab.calculation;
    const {min,max}=calc;
    let n=at;
    while(n<normalized.length && /[0-9]/.test(normalized[n] ?? ''))n++;
    if(n===at&&/[ \t]/.test(normalized[n]??'')) {
      return failure(position(text,start,start+1),'ARGUMENT','Extra spacing before the editable value.',
        'Start the '+lab.parameter+' here. Use a whole number from '+min+' to '+max+'.');
    }
    const value=normalized.slice(at,n);
    const end=place(n);
    if(!/^(0|[1-9][0-9]{0,7})$/.test(value) || +value<min || +value>max) {
      return failure(position(text,start,end>start?end:start<text.length?start+1:start),
        'ARGUMENT','The '+lab.parameter+' must be a whole number from '+min+' to '+max+'.',
        'Use decimal digits with no sign or leading zeroes.');
    }
    let expected=suffix;
    let second:{value:string;range:Range}|undefined;
    if('factor'in calc) {
      const [middle='',after='']=suffix.split('@factor');
      let i=0;
      while(i<middle.length && normalized[n+i]===middle[i])i++;
      if(!middle.length||i!==middle.length){
        const p=place(n+i);
        return failure(position(text,p,p<text.length?p+1:p),'FORM','Keep the text between editable numbers unchanged.',form);
      }
      n+=i;
      const cursor=n;
      while(n<normalized.length && /[0-9]/.test(normalized[n]??''))n++;
      const literal=normalized.slice(cursor,n);
      const a=place(cursor),b=place(n);
      if(n===cursor&&/[ \t]/.test(normalized[n]??'')){
        return failure(position(text,a,a+1),'ARGUMENT','Extra spacing before the second value.',
          'Start the '+calc.factor.name+' here. Use a whole number from '+calc.factor.min+' to '+calc.factor.max+'.');
      }
      if(!/^(0|[1-9][0-9]{0,7})$/.test(literal)||+literal<calc.factor.min||+literal>calc.factor.max){
        return failure(position(text,a,b>a?b:a<text.length?a+1:a),'ARGUMENT',
          'Enter '+calc.factor.name+' from '+calc.factor.min+' to '+calc.factor.max+'.',
          'Use a whole decimal number without a sign or leading zeroes.');
      }
      second={value:literal,range:position(text,a,b)};
      expected=after;
    }
    const tail=normalized.slice(n);
    if(tail!==expected && tail!==expected+'\n') {
      let mismatch=0;
      while(mismatch<tail.length && tail[mismatch]===expected[mismatch])mismatch++;
      const p=place(n+mismatch);
      return failure(position(text,p,p<text.length?p+1:p),'FORM','Unexpected text after the editable value.',form);
    }
    let index=-1;
    for(let i=0;i<lab.options.length;i++)if(lab.options[i]?.value===value)index=i;
    if(second)return {ok:true,index,call,range:position(text,start,end),factor:second.range,
      ir:{schemaVersion:2,operation:lab.call,argument:value,factor:second.value}};
    return {ok:true,index,call,range:position(text,start,end),ir:{schemaVersion:1,operation:lab.call,argument:value}};
  }
  const choices:string[] = [];
  if(/[ \t]/.test(normalized[at]??'')){
    return failure(position(text,start,start+1),'ARGUMENT','Extra spacing before the editable value.',form);
  }
  let end = at;
  for(let index=0;index<lab.options.length;index++){
    const choice = lab.options[index];
    if(!choice) continue;
    const value = choice.value;
    choices.push(value);
    if(normalized.slice(at,at+value.length)!==value) continue;
    if(normalized.slice(at+value.length)===suffix || normalized.slice(at+value.length)===suffix+'\n'){
      return {ok:true,index,call,range:position(text,start,start+value.length),
        ir:{schemaVersion:1,operation:lab.call,argument:value}};
    }
    let point=at+value.length;
    while(point<normalized.length && normalized[point]===suffix[point-at-value.length])point++;
    end=Math.max(end,point);
  }
  if(end>at && normalized.slice(-suffix.length)!==suffix) {
    const offset=place(end);
    return failure(position(text,offset,offset<text.length ? offset+1 : offset),'FORM','Unexpected text after the editable value.',form);
  }
  return failure(position(text,start,start<text.length ? start+1 : start),'ARGUMENT',
    'This lesson models a finite set of values for '+lab.parameter+'.','Use '+choices.join(' or ')+'.');
}
