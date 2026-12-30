import {
  RenderContext,
  Renderer,
  Stave,
  StaveNote,
  TextJustification,
  Formatter,
  Fraction,
  ModifierPosition,
  Beam,
  Dot,
  Barline,
  Tuplet,
  Voice,
  GraceNote,
  GraceNoteGroup,
  Parenthesis,
  Glyph,
  Flow,
} from 'vexflow';
import { ChartParser } from './parser';
import { Measure, RenderData } from './types';
import { KEY_TO_ELEMENT } from './constants';
import { getMeasureCounts } from './counts';
import { StemDirection } from '../renderer/types';

export interface SheetMusicColors {
  note: string;
  stave: string;
}

export const TARGET_ROW_WIDTH = 1200;

const MAX_MEASURES_PER_ROW = 2;
const MIN_MEASURE_WIDTH = 300;
const MEASURE_TRAILING_PAD = 20;
const UNCOLORED_NOTE_CLASS = 'vf-note-uncolored';
const UNCOLORED_ACCENT_CLASS = 'vf-accent-uncolored';
const REST_NOTE_CLASS = 'vf-note-rest';
const REST_KEY = 'b/4';
const COUNT_CLASS = 'vf-count';
const COUNT_FONT_SIZE = 13;
// Extra row height that makes room for counts. With stems up nothing hangs below
// the stave, so they need less, and none in rows already tall enough for tempo.
const COUNT_ROW_HEIGHT_STEMS_DOWN = 30;
const COUNT_ROW_HEIGHT_STEMS_UP = 12;
// How far below the bottom staff line counts sit, clear of downward stems.
const COUNT_GAP_STEMS_DOWN = 64;
const COUNT_GAP_STEMS_UP = 28;
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const ACCENT_SCALE = Flow.NOTATION_FONT_SCALE;
const ACCENT_SCALE_RIGHT = Flow.NOTATION_FONT_SCALE * 0.8;

export function renderMusic(
  container: HTMLDivElement | undefined,
  song: ChartParser,
  colors: SheetMusicColors,
  showBarNumbers: boolean = true,
  enableColors: boolean = false,
  showTempo: boolean = true,
  stemDirection: StemDirection = -1,
  showCounts: boolean = false,
): RenderData[] {
  if (!container) {
    return [];
  }

  container.replaceChildren();

  const isTallRow = showBarNumbers || (stemDirection === 1 && showTempo);
  const lineHeight =
    (isTallRow ? 180 : 130) +
    (showCounts ? countRowHeight(stemDirection, isTallRow) : 0);
  const renderData: RenderData[] = [];
  const widths = song.measures.map((measure) =>
    requiredMeasureWidth(measure, showTempo, stemDirection),
  );
  const rows = packRows(widths);

  rows.forEach((rowIndices, rowNum) => {
    const yOffset = rowNum * lineHeight;
    const rowMin = rowIndices.reduce((sum, index) => sum + widths[index], 0);
    const rowWidth = Math.max(TARGET_ROW_WIDTH, rowMin);
    const scale = rowMin > 0 ? rowWidth / rowMin : 1;
    const rowEl = document.createElement('div');

    rowEl.style.position = 'relative';
    rowEl.style.width = `${rowWidth}px`;
    rowEl.style.height = `${lineHeight}px`;
    container.appendChild(rowEl);

    const renderer = new Renderer(rowEl, Renderer.Backends.SVG);
    const context = renderer.getContext();

    context.setFillStyle(colors.note);
    context.setStrokeStyle(colors.note);
    renderer.resize(rowWidth, lineHeight);

    const svgEl = rowEl.querySelector('svg');

    if (svgEl) {
      svgEl.style.overflow = 'visible';
      svgEl.style.display = 'block';
    }

    let x = 0;

    rowIndices.forEach((index) => {
      const measure = song.measures[index];
      const measureWidth = widths[index] * scale;
      const { stave, renderedNotes } = renderMeasure(
        context,
        measure,
        index,
        x,
        stemDirection === 1 ? 10 : 0,
        measureWidth,
        index === song.measures.length - 1,
        showBarNumbers,
        enableColors,
        showTempo,
        colors,
        stemDirection,
        showCounts,
      );

      renderData[index] = { measure, stave, renderedNotes, yOffset };
      x += measureWidth;
    });
  });

  return renderData;
}

