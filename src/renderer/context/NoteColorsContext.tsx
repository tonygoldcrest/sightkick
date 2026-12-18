import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
} from 'react';
import { InputMapping } from '../../types';
import { usePersisted } from '../hooks/usePersisted';
import themedark, { darken } from '../theme';

export type NoteColorKey = keyof InputMapping;

export type NoteColors = Record<NoteColorKey, string>;

export const DEFAULT_NOTE_COLORS: NoteColors = {
  hihat: themedark.color.yellow,
  ride: themedark.color.blue,
  crash: themedark.color.green,
  snare: themedark.color.red,
  tom1: themedark.color.yellow,
  tom2: themedark.color.blue,
  tom3: themedark.color.green,
  kick: themedark.color.orange,
};

export const NOTE_COLOR_CONTROLS: {
  key: NoteColorKey;
  label: string;
}[] = [
  { key: 'hihat', label: 'Hi-Hat' },
  { key: 'ride', label: 'Ride' },
  { key: 'crash', label: 'Crash' },
  { key: 'snare', label: 'Snare' },
  { key: 'tom1', label: 'Tom 1' },
  { key: 'tom2', label: 'Tom 2' },
  { key: 'tom3', label: 'Tom 3' },
  { key: 'kick', label: 'Kick' },
];

const NOTE_STROKE_DARKEN = 0.33;

interface NoteColorsValue {
  noteColors: NoteColors;
  setNoteColor: (key: NoteColorKey, color: string) => void;
  resetNoteColors: () => void;
}

const NoteColorsContext = createContext<NoteColorsValue | undefined>(undefined);

export function NoteColorsProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = usePersisted<Partial<NoteColors>>(
    'settings.noteColors',
    {},
  );
  const noteColors = useMemo<NoteColors>(
    () => ({ ...DEFAULT_NOTE_COLORS, ...stored }),
    [stored],
  );

  useEffect(() => {
    Object.entries(noteColors).forEach(([key, color]) => {
      document.body.style.setProperty(`--color-${key}`, color);
      document.body.style.setProperty(
        `--color-${key}-dark`,
        darken(color, NOTE_STROKE_DARKEN),
      );
    });
  }, [noteColors]);

  const value = useMemo<NoteColorsValue>(
    () => ({
      noteColors,
      setNoteColor: (key, color) =>
        setStored((prev) => {
          const next: Partial<NoteColors> = { ...prev };

          next[key] = color;

          return next;
        }),
      resetNoteColors: () => setStored({}),
    }),
    [noteColors, setStored],
  );

  return (
    <NoteColorsContext.Provider value={value}>
      {children}
    </NoteColorsContext.Provider>
  );
}

export function useNoteColors(): NoteColorsValue {
  const ctx = useContext(NoteColorsContext);

  if (!ctx) {
    throw new Error('useNoteColors must be used within NoteColorsProvider');
  }

  return ctx;
}
