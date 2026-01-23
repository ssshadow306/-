import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  // Using '.' prevents TypeScript errors with process.cwd()
  const env = loadEnv(mode, '.', '');
  
  // 優先讀取系統環境變數 (Netlify)，其次讀取 .env 檔案
  // 這樣無論是在 Netlify UI 設定還是在 .env 檔案中設定都能抓到
  const apiKey = process.env.API_KEY || env.API_KEY || '';

  // 在打包時印出 Log，方便在 Netlify Deploy Log 中確認是否成功抓到 Key
  if (mode === 'production') {
    if (apiKey) {
      console.log(`✅ [Vite Build] API Key injected successfully. (Length: ${apiKey.length})`);
    } else {
      console.error(`⚠️ [Vite Build] API Key NOT found. Please check Netlify Environment Variables.`);
    }
  }

  return {
    base: './', 
    plugins: [react()],
    define: {
      // 將 Key 字串化後注入到程式碼中
      'process.env.API_KEY': JSON.stringify(apiKey)
    },
    server: {
      host: true,
      port: 5173
    }
  };
});