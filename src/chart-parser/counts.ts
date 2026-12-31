import { Measure } from './types';

export interface Count {
  tick: number;
  label: string;
}

interface Tuplet {
  numNotes: number;
  startTick: number;
  endTick: number;
}

const SIXTEENTHS = ['', 'e', '&', 'a'];
const TRIPLET = ['', 'trip', 'let'];
const SEXTUPLET = ['', 'trip', 'let', '&', 'trip', 'let'];
const COMPOUND_SIXTEENTHS = ['', '&', 'trip', '&', 'let', '&'];
const TUPLET_LABELS: Record<number, string[]> = { 3: TRIPLET, 6: SEXTUPLET };
// Notated ticks are rounded, so they can sit slightly off their exact position.
const TOLERANCE = 0.01;

function slotAt(position: number, slots: number): number | undefined {
  const slot = Math.round(position * slots);

  return Math.abs(position - slot / slots) <= TOLERANCE ? slot : undefined;
}

function labelIn(labels: string[], position: number): string | undefined {
  const slot = slotAt(position, labels.length);

  return slot === undefined ? undefined : labels[slot];
}

function findTuplets({ notes, tuplets, endTick }: Measure): Tuplet[] {
  return tuplets.flatMap(({ id, numNotes }) => {
    const members = notes.filter(({ tupletId }) => tupletId === id);
    const after = notes[notes.indexOf(members[members.length - 1]) + 1];

    return members.length === 0
      ? []
      : [
          {
            numNotes,
            startTick: members[0].tick,
            endTick: after?.tick ?? endTick,
          },
        ];
  });
}

export function getMeasureCounts(measure: Measure): Count[] {
  const { startTick, endTick, isCompound, notes } = measure;
  const beats = isCompound ? measure.timeSig[0] / 3 : measure.timeSig[0];
  const beatTicks = (endTick - startTick) / beats;
  const tuplets = findTuplets(measure);
  const positionOf = (tick: number) => (tick - startTick) / beatTicks;
  // Dotted sixteenths split a compound beat into four instead of three.
  const isSplitInFour = (beat: number) =>
    notes.every(({ tick }) => {
      const position = positionOf(tick) - beat;

      return (
        position < -TOLERANCE ||
        position > 1 - TOLERANCE ||
        slotAt(position, 4) !== undefined
      );
    });
  const labelAt = (tick: number): string | undefined => {
    const position = positionOf(tick);
    const beat = Math.floor(position + TOLERANCE);
    const tuplet = tuplets.find(
      (candidate) => tick > candidate.startTick && tick < candidate.endTick,
    );

    if (slotAt(position, 1) !== undefined) {
      return `${beat + 1}`;
    }

    if (tuplet) {
      return labelIn(
        TUPLET_LABELS[tuplet.numNotes] ?? [],
        (tick - tuplet.startTick) / (tuplet.endTick - tuplet.startTick),
      );
    }

    return labelIn(
      isCompound && !isSplitInFour(beat) ? COMPOUND_SIXTEENTHS : SIXTEENTHS,
      position - beat,
    );
  };
  const counts = notes.flatMap(({ tick }): Count[] => {
    const label = labelAt(tick);

    return label ? [{ tick, label }] : [];
  });
  const labels = new Set(counts.map(({ label }) => label));

  for (let beat = 0; beat < beats; beat += 1) {
    const label = `${beat + 1}`;

    if (!labels.has(label)) {
      counts.push({ tick: startTick + beat * beatTicks, label });
    }
  }

  return counts.sort((a, b) => a.tick - b.tick);
}
