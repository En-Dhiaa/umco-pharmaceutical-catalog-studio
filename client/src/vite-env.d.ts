/// <reference types="vite/client" />

export interface UmcoDesktopBridge {
  isDesktop: boolean;
  platform: string;
  appVersion: string;
  userDataPath?: string;
  notify: (title: string, body?: string) => void;
  openUserDataFolder?: () => Promise<void>;
  openLogsFolder?: () => Promise<void>;
  backupDatabase?: () => Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }>;
  windowAction?: (
    action:
      | 'reload'
      | 'force-reload'
      | 'toggle-devtools'
      | 'toggle-fullscreen'
      | 'zoom-reset'
      | 'zoom-in'
      | 'zoom-out'
      | 'quit'
  ) => Promise<void>;
}

declare global {
  interface Window {
    umcoDesktop?: UmcoDesktopBridge;
    __umcoHasUnsaved?: () => boolean;
    __umcoSaveNow?: () => Promise<void>;
  }
}
