import { create } from 'zustand';
import { isSoundMuted, setSoundMutedPref, type SoundKind } from '../utils/sound';

export type ToastKind = SoundKind;

export interface ToastItem {
  id: string;
  kind: ToastKind;
  title: string;
  message?: string;
  createdAt: number;
  durationMs: number;
}

interface ToastStoreState {
  toasts: ToastItem[];
  soundMuted: boolean;
  push: (input: {
    kind: ToastKind;
    title: string;
    message?: string;
    durationMs?: number;
  }) => string;
  dismiss: (id: string) => void;
  clear: () => void;
  toggleSoundMuted: () => boolean;
  setSoundMuted: (muted: boolean) => void;
}

const MAX_VISIBLE_TOASTS = 4;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

let seq = 0;
function nextToastId(): string {
  seq += 1;
  return `toast-${Date.now()}-${seq}`;
}

export const useToastStore = create<ToastStoreState>((set, get) => ({
  toasts: [],
  soundMuted: isSoundMuted(),

  push: ({ kind, title, message, durationMs }) => {
    const id = nextToastId();
    const effectiveDuration =
      durationMs ?? (kind === 'error' ? 6500 : 3500);
    const item: ToastItem = {
      id,
      kind,
      title,
      message,
      createdAt: Date.now(),
      durationMs: effectiveDuration,
    };

    set((state) => {
      const next = [...state.toasts, item];
      if (next.length > MAX_VISIBLE_TOASTS) {
        const dropped = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
        for (const d of dropped) {
          const t = timers.get(d.id);
          if (t) {
            clearTimeout(t);
            timers.delete(d.id);
          }
        }
        return { toasts: next.slice(-MAX_VISIBLE_TOASTS) };
      }
      return { toasts: next };
    });

    if (effectiveDuration > 0 && typeof setTimeout !== 'undefined') {
      const handle = setTimeout(() => {
        timers.delete(id);
        get().dismiss(id);
      }, effectiveDuration);
      timers.set(id, handle);
    }

    return id;
  },

  dismiss: (id) => {
    const t = timers.get(id);
    if (t) {
      clearTimeout(t);
      timers.delete(id);
    }
    set((state) => ({
      toasts: state.toasts.filter((tItem) => tItem.id !== id),
    }));
  },

  clear: () => {
    for (const t of timers.values()) {
      clearTimeout(t);
    }
    timers.clear();
    set({ toasts: [] });
  },

  toggleSoundMuted: () => {
    const next = !get().soundMuted;
    setSoundMutedPref(next);
    set({ soundMuted: next });
    return next;
  },

  setSoundMuted: (muted) => {
    setSoundMutedPref(muted);
    set({ soundMuted: muted });
  },
}));
