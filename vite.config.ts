import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  const env = loadEnv(mode, (process as any).cwd(), '');
  return {
    // IMPORTANT: This ensures assets use relative paths (e.g., "./assets/...") 
    // instead of absolute paths ("/assets/..."). This is required for GitHub Pages.
    base: './', 
    plugins: [react()],
    define: {
      // Shims process.env.API_KEY so the Google GenAI SDK works in the browser
      'process.env.API_KEY': JSON.stringify(env.API_KEY)
    },
    server: {
      host: true,
      port: 5173
    }
  };
});