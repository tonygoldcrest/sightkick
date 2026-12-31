import { describe, expect, it } from 'vitest';
import { RenderData } from '../../../chart-parser/types';
import { CountHighlighter } from './count-highlighter';

function setup() {
  const measure = (...ticks: number[]) =>
    ({
      counts: ticks.map((tick) => ({
        tick,
        element: document.createElementNS('http://www.w3.org/2000/svg', 'text'),
      })),
    }) as unknown as RenderData;
  const music = [measure(0, 480), measure(960, 1440)];
  const highlighter = new CountHighlighter();

  highlighter.setMusic(music);

  return {
    highlighter,
    // P for past, A for active, - for still to come.
    look: () =>
      music
        .flatMap(({ counts }) => counts ?? [])
        .map(({ element: { classList } }) => {
          const active = classList.contains('vf-count-active');

          if (classList.contains('vf-count-past')) {
            return active ? 'both' : 'P';
          }

          return active ? 'A' : '-';
        })
        .join(''),
  };
}

describe('CountHighlighter', () => {
  it('lights each count from its tick until the next one', () => {
    const { highlighter, look } = setup();

    expect(look()).toBe('----');
    highlighter.follow(0);
    expect(look()).toBe('A---');
    highlighter.follow(479);
    expect(look()).toBe('A---');
    highlighter.follow(480);
    expect(look()).toBe('PA--');
    highlighter.follow(960);
    expect(look()).toBe('PPA-');
  });

  it('keeps up when playback jumps either way', () => {
    const { highlighter, look } = setup();

    highlighter.follow(1500);
    expect(look()).toBe('PPPA');
    highlighter.follow(500);
    expect(look()).toBe('PA--');
    highlighter.follow(-1);
    expect(look()).toBe('----');
  });

  it('clears everything on reset, and copes without counts', () => {
    const { highlighter, look } = setup();

    highlighter.follow(1000);
    highlighter.reset();
    expect(look()).toBe('----');

    highlighter.setMusic([{} as RenderData]);
    expect(() => highlighter.follow(100)).not.toThrow();
  });
});
