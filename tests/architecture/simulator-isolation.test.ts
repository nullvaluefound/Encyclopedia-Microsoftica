import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { type ESTree, parseSync } from 'vite';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname,'../../src/domain/simulation');
const blocked = new Set([
  'globalThis','global','self','this','process','require','module','exports','importScripts','Deno','Bun',
  'eval','Function','constructor','prototype','__proto__','Reflect','Proxy','WebAssembly',
  'window','document','location','navigator','history','fetch','XMLHttpRequest','WebSocket',
  'EventSource','BroadcastChannel','postMessage','MessageChannel','Worker','SharedWorker',
  'caches','indexedDB','localStorage','sessionStorage','File','FileReader','Blob','URL','Image',
  'setTimeout','setInterval','queueMicrotask','requestAnimationFrame','performance','Date','crypto',
  'random','Intl','toLocaleString','localeCompare','console','parent','top','frames','opener',
]);
// A new call, global capability or runtime dependency requires explicit review.
// Names in strings (including teaching examples) are inert.
const localCalls = new Set(['scan','failure','position','byteLimit','readValues','recognize','place','readLab']);
const programCalls = new Set(['matchStatement','statement','formFor','readProgram','closed','beginFlow','advanceFlow']);
const flowCalls = new Set(['report','halt','beginJob','advanceJob','beginResource','advanceResource']);
const jobCalls = new Set(['jobDetails','jobStep','stopJob']);
// The experiment engines are independent entry points. Additional calls
// are scoped to the file that needs them. All other restrictions still apply.
const exercises = new Map([
  // The new lab transition accepts numeric literals from the recognizer.
  // Its fixed two-page array and five-byte string are the only input data.
  [join(root,'resources.ts'),{
    calls:new Set(['report','stop','Number']),
    members:new Set(['map','filter','every']),
    closure:['resources.ts'],
  }],
  [join(root,'cpu.ts'),{
    calls:new Set(['worker','note','take','order','snapshot']),
    members:new Set(['min','isInteger','entries','sort','shift','some','every','filter','map','indexOf','reduce']),
    closure:['cpu.ts'],
  }],
  [join(root,'virtual-pages.ts'),{
    calls:new Set(['committed','pageKind','queryPage','addresses','startPages','nextMemory','result','update','apply','action','Array','Error']),
    members:new Set(['filter','isSafeInteger','floor','from','fill','flatMap','splice','map','every','isInteger']),
    closure:['virtual-pages.ts'],
  }],
  [join(root,'read-race.ts'),{
    calls:new Set(['validRace','int','log','RangeError']),
    members:new Set(['isInteger','min','sort','emit']),
    closure:['read-race.ts'],
  }],
  [join(root,'window-loop.ts'),{
    calls:new Set(['scalePixel','surfaceText','step','take','send','finish','redraw']),
    members:new Set(['min','floor','isFinite','filter','toUpperCase']),
    closure:['flows.ts','jobs.ts','resources.ts','viewer-data.ts','window-loop.ts'],
  }],
]);
const methods = new Set([
  'slice','split','at','codePointAt','search','matchAll','includes','push','unshift','keys',
  'isArray','set','get','has','add','max','test','join','stringify',
]);

