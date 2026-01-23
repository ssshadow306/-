import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  // Using '.' instead of process.cwd() to avoid TypeScript errors with Process type
  const env = loadEnv(mode, '.', '');
  
  // 優先讀取系統環境變數 (Netlify)，其次讀取 .env 檔案
  const apiKey = process.env.API_KEY || env.API_KEY || '';

  // 在打包時印出 log (會在 Netlify Deploy Log 中看到，不會洩漏完整 Key)
  if (mode === 'production') {
    console.log(`[Vite Build] API Key detected: ${apiKey ? 'Yes (Length: ' + apiKey.length + ')' : 'No'}`);
  }

  return {
    base: './', 
    plugins: [react()],
    define: {
      // Create global replacement for process.env.API_KEY
      'process.env.API_KEY': JSON.stringify(apiKey)
    },
    server: {
      host: true,
      port: 5173
    }
  };
});