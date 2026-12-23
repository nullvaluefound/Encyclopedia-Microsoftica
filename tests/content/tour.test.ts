import {it,expect} from 'vitest';
import {parseCues} from '../../scripts/release/start.ts';

it('links chapters to narrated cue times, including minute rollover and multi-line captions',()=>{
  expect(parseCues('WEBVTT\r\n\r\n00:00:59.750 --> 00:01:02.550\r\nLook up\r\nthe result.\r\n\r\n00:01:02.550 --> 00:01:07.430\r\nTry the second case.')).toEqual([
    {start:59.75,stop:62.55,caption:'Look up the result.'},
    {start:62.55,stop:67.43,caption:'Try the second case.'},
  ]);
});

it.each([
  '00:00:00.000 --> 00:00:00.000\nNothing',
  '00:00:01.000 --> 00:00:00.000\nReversed',
  '00:00:60.000 --> 00:01:01.000\nBad time',
  '00:02.000 --> 00:03.000\nUnknown format',
  '00:00:00.000 --> 00:00:02.000\n',
  '00:00:00.000 --> 00:00:03.000\nFirst\n\n00:00:02.000 --> 00:00:06.000\nOverlap',
])('fails a release guide with bad timing or missing text %s',bad=>{
  expect(()=>parseCues('WEBVTT\n\n'+bad)).toThrow();
});
