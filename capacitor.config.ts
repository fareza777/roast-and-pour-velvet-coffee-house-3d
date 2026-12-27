import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.f7developer.velvetcoffeehouse',
  appName: 'Roast & Pour: Velvet Coffee House 3D',
  webDir: 'dist',
  backgroundColor: '#F6EFE6',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F6EFE6',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#F6EFE6',
      overlaysWebView: false,
    },
  },
};

export default config;
