
/*
 * LunaFlow Service Worker
 * Handles offline caching, local notifications, and background sync.
 */

const CACHE_NAME = 'lunaflow-v2';
const OFFLINE_URL = '/index.html';
const SCHEDULE_FILE = '/api/schedule.json'; // 虛擬檔案路徑，用於存儲排程

// 1. Install
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll([
        '/',
        '/index.html',
        '/manifest.json'
      ]);
    })
  );
  self.skipWaiting();
});

// 2. Activate
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(
        keyList.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// 3. Fetch
self.addEventListener('fetch', (event) => {
  if (!event.request.url.startsWith(self.location.origin)) return;
  // 忽略虛擬排程檔案的請求
  if (event.request.url.includes(SCHEDULE_FILE)) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(OFFLINE_URL))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request).then((networkResponse) => {
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, networkResponse.clone());
        });
        return networkResponse;
      });
      return cachedResponse || fetchPromise;
    })
  );
});

// 4. Notification Handler (Click to Open)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // If app is already open, focus it
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if (client.url === '/' && 'focus' in client) {
          return client.focus();
        }
      }
      // If not, open it
      if (clients.openWindow) {
        return clients.openWindow('/');
      }
    })
  );
});

// 5. Message Handler (Receive Schedule from App)
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SCHEDULE_NOTIFICATION') {
    const payload = event.data.payload;
    console.log('[SW] Saving notification schedule:', payload.targetDate);
    
    // 將排程寫入 Cache API 以實現持久化 (即使 SW 重啟也不會消失)
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) => {
        return cache.put(SCHEDULE_FILE, new Response(JSON.stringify(payload)));
      })
    );
  }
});

// 6. Periodic Sync (Background Check)
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'check-period') {
    event.waitUntil(checkPeriodAndNotify());
  }
});

// Helper: Check date and show notification
async function checkPeriodAndNotify() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const response = await cache.match(SCHEDULE_FILE);
    
    if (!response) return; // 沒有排程

    const scheduledNotification = await response.json();
    const today = new Date().toISOString().split('T')[0];
    const targetDate = new Date(scheduledNotification.targetDate);
    
    // 計算天數差
    const diffTime = targetDate - new Date(today);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 

    // 如果距離目標日期只剩 2 天 (或剛好當天)
    if (diffDays <= 2 && diffDays >= 0) {
      self.registration.showNotification(scheduledNotification.title, {
        body: scheduledNotification.body,
        icon: '/icon.png',
        badge: '/icon.png',
        vibrate: [200],
        tag: 'period-alert-' + today // 確保每天只跳一次
      });
    }
  } catch (error) {
    console.error('[SW] Error checking notification:', error);
  }
}
