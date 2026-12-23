// Cosmetic token ranges only. The simulator owns the grammar and diagnostics.
type Tone = 'keyword' | 'string' | 'literal' | 'call' | 'type';
export function tokens(text: string) {
  const result: {from:number;to:number;tone:Tone}[] = [];
  if (text.length > 16384) return result;
  const lex = /"[^"\r\n]*"|\b(?:0[xX][0-9a-fA-F]+|\d+(?:[iu](?:8|16|32|64))?)\b|#?\b[A-Za-z_]\w*\b/g;
  for (const part of text.matchAll(lex)) {
    const word = part[0];
    const to = part.index + word.length;
    const tone = word.startsWith('"') ? 'string' :
      /^(?:import|from|as|using|use|let|mut|unsafe|static|extern|#include|print|uint|string|true|True|false|False|const|void|auto|var|bool|byte|ushort|unsigned|int|long|double|out|ref|if|and|with|is|not|new|return)$/.test(word) ? 'keyword' :
      /^(?:[0-9]|[A-Z][A-Z_0-9]+$|None$|null$)/.test(word) ? 'literal' :
      text[to] === '(' || text[to] === '!' ? 'call' :
      /^[A-Z]/.test(word) ? 'type' : null;
    if (tone) result.push({from:part.index,to,tone});
    if (result.length >= 500) break;
  }
  return result;
}
