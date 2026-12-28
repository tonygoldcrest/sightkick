import { Measure } from './types';

export interface Count {
  tick: number;
  label: string;
  /** False for a beat number shown only to keep your place. */
  isHit: boolean;
}

interface TupletSpan {
  numNotes: number;
  startTick: number;
  endTick: number;
}

const SIXTEENTH_LABELS = ['e', '&', 'a'];
const TRIPLET_LABELS = ['trip', 'let'];
const SEXTUPLET_LABELS = ['trip', 'let', '&', 'trip', 'let'];
// Notated ticks are rounded, so they can sit slightly off their exact position.
const POSITION_TOLERANCE = 0.01;

/** Which of `slots` equal parts of a beat a position falls on, if any. */
function slotAt(position: number, slots: number): number | undefined {
  const slot = Math.round(position * slots);

  return Math.abs(position - slot / slots) <= POSITION_TOLERANCE
    ? slot
    : undefined;
}

function tupletSpans(measure: Measure): TupletSpan[] {
  return measure.tuplets.flatMap(({ id, numNotes }) => {
    const first = measure.notes.findIndex((note) => note.tupletId === id);

    if (first < 0) {
      return [];
    }

    const next = measure.notes.findIndex(
      (note, index) => index > first && note.tupletId !== id,
    );

    return [
      {
        numNotes,
        startTick: measure.notes[first].tick,
        endTick: next < 0 ? measure.endTick : measure.notes[next].tick,
      },
    ];
  });
}

/**
 * The spoken count for each hit in a measure ("1 e & a", "1 trip let",
 * "1 trip let & trip let" for sextuplets), plus the number of every beat nothing is played on. Compound meters count each pulse
 * ("1 2 3 4 5 6"). Hits with no conventional syllable, such as 32nds and
 * quintuplets, are left out.
 */
export function getMeasureCounts(measure: Measure): Count[] {
  const [beats] = measure.timeSig;
  const beatTicks = (measure.endTick - measure.startTick) / beats;
  const spans = tupletSpans(measure);
  const labelsFor = (tick: number): string[] => {
    const tuplet = spans.find(
      ({ startTick, endTick }) => tick >= startTick && tick < endTick,
    );

    if (!tuplet) {
      return SIXTEENTH_LABELS;
    }

    const fillsBeat =
      tuplet.endTick - tuplet.startTick >= beatTicks * (1 - POSITION_TOLERANCE);

    if (tuplet.numNotes === 3) {
      return fillsBeat ? TRIPLET_LABELS : SEXTUPLET_LABELS;
    }

    return tuplet.numNotes === 6 ? SEXTUPLET_LABELS : [];
  };
  const labelAt = (tick: number): string | undefined => {
    const position = (tick - measure.startTick) / beatTicks;

    if (slotAt(position, 1) !== undefined) {
      return `${Math.round(position) + 1}`;
    }

    const withinBeat = position - Math.floor(position);

    if (measure.isCompound) {
      return slotAt(withinBeat, 2) === 1 ? '&' : undefined;
    }

    const labels = labelsFor(tick);
    const slot = slotAt(withinBeat, labels.length + 1);

    return slot === undefined ? undefined : labels[slot - 1];
  };
  const counts = measure.notes.flatMap(({ tick, isRest }): Count[] => {
    const label = isRest ? undefined : labelAt(tick);

    return label === undefined ? [] : [{ tick, label, isHit: true }];
  });
  const counted = new Set(counts.map(({ label }) => label));

  for (let beat = 0; beat < beats; beat += 1) {
    const label = `${beat + 1}`;

    if (!counted.has(label)) {
      counts.push({
        tick: measure.startTick + beat * beatTicks,
        label,
        isHit: false,
      });
    }
  }

  return counts.sort((a, b) => a.tick - b.tick);
}
