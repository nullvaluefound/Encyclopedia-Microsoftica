import { describe, expect, it } from 'vitest';
import { recognize } from '../../src/domain/simulation/recognizer.ts';

describe('recognition near the size limit', () => {
  it('locates the first bad token after sparse content, including Windows line endings', () => {
    for (const [breaks, count] of [['\n', 15200], ['\r\n', 7600], ['\r', 15200]] as const) {
      const text = breaks.repeat(count) + ' x'.repeat(500);
      expect(recognize('c', text)).toMatchObject({ok: false, error: {
        code: 'SYNTAX', start: 15201, end: 15202, line: count + 1, column: 2,
      }});
    }
  });

  it('measures UTF-8 size before scanning or rendering unsupported tokens', () => {
    for (const [text, start] of [['💡'.repeat(4097), 8192], [`${' '.repeat(16383)}é`, 16383]] as const) {
      expect(recognize('c', text)).toMatchObject({ok: false, error: {code: 'SIZE', start}});
    }
  });
});
