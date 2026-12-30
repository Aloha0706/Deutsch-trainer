import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const isGithubPages = process.env.GITHUB_ACTIONS === 'true';
const base = isGithubPages ? '/Deutsch-trainer/' : '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Deutsch Trainer — A1+',
        short_name: 'Deutsch Trainer',
        description: "Moteur d'exercices d'allemand hors-ligne",
        theme_color: '#020617',
        background_color: '#020617',
        display: 'standalone',
        lang: 'fr',
        start_url: base,
        scope: base,
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,json,png,ico}'],
      },
    }),
  ],
});
