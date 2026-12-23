import type { IncomingMessage, ServerResponse } from 'node:http';
import { brotliCompressSync, constants } from 'node:zlib';
import { securityHeaders } from '../../config/security-headers.ts';
import type { Asset } from './static-assets.ts';

const headers = { ...securityHeaders, 'Vary': 'Accept-Encoding', 'Cache-Control': 'no-store' };

// RFC 9110 §12.5.3. An omitted or empty field gets the original bytes.
// Explicit weights take precedence over "*". Respect an explicit refusal
// even in a repeated field. A malformed weight cannot opt in to compression.
export function encoding(field: string | undefined, smaller: boolean) {
  if (!field) return 'identity';
  const quality = new Map<string, number>();
  for (const part of field.split(',')) {
    const [name, weight, extra] = part.trim().toLowerCase().split(';');
    const key = name.trim();
    if (key !== 'br' && key !== 'identity' && key !== '*') continue;
    const match = weight?.trim().match(/^q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/);
    const q = weight === undefined ? 1 : match && extra === undefined ? Number(match[1]) : 0;
    quality.set(key, Math.min(q, quality.get(key) ?? 1));
  }
  const wildcard = quality.get('*');
  const br = quality.get('br') ?? wildcard ?? 0;
  const plain = quality.get('identity') ?? (wildcard === 0 ? 0 : 1);
  if (br > plain || (br === plain && br > 0 && smaller)) return 'br';
  return plain > 0 ? 'identity' : null;
}

// Only immutable build bytes enter the compressor. The request selects an
// existing representation. Never echo headers, URLs or user input into it.
export function staticResponses(assets: ReadonlyMap<string, Asset>) {
  const compressed = new Map<Asset, Buffer>();
  for (const asset of new Set(assets.values())) {
    compressed.set(asset, brotliCompressSync(asset.body, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
    }));
  }
  return (request: IncomingMessage, response: ServerResponse) => {
    const asset = assets.get(request.url ?? '');
    const packed = asset && compressed.get(asset);
    if (!asset || !packed) {
      response.writeHead(404, headers);
      response.end();
      return;
    }
    const choice = encoding(request.headers['accept-encoding'], packed.length < asset.body.length);
    if (!choice) {
      response.writeHead(406, headers);
      response.end();
      return;
    }
    const body = choice === 'br' ? packed : asset.body;
    if (choice === 'br') response.setHeader('Content-Encoding', 'br');
    response.writeHead(200, { ...headers, 'Content-Type': asset.type, 'Content-Length': body.length });
    response.end(request.method === 'HEAD' ? undefined : body);
  };
}
