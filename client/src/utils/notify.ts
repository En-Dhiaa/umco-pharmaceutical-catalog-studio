import { useToastStore, type ToastKind } from '../store/toastStore';
import { playSound } from './sound';

function emit(
  kind: ToastKind,
  title: string,
  message?: string,
  options?: { silentSound?: boolean; nativeWhenHidden?: boolean; durationMs?: number }
): string {
  const id = useToastStore.getState().push({
    kind,
    title,
    message,
    durationMs: options?.durationMs,
  });

  if (!options?.silentSound && !useToastStore.getState().soundMuted) {
    playSound(kind);
  }

  if (
    options?.nativeWhenHidden &&
    typeof document !== 'undefined' &&
    document.hidden &&
    typeof window !== 'undefined' &&
    window.umcoDesktop?.notify
  ) {
    window.umcoDesktop.notify(title, message || '');
  }

  return id;
}

export const notify = {
  success: (
    title: string,
    message?: string,
    options?: { silentSound?: boolean; nativeWhenHidden?: boolean; durationMs?: number }
  ) => emit('success', title, message, options),

  error: (
    title: string,
    message?: string,
    options?: { silentSound?: boolean; nativeWhenHidden?: boolean; durationMs?: number }
  ) => emit('error', title, message, options),

  warning: (
    title: string,
    message?: string,
    options?: { silentSound?: boolean; nativeWhenHidden?: boolean; durationMs?: number }
  ) => emit('warning', title, message, options),

  info: (
    title: string,
    message?: string,
    options?: { silentSound?: boolean; nativeWhenHidden?: boolean; durationMs?: number }
  ) => emit('info', title, message, options),
};