function countRowHeight(
  stemDirection: StemDirection,
  isTallRow: boolean,
): number {
  if (stemDirection === -1) {
    return COUNT_ROW_HEIGHT_STEMS_DOWN;
  }

  return isTallRow ? 0 : COUNT_ROW_HEIGHT_STEMS_UP;
}

export function packRows(widths: number[]): number[][] {
  const rows: number[][] = [];
  let current: number[] = [];
  let accumulated = 0;

  widths.forEach((width, index) => {
    if (
      current.length > 0 &&
      (current.length >= MAX_MEASURES_PER_ROW ||
        accumulated + width > TARGET_ROW_WIDTH)
    ) {
      rows.push(current);
      current = [];
      accumulated = 0;
    }

    current.push(index);
    accumulated += width;
  });

  if (current.length > 0) {
    rows.push(current);
  }

  return rows;
}

function staveHeaderOffset(
  stave: Stave,
  measure: Measure,
  showTempo: boolean,
): number {
  if (measure.hasClef) {
    stave.addClef('percussion');
  }

  if (measure.sigChange) {
    stave.addTimeSignature(`${measure.timeSig[0]}/${measure.timeSig[1]}`);
  }

  if (showTempo && measure.tempo) {
    stave.setTempo(measure.tempo, 0);
  }

  stave.format();

  return stave.getNoteStartX() - stave.getX();
}

function requiredMeasureWidth(
  measure: Measure,
  showTempo: boolean,
  stemDirection: StemDirection,
): number {
  const headerOffset = staveHeaderOffset(
    new Stave(0, 0, TARGET_ROW_WIDTH),
    measure,
    showTempo,
  );
  const { voice } = buildVoice(measure, stemDirection);
  const formatter = new Formatter().joinVoices([voice]);
  const minNoteWidth = formatter.preCalculateMinTotalWidth([voice]);
  const content = Number.isFinite(minNoteWidth) ? minNoteWidth : 0;

  return Math.max(
    MIN_MEASURE_WIDTH,
    headerOffset + content + MEASURE_TRAILING_PAD,
  );
}

function buildVoice(measure: Measure, stemDirection: StemDirection) {
  const tupletGroups = new Map<number, StaveNote[]>();
  const staveNotes = measure.notes.map((note) => {
    const isMeasureRest = note.isRest && measure.notes.length === 1;
    const staveNote = new StaveNote({
      keys: note.isRest ? [REST_KEY] : note.notes,
      duration: `${note.duration}${'d'.repeat(note.dots)}${
        note.isRest ? 'r' : ''
      }`,
      align_center: isMeasureRest,
      stem_direction: stemDirection,
    });

    if (note.dots > 0) {
      Dot.buildAndAttach([staveNote], {
        all: true,
      });
    }

    if (note.graceNotes?.length) {
      const graceNotes = note.graceNotes.map(
        (keys) =>
          new GraceNote({
            keys,
            duration: '8',
            slash: true,
            stem_direction: stemDirection,
          }),
      );
      const graceGroup = new GraceNoteGroup(graceNotes, false);

      if (graceNotes.length > 1) {
        graceGroup.beamNotes();
      }

      staveNote.addModifier(graceGroup, 0);
    }

    if (!note.isRest && note.ghosts?.length) {
      staveNote.keys.forEach((key, keyIndex) => {
        if (note.ghosts?.includes(key)) {
          staveNote.addModifier(
            new Parenthesis(ModifierPosition.LEFT),
            keyIndex,
          );
          staveNote.addModifier(
            new Parenthesis(ModifierPosition.RIGHT),
            keyIndex,
          );
        }
      });
    }

    if (note.tupletId !== undefined) {
      const group = tupletGroups.get(note.tupletId) ?? [];

      group.push(staveNote);
      tupletGroups.set(note.tupletId, group);
    }

    return staveNote;
  });
  const tuplets = measure.tuplets
    .filter((meta) => (tupletGroups.get(meta.id)?.length ?? 0) > 1)
    .map(
      (meta) =>
        new Tuplet(tupletGroups.get(meta.id) as StaveNote[], {
          num_notes: meta.numNotes,
          notes_occupied: meta.notesOccupied,
          ratioed: false,
          location: stemDirection,
        }),
    );
  const voice = new Voice({
    num_beats: measure.timeSig[0],
    beat_value: measure.timeSig[1],
  })
    .setStrict(false)
    .addTickables(staveNotes);
  const beams = Beam.generateBeams(staveNotes, {
    flat_beams: true,
    stem_direction: stemDirection,
    groups: measure.isCompound
      ? [new Fraction(3, measure.timeSig[1])]
      : undefined,
  });

  return { voice, beams, tuplets, staveNotes };
}

