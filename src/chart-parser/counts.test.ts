import { describe, it, expect } from 'vitest';
import { buildParsedChartFromDsl } from '../renderer/components/SheetMusic/helpers';
import { ChartParser } from './parser';
import { getMeasureCounts } from './counts';

function countsOf(header: string, ticks: number[]) {
  const chart = buildParsedChartFromDsl(
    [header, ...ticks.map((tick) => `${tick} snare`)].join('\n'),
  );

  return getMeasureCounts(new ChartParser(chart, false).measures[0])
    .map(({ label }) => label)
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

  it('counts rests like notes, and every beat of a long one', () => {
    expect(countsOf('res=480 ts=4/4', [0, 120, 360, 480])).toBe(
      '1 e & a 2 3 4',
    );
    expect(countsOf('res=480 ts=4/4', [240, 480])).toBe('1 & 2 3 4');
    expect(countsOf('res=480 ts=4/4', [1440])).toBe('1 2 3 4');
  });

  it('counts eighth-note triplets', () => {
    expect(countsOf('res=480 ts=4/4', range(12, 160))).toBe(
      '1 trip let 2 trip let 3 trip let 4 trip let',
    );
  });

  it('counts sextuplets and half-beat triplets', () => {
    expect(countsOf('res=480 ts=4/4', [...range(6, 80), 480])).toBe(
      '1 trip let & trip let 2 3 4',
    );
    expect(countsOf('res=480 ts=4/4', [0, 240, 320, 400, 480])).toBe(
      '1 & trip let 2 3 4',
    );
  });

  it('counts tuplets by their own position, not by the beat', () => {
    expect(countsOf('res=480 ts=4/4', [...range(3, 40), 120, 240, 360])).toBe(
      '1 trip let e & a 2 3 4',
    );
    expect(
      countsOf('res=480 ts=4/4', [0, 240, 280, 320, 360, 400, 440, 480]),
    ).toBe('1 & trip let & trip let 2 3 4');
  });

  it('leaves quintuplets blank after the first note', () => {
    expect(countsOf('res=480 ts=4/4', [...range(5, 96), 480])).toBe('1 2 3 4');
  });

  it('leaves 32nds between the sixteenths blank', () => {
    expect(countsOf('res=480 ts=4/4', [...range(8, 60), 480])).toBe(
      '1 e & a 2 3 4',
    );
  });

  it('counts compound meters in dotted beats', () => {
    expect(countsOf('res=480 ts=6/8', range(6, 240))).toBe(
      '1 trip let 2 trip let',
    );
    expect(countsOf('res=480 ts=9/8', range(9, 240))).toBe(
      '1 trip let 2 trip let 3 trip let',
    );
    expect(countsOf('res=480 ts=12/8', range(4, 720))).toBe('1 2 3 4');
  });

  it('counts compound sixteenths, and leaves the 32nds between blank', () => {
    expect(countsOf('res=480 ts=6/8', range(12, 120))).toBe(
      '1 & trip & let & 2 & trip & let &',
    );
    expect(countsOf('res=480 ts=6/8', range(24, 60))).toBe(
      '1 & trip & let & 2 & trip & let &',
    );
  });

  it('counts dotted eighths and sixteenths across a compound beat', () => {
    expect(countsOf('res=480 ts=6/8', range(8, 180))).toBe('1 e & a 2 e & a');
    expect(countsOf('res=480 ts=6/8', range(4, 360))).toBe('1 & 2 &');
    expect(countsOf('res=480 ts=6/8', [...range(4, 180), 720, 960, 1200])).toBe(
      '1 e & a 2 trip let',
    );
  });

  it('counts odd meters', () => {
    expect(countsOf('res=480 ts=7/8', range(7, 240))).toBe('1 2 3 4 5 6 7');
    expect(countsOf('res=480 ts=5/4', range(5, 480))).toBe('1 2 3 4 5');
  });
});
