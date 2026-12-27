export interface FastConfigDesktopBridge {
  platform: 'win32' | 'darwin' | 'linux' | string;
  setTheme: (theme: 'light' | 'dark') => void;
}

declare global {
  interface Window {
    fastconfigDesktop?: FastConfigDesktopBridge;
  }
}