function noteClassFor(key: string, enableColors: boolean): string | undefined {
  const element = KEY_TO_ELEMENT[key];

  if (!element) {
    return undefined;
  }

  return enableColors ? `vf-note-${element}` : UNCOLORED_NOTE_CLASS;
}

function accentClassFor(
  key: string | undefined,
  enableColors: boolean,
): string {
  const element = key ? KEY_TO_ELEMENT[key] : undefined;

  return enableColors && element
    ? `vf-accent-${element}`
    : UNCOLORED_ACCENT_CLASS;
}

function applyNoteClasses(staveNotes: StaveNote[], enableColors: boolean) {
  staveNotes.forEach((staveNote) => {
    if (staveNote.isRest()) {
      staveNote.noteHeads.forEach(
        (noteHead) => noteHead?.getSVGElement()?.classList.add(REST_NOTE_CLASS),
      );

      return;
    }

    staveNote.getKeys().forEach((key, keyIndex) => {
      const noteClass = noteClassFor(key, enableColors);

      if (noteClass) {
        staveNote.noteHeads[keyIndex]
          ?.getSVGElement()
          ?.classList.add(noteClass);
      }
    });
  });
}

function drawAccentGlyph(
  context: RenderContext,
  x: number,
  y: number,
  originX: number,
  originY: number,
  scale: number,
  accentClass: string,
  noteColor: string,
) {
  const glyph = new Glyph('articAccentAbove', scale);

  glyph.setOrigin(originX, originY);

  const group = context.openGroup('accent') as SVGGElement;

  group.classList.add(accentClass);
  context.setFillStyle(noteColor);
  context.setStrokeStyle(noteColor);
  glyph.render(context, x, y);
  context.closeGroup();
}

function drawAccents(
  context: RenderContext,
  stave: Stave,
  measure: Measure,
  staveNotes: StaveNote[],
  enableColors: boolean,
  noteColor: string,
  stemDirection: StemDirection,
) {
  const gap = stave.getSpacingBetweenLines();
  const topLineY = stave.getYForLine(0);

  context.save();

  staveNotes.forEach((staveNote, index) => {
    const note = measure.notes[index];

    if (!note.accents?.length) {
      return;
    }

    const ys = staveNote.getYs();
    const wholeChord = note.notes.every((key) => note.accents?.includes(key));

    if (wholeChord) {
      const { x } = staveNote.getModifierStartXY(ModifierPosition.ABOVE, 0);
      const accentClass = accentClassFor(
        note.notes.length === 1 ? note.notes[0] : undefined,
        enableColors,
      );
      const topY =
        stemDirection === 1
          ? Math.min(...ys, topLineY, staveNote.getStemExtents().topY)
          : Math.min(...ys, topLineY);

      drawAccentGlyph(
        context,
        x,
        topY - gap,
        0.5,
        1,
        ACCENT_SCALE,
        accentClass,
        noteColor,
      );

      return;
    }

    note.accents.forEach((key) => {
      const keyIndex = note.notes.indexOf(key);

      if (keyIndex < 0) {
        return;
      }

      const { x } = staveNote.getModifierStartXY(
        ModifierPosition.RIGHT,
        keyIndex,
        { forceFlagRight: true },
      );

      drawAccentGlyph(
        context,
        x + gap / 2,
        ys[keyIndex],
        0.2,
        0.5,
        ACCENT_SCALE_RIGHT,
        accentClassFor(key, enableColors),
        noteColor,
      );
    });
  });

  context.restore();
}

/**
 * Where each count goes: under its note, or for a beat inside a longer note or
 * rest, proportionally between the symbols on either side.
 */
