import { describe, expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { createAtlas } from '../../src/domain/atlas.ts';
import { initialStudy } from '../../src/domain/learning.ts';
import { hashFor, parseHash } from '../../src/application/navigation.ts';

if (staticContentManifest.status !== 'ready') throw new Error('Invalid manifest.');
const atlas = createAtlas(staticContentManifest.manifest);

describe('shareable route contract', () => {
  it('round-trips every release ID without serializing any local fields', () => {
    const {context} = initialStudy(atlas);
    const privateData = { note: 'private-word', code: 'private-word', bookmark: true, filters: {type: 'private-word'} };
    for (const selectedId of atlas.indexed.keys()) {
      const url = hashFor(atlas, { ...context, selectedId, ...privateData });
      expect(url).not.toMatch(/private|filter|bookmark/);
      expect(parseHash(atlas, url)).toMatchObject({ok:true, value: {selectedId}});
    }
    expect(hashFor(atlas,{...context,selectedId:'unknown.id'})).toBe('');
  });
  it('bounds unsupported hash fields without echoing untrusted strings', () => {
    for (const query of ['code=invalid','step=1&step=2','view=matrix','view=layer.overview.code','step=01',
      'lesson=unknown','step=-2','step=16','step=0','workflow=unknown','step=%32','z'.repeat(700)]) {
      expect(parseHash(atlas,`#/explore/component.ntdll?${query}`).ok).toBe(false);
    }
    const result = parseHash(atlas,'#/explore/component.private-word');
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain('private-word');
  });
});
