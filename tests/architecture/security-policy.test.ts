import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, securityHeaders } from '../../config/security-headers';

const projectRoot = resolve(import.meta.dirname, '../..');

function directives(policy: string): Map<string, string[]> {
  const entries = policy.split(';').map((directive) => directive.trim().split(/\s+/));
  const names = entries.map(([name]) => name);
  expect(new Set(names).size).toBe(names.length);
  return new Map(entries.map(([name = '', ...sources]) => [name, sources]));
}

describe('static deployment security policy', () => {
  it('defines the exact restrictive execution and connection policy', () => {
    expect(Object.fromEntries(directives(contentSecurityPolicy))).toEqual({
      'base-uri': ["'none'"],
      'connect-src': ["'self'"],
      'default-src': ["'self'"],
      'font-src': ["'self'"],
      'form-action': ["'self'"],
      'frame-ancestors': ["'none'"],
      'img-src': ["'self'"],
      'object-src': ["'none'"],
      'script-src': ["'self'"],
      'style-src': ["'self'"],
      'worker-src': ["'none'"],
    });
    expect(contentSecurityPolicy).not.toMatch(/unsafe-|data:|blob:|https?:|\*/);
  });

  it('keeps the deployable header example synchronized with runtime preview headers', () => {
    const policyFile = readFileSync(resolve(projectRoot, 'public/security-headers.example'), 'utf8');
    const parsedHeaders = Object.fromEntries(
      policyFile
        .split(/\r?\n/)
        .filter((line) => line && !line.startsWith('#'))
        .map((line) => {
          const separator = line.indexOf(':');
          return [line.slice(0, separator), line.slice(separator + 1).trim()];
        }),
    );
    expect(parsedHeaders).toEqual(securityHeaders);
  });

  it('keeps the document free from inline runtime code', () => {
    const html = readFileSync(resolve(projectRoot, 'index.html'), 'utf8');
    expect(html).not.toMatch(/<script(?![^>]+src=)[^>]*>/i);
    expect(html).not.toMatch(/\son\w+\s*=/i);
    expect(html).not.toMatch(/<style[\s>]/i);
  });

  it('allows only the reviewed, exactly pinned dependency set', () => {
    const manifest = JSON.parse(readFileSync(resolve(projectRoot, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(manifest.dependencies).toEqual({
      '@codemirror/lang-cpp': '6.0.3',
      '@codemirror/state': '6.7.1',
      '@codemirror/view': '6.43.9',
      '@xyflow/react': '12.11.5',
      dexie: '4.4.5',
      react: '19.2.8',
      'react-dom': '19.2.8',
      zod: '4.5.4',
    });
    expect(manifest.devDependencies).toEqual({
      '@biomejs/biome': '2.5.11',
      '@eslint/js': '10.0.1',
      '@playwright/test': '1.62.1',
      '@types/node': '24.13.3',
      '@types/react': '19.2.18',
      '@types/react-dom': '19.2.5',
      '@vitejs/plugin-react': '6.1.1',
      '@vitest/coverage-v8': '4.1.11',
      'axe-core': '4.13.0',
      eslint: '10.9.1',
      typescript: '7.0.2',
      vite: '8.2.2',
      vitest: '4.1.11',
    });
    for (const version of Object.values({ ...manifest.dependencies, ...manifest.devDependencies })) {
      expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });
});
