import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';

const projectRoot = resolve(import.meta.dirname, '../..');
const sourceRoot = join(projectRoot, 'src');
const sourceExtensions = new Set(['.ts', '.tsx', '.mts', '.cts']);
const ignoredRootDirectories = new Set([
  '.agents',
  '.git',
  '.tmp',
  '.uv-cache',
  '_bmad',
  '_bmad-output',
  'dist',
  'dist-pages',
  'node_modules',
  'playwright-report',
  'test-results',
]);

function collectFiles(directory: string, omitProjectInfrastructure = false): string[] {
  const isProjectRoot = resolve(directory) === projectRoot;
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory() && omitProjectInfrastructure && isProjectRoot && ignoredRootDirectories.has(entry.name)) {
      return [];
    }
    const path = join(directory, entry.name);
    return entry.isDirectory() ? collectFiles(path, false) : [path];
  });
}

function sourceFiles(directory: string): string[] {
  return collectFiles(directory).filter((path) => sourceExtensions.has(extname(path)));
}

function normalized(path: string): string {
  return relative(projectRoot, path).split(sep).join('/');
}

function importSpecifiers(content: string): string[] {
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  return patterns.flatMap((pattern) => [...content.matchAll(pattern)].map((match) => match[1] ?? ''));
}

function targetLayer(importingFile: string, specifier: string): string | undefined {
  if (!specifier.startsWith('.')) return undefined;
  const target = resolve(dirname(importingFile), specifier);
  const fromSource = relative(sourceRoot, target).split(sep);
  return fromSource[0] === '..' ? 'outside-source' : fromSource[0];
}

const ambientCapabilityPattern =
  /^(?:globalThis|global|self|window|document|navigator|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|Worker|SharedWorker|WebSocket|EventSource|crypto|process|setTimeout|setInterval|requestAnimationFrame)$/;

// Windows component IDs and educational text can name the browser or OS.
// Inspect executable identifiers (including escapes and template expressions)
// and bracket access without treating a label as a host capability.
function usesAmbientCapability(file:string,content:string){
  const {program,errors}=parseSync(file,content);
  if(errors.length)throw new Error('Could not inspect '+normalized(file));
  function visit(value:unknown):boolean{
    if(!value||typeof value!=='object')return false;
    if(Array.isArray(value))return value.some(visit);
    const node=value as Record<string,unknown>;
    if(node.type==='Identifier'&&typeof node.name==='string'&&ambientCapabilityPattern.test(node.name))return true;
    if(node.type==='MemberExpression'&&node.computed){
      const key=node.property as {type:string;value?:unknown};
      if(key.type==='Literal'&&typeof key.value==='string'&&ambientCapabilityPattern.test(key.value))return true;
    }
    return Object.values(node).some(visit);
  }
  return visit(program);
}

function layerViolations(layer: 'domain' | 'application', file: string, content: string): string[] {
  const allowedRelativeLayers = layer === 'domain' ? new Set(['domain']) : new Set(['application', 'domain']);
  const allowedPackages = new Set(['zod']);
  const importViolations = importSpecifiers(content).filter((specifier) => {
    const relativeLayer = targetLayer(file, specifier);
    return relativeLayer ? !allowedRelativeLayers.has(relativeLayer) : !allowedPackages.has(specifier);
  });
  const ambientViolations = usesAmbientCapability(file,content) ? ['ambient-capability'] : [];
  return [...importViolations, ...ambientViolations];
}

function backendSurfaceViolation(path: string, content: string): boolean {
  const segments = normalized(path).split('/').map((segment) => segment.replace(/\.(?:d\.)?[cm]?tsx?$/, ''));
  const forbiddenNames = new Set(['api', 'backend', 'server', 'servers', 'service-worker', 'worker', 'workers']);
  return (
    segments.some((segment) => forbiddenNames.has(segment)) ||
    /(?:from\s+|import\s*\(\s*)['"]node:(?:http|https|net|tls)['"]/.test(content) ||
    /\bcreateServer\s*\(/.test(content)
  );
}

describe('ports-and-adapters boundaries', () => {
  it('keeps domain and application layers inward-facing and capability-free', () => {
    const violations = (['domain', 'application'] as const).flatMap((layer) =>
      sourceFiles(join(sourceRoot, layer)).flatMap((path) => {
        const issues = layerViolations(layer, path, readFileSync(path, 'utf8'));
        return issues.map((issue) => `${normalized(path)}: ${issue}`);
      }),
    );
    expect(violations).toEqual([]);
  });

  it('rejects nested outward imports, including dynamic imports', () => {
    const nestedDomainFile = join(sourceRoot, 'domain', 'deep', 'nested', 'record.ts');
    expect(layerViolations('domain', nestedDomainFile, "export { Panel } from '../../../ui/Panel';")).not.toEqual([]);
    expect(layerViolations('application', join(sourceRoot, 'application', 'deep', 'use-case.ts'), "import('../../adapters/db');")).not.toEqual([]);
  });

  it('rejects ambient browser and platform capabilities in pure layers', () => {
    const file = join(sourceRoot, 'domain', 'record.ts');
    expect(layerViolations('domain', file, 'const id = crypto.randomUUID();')).not.toEqual([]);
    expect(layerViolations('application', file, "fetch('/api');")).not.toEqual([]);
    for(const source of ['window.name', 'globalThis["fetch"]', 'const fn = doc\\u0075ment;', 'self.localStorage',
        `const text = \`status \${navigator.onLine}\``, 'context["process"]', 'global["set" + "Timeout"]']){
      expect(layerViolations('domain', file, source),source).toContain('ambient-capability');
    }
    expect(layerViolations('domain', file, "const label = 'new-window'; // window ID")).toEqual([]);
  });

  it('contains no backend or service-worker surface in application source', () => {
    const violations = sourceFiles(sourceRoot).flatMap((path) =>
      backendSurfaceViolation(path, readFileSync(path, 'utf8')) ? [normalized(path)] : [],
    );
    expect(violations).toEqual([]);
  });

  it('detects backend-shaped filenames and Node server capabilities', () => {
    expect(backendSurfaceViolation(join(sourceRoot, 'adapters', 'server.ts'), 'export const value = 1;')).toBe(true);
    expect(backendSurfaceViolation(join(sourceRoot, 'adapters', 'transport.ts'), "import { createServer } from 'node:http';")).toBe(true);
  });

  it('contains no string evaluation or worker execution capability', () => {
    const forbiddenRuntime = /\beval\s*\(|\b(?:new\s+)?Function\s*\(|\b(?:new\s+)?(?:Worker|SharedWorker)\s*\(|serviceWorker\s*\.\s*register\s*\(/;
    const violations = sourceFiles(sourceRoot).flatMap((path) =>
      forbiddenRuntime.test(readFileSync(path, 'utf8')) ? [normalized(path)] : [],
    );
    expect(violations).toEqual([]);
  });

  it('scans every TypeScript module extension without hiding nested source directories', () => {
    expect(sourceExtensions).toEqual(new Set(['.ts', '.tsx', '.mts', '.cts']));
    expect(ignoredRootDirectories.has('server')).toBe(false);
    expect(basename(sourceRoot)).toBe('src');
  });
});
