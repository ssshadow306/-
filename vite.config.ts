import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Declare process manually to avoid "Cannot find name 'process'" error during build
// since @types/node might be missing in the environment.
declare const process: { 
  env: { [key: string]: string | undefined }; 
  cwd: () => string; 
};

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  const env = loadEnv(mode, '.', '');
  
  // 優先讀取系統環境變數 (Netlify)，其次讀取 .env 檔案
  // 確保清除前後空白
  const rawApiKey = process.env.API_KEY || env.API_KEY || '';
  const apiKey = rawApiKey.trim();

  // 在打包時印出 Log (Netlify Deploy Log 可見)
  if (mode === 'production') {
    console.log('------------------------------------------------');
    console.log('[Vite Build] Environment Variable Check:');
    if (apiKey) {
      console.log(`✅ API Key detected! Length: ${apiKey.length}`);
      console.log(`ℹ️  Key starts with: ${apiKey.substring(0, 4)}...`);
    } else {
      console.error('❌ API Key NOT found.');
      console.error('Please check Netlify Site Settings > Environment variables > API_KEY');
    }
    console.log('------------------------------------------------');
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