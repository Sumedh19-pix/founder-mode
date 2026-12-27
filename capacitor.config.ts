import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.foundermode.sf',
  appName: 'Founder Mode',
  webDir: 'dist/client',
  backgroundColor: '#1c1a2b',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#1c1a2b',
  },
}

export default config
