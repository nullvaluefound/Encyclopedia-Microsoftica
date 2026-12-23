import type { Component } from '../../domain/atlas.ts';
import type { Glyph } from './Icon';

export const layerLabels: Record<Component['layer'], [string, Glyph]> = {
  'user-mode': ['User mode','user'], 'native-api': ['Native API','cube'],
  'trust-boundary': ['Boundary','shield'], 'kernel-services': ['Kernel','chip'],
  'io-stack': ['I/O stack','drive'], completion: ['Return','check'],
  hardware:['Hardware','chip'],platform:['Platform','layers'],services:['Services','settings'],infrastructure:['Infrastructure','network'],
};

export const tabsLabel = { architecture: 'Map', context: 'Dossier', trace: 'Trace', simulation: 'Simulator' };

export const symbols: Record<Component['componentType'], Glyph> = {
  application:'pc', api:'code', library:'cube', boundary:'shield', 'kernel-service':'chip',
  request:'note', driver:'drive', 'device-stack':'layers', result:'check', service:'settings',
  runtime:'terminal', resource:'folder', hardware:'chip', protocol:'network', framework:'blocks',
  format:'note', subsystem:'layers', firmware:'chip', object:'cube', architecture:'layers',
  provider:'storage', interface:'dialog',
};

// Use for regular count nouns in short labels and summaries.
export const counted=(n:number,word:string)=>n+' '+word+(n===1?'':'s');
