import type { Fragment } from './comparison.ts';
import type { Language } from '../domain/simulation/recognizer.ts';
import type { GuideField } from './code-guide.ts';

type Cue={name:string;match:RegExp;note:string};
export type SyntaxCue=GuideField & {note:string};
const rule=(match:RegExp,name:string,note:string):Cue=>({match,name,note});

// These cues explain already recognized examples. They do not extend the
// accepted language or assign meaning to arbitrary input.
const rules:Record<Language,Cue[]>={
  c:[
    rule(/->/,'Member access','The arrow accesses a member through a pointer. Parentheses after a method name supply its arguments. A field access simply reads the field here.'),
    rule(/(?<!&)&(?=\s*[A-Za-z_])/,'Address','The ampersand takes the address of a variable here. Check the parameter list to see whether the function reads that storage, fills it or does both.'),
    rule(/\bsizeof\b/,'Size in bytes','The sizeof operator gives the size of its operand in bytes. A buffer size in bytes can differ from its number of elements.'),
    rule(/\bnullptr\b|\bNULL\b/,'Null pointer','This marks an absent pointer in the example. Which arguments can be omitted depends on the particular function.'),
    rule(/\bL(?=")/,'Wide literal','The L before a string literal gives it wide characters. Windows APIs with a W suffix typically take wide strings.'),
    rule(/\bauto\b/,'Inferred type','In this C++ declaration auto lets the compiler infer the variable’s type from the expression on the right.'),
    rule(/\b[A-Za-z_]\w*(?=\s*=\s*[^=])/,'Initialization','The name on the left receives the expression on the right. Look just before the name for the declared type.'),
  ],
  csharp:[
    rule(/\bout\b/,'Output argument','The method assigns an out argument before it returns normally. Check the method’s status to learn whether that output is useful.'),
    rule(/\bref\b/,'Reference','A ref argument starts with a value supplied by the caller. The method can also change that variable.'),
    rule(/\bDllImport\b/,'Native binding','This attribute identifies the native library for the declaration. The later call uses the managed declaration to reach that function.'),
    rule(/\bIntPtr\b/,'Pointer-sized value','IntPtr stores a value the size of a pointer. IntPtr.Zero is the zero value of this type.'),
    rule(/\bvar\b/,'Inferred type','The compiler determines the local variable’s type from its initializer. The type stays fixed after that.'),
    rule(/\bNative\b/,'Prepared binding','Native is a prepared type in this example. Its methods stand in for the declarations and conversions needed at the Windows API boundary.'),
    rule(/\b[A-Za-z_]\w*(?=\s*\.\s*[A-Za-z_]\w*\s*\()/,'Member access','The dot selects a member of the object or type on its left. The parentheses after the method name contain the arguments for this call.'),
    rule(/\b[A-Za-z_]\w*(?=\s*=\s*[^=])/,'Assignment','The name on the left receives the value of the expression on the right. Read any later uses of the same name to follow the result.'),
  ],
  python:[
    rule(/\bct\s*\.\s*byref\b/,'By reference','Here ct stands for ctypes. byref supplies a pointer to a typed Python object. Inspect the parameter directions to see what can change.'),
    rule(/\bct\s*\.\s*WinDLL\b/,'Library binding','Here ct stands for ctypes. The example selects a Windows library, prepares the function signature and uses a local name for the call.'),
    rule(/\bNone\b/,'Missing value','None is Python’s singleton for an absent value. A ctypes pointer parameter can accept it as a null pointer when the API permits one.'),
    rule(/\b[A-Za-z_]\w*\s*\[/,'Selection','The square bracket after this name starts a selection. Inspect the value inside the brackets to see which entry the example uses.'),
    rule(/\bif\b/,'Condition','The indented action or the rest of this line runs only if the test succeeds. Read the function’s return convention before interpreting this test.'),
    rule(/\b[A-Za-z_]\w*(?=\s*\.)/,'Attribute','The dot looks up a name on the object or module to its left. A callable attribute can take arguments in parentheses.'),
    rule(/\b[A-Za-z_]\w*(?=\s*=\s*[^=])/,'Assignment','Python evaluates the expression on the right and binds this name to its value. Follow later uses of the name to track it through the example.'),
  ],
  rust:[
    rule(/\bunsafe\b/,'Unsafe block','This block permits operations with obligations the compiler cannot check. The example assumes its binding and buffers satisfy the documented requirements.'),
    rule(/\?/,'Error propagation','The question mark unwraps a successful result here. An error returns early from the surrounding function.'),
    rule(/&\s*mut\b/,'Mutable borrow','A mutable reference lets the call change the borrowed value. The caller retains ownership.'),
    rule(/(?<!&)&(?!&)/,'Borrow','The ampersand creates a reference here. This lets the call use a value without taking ownership of that value.'),
    rule(/\b\d+u32\b/,'Unsigned literal','The u32 suffix gives this integer literal an unsigned 32-bit type.'),
    rule(/\blet\b/,'Binding','A let statement binds a name or a pattern to a value. The name can be used later in the same scope.'),
  ],
  powershell:[
    rule(/\[\s*ref\s*\]/i,'Reference','A [ref] argument lets the method refer to the caller’s variable, so the caller can observe an output after the call.'),
    rule(/::/,'Static member','The double colon selects a static member on the type in square brackets. A method call supplies its arguments in parentheses.'),
    rule(/\$\w+\s*\[/,'Selection','Square brackets after this variable open an index expression. The index selects an entry from the collection.'),
    rule(/\$\w+(?=\s*\.)/,'Member','The dot selects a member of this object. A property can provide a value without a separate method call.'),
    rule(/\$\w+/,'Variable','A dollar sign introduces a variable. Follow the same name in the expressions below to see how the example uses it.'),
  ],
};

export function syntaxCues({example,text}:Fragment):SyntaxCue[] {
  return languageCues(example.language,text);
}

export function languageCues(language:Language,text:string):SyntaxCue[] {
  // Replace literal contents without moving offsets. Keep quote positions so
  // prefixes and tokens can be distinguished even in a multi-line draft.
  const body=text.replace(/"[^"\r\n]*"/g,s=>'"'+' '.repeat(s.length-2)+'"');
  const active:SyntaxCue[]=[];
  for(const rule of rules[language]){
    const hit=rule.match.exec(body);
    if(!hit||hit[0].length>50||/[\n\r]/.test(hit[0]))continue;
    const start=hit.index,end=start+hit[0].length;
    if(active.some(item=>item.code===hit[0] || (item.range.start<end&&item.range.end>start)))continue;
    const line=text.slice(0,start).split(/\r\n?|\n/);
    const range={start,end,line:line.length,column:(line.at(-1)?.length??0)+1};
    active.push({name:rule.name,note:rule.note,code:text.slice(start,end),range});
    if(active.length===4)break;
  }
  return active;
}

export function syntaxFragment(fragment:Fragment,cue:SyntaxCue):Fragment {
  return {...fragment,marks:[{...cue.range,role:'syntax'},...fragment.marks]};
}
