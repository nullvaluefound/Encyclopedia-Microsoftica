import {describe,expect,it} from 'vitest';
import { windowsCatalog } from '../../src/adapters/content/windows.ts';
import { CatalogSchema } from '../../src/domain/content/catalog-schema.ts';
import { chart, inspection, interval, landmarks } from '../../src/domain/measurement.ts';

const labs=CatalogSchema.parse(windowsCatalog).chapters.map(item=>item.lab);
const calculations=labs.flatMap(lab=>lab.calculation?[lab.calculation]:[]);
describe('Range inspection geometry',()=>{
  it('includes both boundaries, the marked inputs and their neighbors for each model',()=>{
    for(const calc of calculations){
      const choices='factor' in calc?[calc.factor.min,calc.factor.initial,calc.factor.max]:[undefined];
      for(const factor of choices){
        const curve=inspection(calc,factor);
        const series=chart(curve,calc,false);
        const stops=landmarks(curve,calc);
        expect(stops.length,calc.kind).toBeGreaterThan(0);
        expect(series.points.length).toBeLessThan(220);
        expect(series.points[0]?.n).toBe(calc.min);
        expect(series.points.at(-1)?.n).toBe(calc.max);
        expect(series.at(-0.02)).toBe(calc.min);
        expect(series.at(1.5)).toBe(calc.max);
        for(const [n] of stops){
          for(const neighbor of [n,n-1,n+1])if(neighbor>=calc.min&&neighbor<=calc.max){
            expect(series.points.some(p=>p.n===neighbor),calc.kind+' · '+n).toBe(true);
          }
          const zoom=interval(calc,n,true);
          expect(zoom.min).toBeLessThanOrEqual(n);
          expect(zoom.max).toBeGreaterThanOrEqual(n);
          const local=chart(curve,zoom,true);
          expect(local.points.length).toBe(Math.min(calc.max-calc.min+1,25));
          expect(local.sampled).toBe(false);
          expect(local.log).toBe(false);
        }
        let previous=calc.min-1;
        for(const point of series.points){
          const {n,value}=point;
          if(previous>=n||series.at(series.x(n))!==n||!(series.y(value)>=0&&series.y(value)<=1)){
            throw new Error('Invalid '+calc.kind+' axis at '+n);
          }
          previous=n;
        }
        // An unsampled input must never move the marker outside the graph.
        const stride=Math.max(1,Math.floor((calc.max-calc.min)/25000));
        for(let n=calc.min;n<=calc.max;n+=stride){
          const value=curve.value(n);
          if(!Number.isFinite(value)||value<0||value>series.top)throw new Error(calc.kind+' · '+n+' outside vertical scale');
        }
      }
    }
  });
  it('distinguishes saturation, threshold changes and failed reservations',()=>{
    function read(kind:string,factor?:number){
      const calc=calculations.find(row=>row.kind===kind);
      if(!calc)throw new Error('Missing model for '+kind);
      return inspection(calc,factor).value;
    }
    expect([95,96,97].map(read('read'))).toEqual([95,96,96]);
    expect([29,30,31].map(read('wait'))).toEqual([29,30,30]);
    expect([0,17,18,30].map(read('overlap'))).toEqual([0,17,18,18]);
    expect([1,19,20,32].map(read('sysdir'))).toEqual([20,20,19,19]);
    expect([1,7,8,9,32].map(read('slice'))).toEqual([1,7,8,8,8]);
    expect([3,4,5].map(read('release'))).toEqual([4,1,1]);
    expect([359,360,361].map(read('audio'))).toEqual([359,360,0]);
    expect([0,64,65].map(read('view'))).toEqual([64,64,0]);
    expect([4095,4096,4097].map(read('span',0))).toEqual([1,1,2]);
    expect([1,2,4097,4098].map(read('span',4095))).toEqual([1,2,2,3]);
    expect([1,40].map(read('taskbar',160))).toEqual([0.63,25]);
    expect([255,256,257].map(read('port'))).toEqual([0,1,1]);
    expect([10,500000,500001,10000000].map(read('interval'))).toEqual([50000,1,0,0]);
  });
});
