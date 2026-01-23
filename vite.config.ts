import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  const env = loadEnv(mode, (process as any).cwd(), '');
  
  // 優先讀取系統環境變數 (Netlify)，其次讀取 .env 檔案
  const apiKey = process.env.API_KEY || env.API_KEY || '';

  // Debug log for build time
  if (mode === 'production') {
    console.log(`[Vite Build] API Key status: ${apiKey ? 'Present' : 'Missing'}`);
  }

  return {
    base: './', 
    plugins: [react()],
    define: {
      // Stringify the key to safely embed it as a string literal in the client code
      'process.env.API_KEY': JSON.stringify(apiKey)
    },
    server: {
      host: true,
      port: 5173
    }
  };
});