function audit(start: string, read = (name: string) => readFileSync(name, 'utf8')) {
  const violations: string[] = [];
  const visited = new Set<string>();
  function check(file: string) {
    if (visited.has(file)) return;
    visited.add(file);
    const parsed = parseSync(file, read(file));
    if (parsed.errors.length) violations.push('invalid source');
    const reject = (node: ESTree.Node) => violations.push(`${relative(root,file)}:${node.start} ${node.type}`);
    function inspect(node: ESTree.Node) {
      switch (node.type) {
        case 'ImportDeclaration':
        case 'ExportNamedDeclaration':
        case 'ExportAllDeclaration': {
          if (node.type === 'ImportDeclaration' ? node.importKind === 'type' : node.exportKind === 'type') return;
          const spec = node.source?.value;
          if (!spec) break;
          if (!/^\.\/(?:[\w-]+\/)*[\w-]+\.ts$/.test(spec)) return reject(node);
          check(resolve(dirname(file), spec));
          break;
        }
        case 'ImportExpression':
        case 'TSImportEqualsDeclaration':
        case 'TaggedTemplateExpression':
        case 'ThisExpression':
        case 'MetaProperty':
        case 'WithStatement':
          return reject(node);
        case 'Identifier':
          if (blocked.has(node.name)) reject(node);
          break;
        case 'NewExpression':
          if (node.callee.type !== 'Identifier' || !['Set','Map'].includes(node.callee.name)) reject(node);
          break;
        case 'CallExpression': {
          const {callee} = node;
          const extra=exercises.get(file);
          if(extra&&callee.type==='Identifier'&&extra.calls.has(callee.name))break;
          if(extra&&callee.type==='MemberExpression'&&!callee.computed&&callee.property.type==='Identifier'
            &&extra.members.has(callee.property.name))break;
          if (callee.type === 'Identifier' && localCalls.has(callee.name)) break;
          if (file === join(root,'program.ts') && callee.type === 'Identifier' && programCalls.has(callee.name)) break;
          if (file === join(root,'flows.ts') && callee.type === 'Identifier' && flowCalls.has(callee.name)) break;
          if (file === join(root,'jobs.ts') && callee.type === 'Identifier' && jobCalls.has(callee.name)) break;
          if (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier'
              && methods.has(callee.property.name)) break;
          reject(node);
          break;
        }
        case 'MemberExpression':
          if (node.computed && node.property.type === 'Literal' && typeof node.property.value === 'string') reject(node);
          break;
      }
      for (const item of Object.values(node)) {
        for (const child of Array.isArray(item) ? item : [item]) {
          if (child && typeof child === 'object' && typeof child.type === 'string') inspect(child);
        }
      }
    }
    inspect(parsed.program);
  }
  check(start);
  return { violations, visited: [...visited].map((path) => relative(root,path).split(sep).join('/')).sort() };
}

describe('simulation capability review', () => {
  it('checks the entire runtime import closure, including aliases and re-exports', () => {
    const result = audit(join(root,'engine.ts'));
    expect(result.violations).toEqual([]);
    expect(result.visited).toEqual(['engine.ts','recognizer.ts']);
    const program = audit(join(root,'program.ts'));
    expect(program.violations).toEqual([]);
    expect(program.visited).toEqual(['flows.ts','jobs.ts','program.ts','recognizer.ts','resources.ts','viewer-data.ts']);
    const inventory=new Set([...result.visited,...program.visited]);
    for(const [file,entry] of exercises){
      const run=audit(file);
      expect(run.violations,relative(root,file)).toEqual([]);
      expect(run.visited).toEqual(entry.closure);
      for(const name of run.visited)inventory.add(name);
    }
    expect(readdirSync(root).sort()).toEqual([...inventory].sort());
  });
  it('treats a type-only edge and teaching strings as data', () => {
    const fixture = "import type {X} from '../example.ts'; const text = 'new Function(); import(x)';";
    expect(audit(join(root,'example.ts'), () => fixture).violations).toEqual([]);
  });
  it.each([
    'const x = globalThis', 'const w = window', 'const f = fetch', 'const a = WebAssembly',
    'const C = new Worker(url)', 'x.constructor(y)', 'x[method](y)', 'new Date()',
    'Math.random()', 'new WebSocket(url)', 'document.body', 'const d = indexedDB',
    'const b = new Blob([])', 'setTimeout(callback, 0)', 'const s = require(name)',
    'const mod = import(name)', "import { read } from 'node:fs'", "import x from './native.node'",
    "export * from 'node:child_process'", "import runner from 'external'",
    'const e = globalThis["eval"]', 'const c = this', 'const m = import.meta',
    'const x = f\u0065tch', 'const b = new BroadcastChannel(name)', 'console.log(input)',
  ])('rejects an unsafe capability in a transitive fixture %s', (example) => {
    const file = join(root,'entry.ts');
    const inspect = audit(file, (path) => path === file ? "export * from './inner.ts'" : example);
    expect(inspect.violations.length).toBeGreaterThan(0);
    for(const target of [join(root,'jobs.ts'),join(root,'flows.ts'),...exercises.keys()]){
      expect(audit(target,()=>example).violations.length).toBeGreaterThan(0);
    }
  });
});