function countPositioner(
  stave: Stave,
  measure: Measure,
  staveNotes: StaveNote[],
) {
  const isMeasureRest = measure.notes.every((note) => note.isRest);
  const anchors = isMeasureRest
    ? [{ tick: measure.startTick, x: stave.getNoteStartX() }]
    : staveNotes.map((staveNote, index) => ({
        tick: measure.notes[index].tick,
        x: (staveNote.getNoteHeadBeginX() + staveNote.getNoteHeadEndX()) / 2,
      }));

  anchors.push({
    tick: measure.endTick,
    x: stave.getX() + stave.getWidth(),
  });

  return (tick: number) => {
    const nextIndex = anchors.findIndex((anchor) => anchor.tick > tick);
    const next = anchors[nextIndex];
    const previous = anchors[Math.max(0, nextIndex - 1)];

    if (next.tick === previous.tick) {
      return previous.x;
    }

    return (
      previous.x +
      ((tick - previous.tick) / (next.tick - previous.tick)) *
        (next.x - previous.x)
    );
  };
}

function drawCounts(
  context: RenderContext,
  stave: Stave,
  measure: Measure,
  staveNotes: StaveNote[],
  colors: SheetMusicColors,
  stemDirection: StemDirection,
) {
  const y =
    stave.getYForLine(stave.getNumLines() - 1) +
    (stemDirection === 1 ? COUNT_GAP_STEMS_UP : COUNT_GAP_STEMS_DOWN);
  const xAt = countPositioner(stave, measure, staveNotes);
  const group = context.openGroup('counts') as SVGGElement;

  getMeasureCounts(measure).forEach(({ tick, label, isHit }) => {
    const text = document.createElementNS(SVG_NAMESPACE, 'text');

    text.textContent = label;
    text.classList.add(COUNT_CLASS);
    text.setAttribute('x', `${xAt(tick)}`);
    text.setAttribute('y', `${y}`);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('font-family', 'sans-serif');
    text.setAttribute('font-size', `${COUNT_FONT_SIZE}`);
    text.setAttribute('font-weight', isHit ? 'bold' : 'normal');
    text.setAttribute('fill', isHit ? colors.note : colors.stave);
    text.setAttribute('stroke', 'none');
    group.appendChild(text);
  });

  context.closeGroup();
}

function renderMeasure(
  context: RenderContext,
  measure: Measure,
  index: number,
  xOffset: number,
  yOffset: number,
  width: number,
  endMeasure: boolean,
  showBarNumbers: boolean,
  enableColors: boolean,
  showTempo: boolean,
  colors: SheetMusicColors,
  stemDirection: StemDirection,
  showCounts: boolean,
) {
  const stave = new Stave(xOffset, yOffset, width);
  const textYOffset = stemDirection === 1 ? -45 : 0;

  if (endMeasure) {
    stave.setEndBarType(Barline.type.END);
  }

  if (measure.hasClef) {
    stave.addClef('percussion');
  }

  if (measure.sigChange) {
    stave.addTimeSignature(`${measure.timeSig[0]}/${measure.timeSig[1]}`);
  }

  if (showTempo && measure.tempo) {
    stave.setTempo(measure.tempo, textYOffset);
  }

  if (showBarNumbers) {
    stave.setText(`${index + 1}`, ModifierPosition.ABOVE, {
      justification: TextJustification.LEFT,
      shift_y: textYOffset,
    });
  }

  stave
    .setStyle({
      fillStyle: colors.stave,
      strokeStyle: colors.stave,
    })
    .setContext(context)
    .draw();

  const { voice, beams, tuplets, staveNotes } = buildVoice(
    measure,
    stemDirection,
  );
  const headerOffset = stave.getNoteStartX() - stave.getX();

  new Formatter()
    .joinVoices([voice])
    .format([voice], Math.max(1, width - headerOffset - MEASURE_TRAILING_PAD));
  voice.draw(context, stave);
  beams.forEach((beam) => {
    beam.setContext(context).draw();
  });
  tuplets.forEach((tuplet) => {
    tuplet.setContext(context).draw();
  });

  applyNoteClasses(staveNotes, enableColors);
  drawAccents(
    context,
    stave,
    measure,
    staveNotes,
    enableColors,
    colors.note,
    stemDirection,
  );

  if (showCounts) {
    drawCounts(context, stave, measure, staveNotes, colors, stemDirection);
  }

  const renderedNotes = staveNotes.map((staveNote, i) => ({
    tick: measure.notes[i].tick,
    note: staveNote,
    accents: measure.notes[i].accents,
    ghosts: measure.notes[i].ghosts,
  }));

  return { stave, renderedNotes };
}
