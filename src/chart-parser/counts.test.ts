import { describe, it, expect } from 'vitest';
import { buildParsedChartFromDsl } from '../renderer/components/SheetMusic/helpers';
import { ChartParser } from './parser';
import { getMeasureCounts } from './counts';

/** Counts of the first measure; beats nothing is played on are bracketed. */
function countsOf(header: string, ticks: number[]) {
  const chart = buildParsedChartFromDsl(
    [header, ...ticks.map((tick) => `${tick} snare`)].join('\n'),
  );

  return getMeasureCounts(new ChartParser(chart, false).measures[0])
    .map(({ label, isHit }) => (isHit ? label : `(${label})`))
    .join(' ');
}

const range = (length: number, step: number) =>
  Array.from({ length }, (_, index) => index * step);

describe('getMeasureCounts', () => {
  it('counts quarters, eighths and sixteenths', () => {
    expect(countsOf('res=480 ts=4/4', range(4, 480))).toBe('1 2 3 4');
    expect(countsOf('res=480 ts=4/4', range(8, 240))).toBe('1 & 2 & 3 & 4 &');
    expect(countsOf('res=480 ts=4/4', range(16, 120))).toBe(
      '1 e & a 2 e & a 3 e & a 4 e & a',
    );
  });

  it('labels a lone syncopated hit by its place in the beat', () => {
    expect(countsOf('res=480 ts=4/4', [0, 840, 960, 1680])).toBe(
      '1 (2) a 3 (4) &',
    );
  });

  it('counts eighth-note triplets', () => {
    expect(countsOf('res=480 ts=4/4', range(12, 160))).toBe(
      '1 trip let 2 trip let 3 trip let 4 trip let',
    );
  });

  it('counts sextuplets and sixteenth triplets on half a beat', () => {
    expect(countsOf('res=480 ts=4/4', [...range(6, 80), 480])).toBe(
      '1 trip let & trip let 2 (3) (4)',
    );
    expect(countsOf('res=480 ts=4/4', [0, 240, 320, 400, 480])).toBe(
      '1 & trip let 2 (3) (4)',
    );
  });

  it('leaves quintuplets blank after the beat', () => {
    expect(countsOf('res=480 ts=4/4', [...range(5, 96), 480])).toBe(
      '1 2 (3) (4)',
    );
  });

  it('leaves 32nds between the sixteenths blank', () => {
    expect(countsOf('res=480 ts=4/4', [...range(8, 60), 480])).toBe(
      '1 e & a 2 (3) (4)',
    );
  });

  it('counts every pulse of a compound meter', () => {
    expect(countsOf('res=480 ts=6/8', range(6, 240))).toBe('1 2 3 4 5 6');
    expect(countsOf('res=480 ts=6/8', [0, 120, 720])).toBe(
      '1 & (2) (3) 4 (5) (6)',
    );
  });

  it('counts odd meters', () => {
    expect(countsOf('res=480 ts=7/8', range(7, 240))).toBe('1 2 3 4 5 6 7');
    expect(countsOf('res=480 ts=5/4', range(5, 480))).toBe('1 2 3 4 5');
  });
});
