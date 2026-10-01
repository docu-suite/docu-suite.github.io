import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://docu-suite.github.io',
  base: '/',
  trailingSlash: 'always',
  output: 'static',
  devToolbar: { enabled: false },
});
