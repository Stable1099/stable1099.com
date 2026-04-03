// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://stable1099.com',
  output: 'static',
  integrations: [react()],
});
