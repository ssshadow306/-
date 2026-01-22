import React, { useState, useEffect, useMemo } from 'react';
import { 
  Calendar as CalendarIcon, 
  MessageCircleHeart, 
  Settings as SettingsIcon, 
  Bell, 
  Sparkles,
  Key
} from 'lucide-react';
import addDays from 'date-fns/addDays';
import format from 'date-fns/format';
import differenceInDays from 'date-fns/differenceInDays';
import isWithinInterval from 'date-fns/isWithinInterval';
import isBefore from 'date-fns/isBefore';
import compareAsc from 'date-fns/compareAsc';
import compareDesc from 'date-fns/compareDesc';
import endOfDay from 'date-fns/endOfDay';
import isSameDay from 'date-fns/isSameDay';
import startOfDay from 'date-fns/startOfDay';
import parseISO from 'date-fns/parseISO';

import CalendarView from './components/CalendarView';
import SymptomLogger from './components/SymptomLogger';
import ChatInterface from './components/ChatInterface';
import { getAIAdvice } from './services/geminiService';
import { PeriodCycle, SymptomLog, AppTab, UserSettings, ChatMessage } from './types';

// Browser API Wrapper for Notifications with Vibration
const sendNotification = (title: string, body: string) => {
  if (!("Notification" in window)) {
    console.log("Notification not supported");
    return;
  }

  // Trigger vibration if supported (Android mainly)
  if ("vibrate" in navigator) {
    try {
      navigator.vibrate([200, 100, 200]);
    } catch (e) {
      console.error("Vibration failed", e);
    }
  }
  
  const options = {
    body,
    icon: '/favicon.ico',
    vibrate: [200, 100, 200], // Vibration pattern for supported browsers
    tag: 'luna-notification', // Replace existing notification with same tag
    requireInteraction: false
  };

  if (Notification.permission === "granted") {
    try {
      // Service Worker registration is preferred for mobile, but new Notification works for active tabs
      new Notification(title, options);
    } catch (e) {
      console.error("Notification creation failed", e);
    }
  } else if (Notification.permission !== "denied") {
    Notification.requestPermission().then((permission) => {
      if (permission === "granted") {
        new Notification(title, options);
      }
    });
  }
};

const App: React.FC = () => {
  // --- State ---
  const [activeTab, setActiveTab] = useState<AppTab>(AppTab.CALENDAR);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  
  const [periods, setPeriods] = useState<PeriodCycle[]>(() => {
    try {
      const saved = localStorage.getItem('periods');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  
  const [symptoms, setSymptoms] = useState<SymptomLog[]>(() => {
    try {
      const saved = localStorage.getItem('symptoms');
      const parsed = saved ? JSON.parse(saved) : [];
      return parsed.map((log: any) => ({
        ...log,
        mood: Array.isArray(log.mood) ? log.mood : (log.mood ? [log.mood] : [])
      }));
    } catch { return []; }
  });
  
  const [settings, setSettings] = useState<UserSettings>(() => {
    try {
      const saved = localStorage.getItem('settings');
      return saved ? JSON.parse(saved) : { 
        cycleLength: 28, 
        periodLength: 7, 
        notificationsEnabled: false, 
        name: '妳' 
      };
    } catch { 
      return { cycleLength: 28, periodLength: 7, notificationsEnabled: false, name: '妳' }; 
    }
  });

  // API Key State
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [aiAdvice, setAiAdvice] = useState<string>('');
  const [loadingAdvice, setLoadingAdvice] = useState(false);

  // --- Effects ---
  useEffect(() => {
    localStorage.setItem('periods', JSON.stringify(periods));
  }, [periods]);

  useEffect(() => {
    localStorage.setItem('symptoms', JSON.stringify(symptoms));
  }, [symptoms]);

  useEffect(() => {
    localStorage.setItem('settings', JSON.stringify(settings));
  }, [settings]);

  // --- Logic ---

  const sortedPeriods = useMemo(() => {
    return [...periods].sort((a, b) => compareAsc(parseISO(a.startDate), parseISO(b.startDate)));
  }, [periods]);

  const currentCyclePeriod = useMemo(() => {
    const today = startOfDay(new Date());
    const pastPeriods = periods.filter(p => isBefore(parseISO(p.startDate), addDays(today, 1))); // startDate <= today
    
    if (pastPeriods.length === 0) return undefined;
    pastPeriods.sort((a, b) => compareDesc(parseISO(a.startDate), parseISO(b.startDate)));
    return pastPeriods[0];
  }, [periods]);

  const lastPeriod = sortedPeriods.length > 0 ? sortedPeriods[sortedPeriods.length - 1] : undefined;

  const predictedNextDate = useMemo(() => {
    if (!lastPeriod) return null;
    return addDays(parseISO(lastPeriod.startDate), settings.cycleLength);
  }, [lastPeriod, settings.cycleLength]);

  const daysUntilNextPeriod = useMemo(() => {
    if (!predictedNextDate) return null;
    const diff = differenceInDays(predictedNextDate, new Date());
    return diff;
  }, [predictedNextDate]);

  const cycleDay = useMemo(() => {
    if (!currentCyclePeriod) return 1;
    const start = startOfDay(parseISO(currentCyclePeriod.startDate));
    const today = startOfDay(new Date());
    const diff = differenceInDays(today, start);
    return diff >= 0 ? diff + 1 : 1; 
  }, [currentCyclePeriod]);

  const isPeriodToday = useMemo(() => {
    const today = startOfDay(new Date());
    return periods.some(p => 
      isWithinInterval(today, { 
        start: startOfDay(parseISO(p.startDate)), 
        end: endOfDay(parseISO(p.endDate)) 
      })
    );
  }, [periods]);

  // Fetch AI Advice
  useEffect(() => {
    let isMounted = true;
    const fetchAdvice = async () => {
      setLoadingAdvice(true);
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const todayLog = symptoms.find(s => s.date === todayStr);
      
      const advice = await getAIAdvice(new Date(), currentCyclePeriod, todayLog, cycleDay, isPeriodToday);
      
      if (isMounted) {
        setAiAdvice(advice);
        setLoadingAdvice(false);
      }
    };

    if (activeTab === AppTab.CALENDAR) {
       // Only fetch if we haven't or if there is no key (to show error)
       fetchAdvice();
    }
    return () => { isMounted = false; };
  }, [activeTab, currentCyclePeriod, cycleDay, isPeriodToday, apiKey]); 

  // --- Handlers ---

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date);
  };

  const handlePeriodToggle = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd');

    // 1. Strict Check: Is this date the START DATE of a period?
    const exactStartPeriodIndex = periods.findIndex(p => p.startDate === dateStr);

    if (exactStartPeriodIndex >= 0) {
      if (window.confirm('確定要刪除這筆經期紀錄嗎？')) {
        const newPeriods = [...periods];
        newPeriods.splice(exactStartPeriodIndex, 1);
        setPeriods(newPeriods);
        setAiAdvice(''); // Reset advice
      }
      return;
    }

    // 2. Overlap Check: Is this date INSIDE an existing period (but not start)?
    const overlappingPeriodIndex = periods.findIndex(p => 
      isWithinInterval(date, { 
        start: startOfDay(parseISO(p.startDate)), 
        end: endOfDay(parseISO(p.endDate)) 
      })
    );

    if (overlappingPeriodIndex >= 0) {
      const newPeriods = [...periods];
      const endDate = addDays(date, settings.periodLength - 1);
      
      newPeriods[overlappingPeriodIndex] = {
        ...newPeriods[overlappingPeriodIndex],
        startDate: dateStr,
        endDate: format(endDate, 'yyyy-MM-dd')
      };
      
      setPeriods(newPeriods);
      setAiAdvice('');
      return;
    }

    // 3. Proximity Check (Smart Move)
    const nearPeriodIndex = periods.findIndex(p => {
      const pStart = startOfDay(parseISO(p.startDate));
      const diff = Math.abs(differenceInDays(date, pStart));
      return diff <= 5; // 5 days threshold
    });

    if (nearPeriodIndex >= 0) {
      const newPeriods = [...periods];
      const endDate = addDays(date, settings.periodLength - 1);
      
      newPeriods[nearPeriodIndex] = {
        ...newPeriods[nearPeriodIndex],
        startDate: dateStr,
        endDate: format(endDate, 'yyyy-MM-dd')
      };
      
      setPeriods(newPeriods);
      setAiAdvice('');
    } else {
      // 4. No overlap, no nearby -> CREATE NEW
      const endDate = addDays(date, settings.periodLength - 1);
      const newPeriod: PeriodCycle = {
        id: Date.now().toString(),
        startDate: dateStr,
        endDate: format(endDate, 'yyyy-MM-dd')
      };
      setPeriods([...periods, newPeriod]);
      setAiAdvice('');
    }
  };

  const handleUpdateSymptom = (log: SymptomLog) => {
    const existingIndex = symptoms.findIndex(s => s.date === log.date);
    let newSymptoms = [...symptoms];

    const isEmpty = log.symptoms.length === 0 && log.mood.length === 0 && !log.notes.trim();

    if (isEmpty) {
      if (existingIndex >= 0) {
        newSymptoms.splice(existingIndex, 1);
      }
    } else {
      if (existingIndex >= 0) {
        newSymptoms[existingIndex] = log;
      } else {
        newSymptoms.push(log);
      }
    }
    
    setSymptoms(newSymptoms);
  };

  const toggleNotifications = async () => {
    if (!("Notification" in window)) {
      alert("您的裝置不支援原生通知，App 將改用應用程式內提醒。");
      setSettings(prev => ({...prev, notificationsEnabled: !prev.notificationsEnabled}));
      return;
    }

    if (!settings.notificationsEnabled) {
      if (Notification.permission === 'granted') {
         setSettings(prev => ({...prev, notificationsEnabled: true}));
         sendNotification("通知已開啟", "LunaFlow 將在經期來臨前提醒妳。");
      } else {
         try {
           const permission = await Notification.requestPermission();
           if (permission === 'granted') {
              setSettings(prev => ({...prev, notificationsEnabled: true}));
              sendNotification("通知已開啟", "LunaFlow 將在經期來臨前提醒妳。");
           } else {
              alert("請在瀏覽器設定中允許通知權限，才能收到經期提醒。");
           }
         } catch (e) {
            console.error("Permission request failed", e);
            alert("無法請求通知權限。");
         }
      }
    } else {
      setSettings(prev => ({...prev, notificationsEnabled: false}));
    }
  };

  const simulateUpcomingNotification = () => {
     if (settings.notificationsEnabled) {
       sendNotification("LunaFlow 溫馨提醒", "預計月經將在 2 天後來臨，記得準備衛生用品喔！");
     } else {
       alert("請先開啟上方的通知模式開關。");
     }
  };

  const handleSaveApiKey = () => {
    localStorage.setItem('gemini_api_key', apiKey);
    alert('API Key 已儲存！請重新整理頁面以確保生效。');
    window.location.reload();
  };

  const handleClearApiKey = () => {
    localStorage.removeItem('gemini_api_key');
    setApiKey('');
    alert('API Key 已清除。');
  };

  // --- Render Functions ---

  const renderContent = () => {
    switch (activeTab) {
      case AppTab.CALENDAR:
        return (
          <div className="pb-24 animate-fade-in">
            {/* Header Info Card */}
            <div className="bg-gradient-to-br from-rose-400 to-pink-500 rounded-3xl p-6 text-white shadow-lg mb-6 relative overflow-hidden">
               <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10 blur-2xl"></div>
               <div className="relative z-10">
                 <h1 className="text-sm font-medium opacity-90 mb-1">
                    {currentCyclePeriod ? `週期第 ${cycleDay} 天` : '歡迎使用 LunaFlow'}
                 </h1>
                 <div className="flex items-baseline gap-2 mb-4">
                    {daysUntilNextPeriod !== null ? (
                      <>
                        <span className="text-5xl font-bold">{daysUntilNextPeriod}</span>
                        <span className="text-lg">天後生理期</span>
                      </>
                    ) : (
                      <span className="text-2xl font-bold">請記錄第一次經期</span>
                    )}
                 </div>
                 
                 {/* AI Advice Bubble */}
                 <div className="bg-white/20 backdrop-blur-md rounded-xl p-3 text-sm leading-relaxed border border-white/30 flex gap-3">
                    <Sparkles size={18} className="shrink-0 mt-0.5 text-yellow-200" />
                    <div>
                      {loadingAdvice ? (
                        <span className="animate-pulse">正在生成今日建議...</span>
                      ) : (
                        aiAdvice || "載入建議中..."
                      )}
                    </div>
                 </div>
               </div>
            </div>

            <CalendarView 
              periods={periods}
              symptoms={symptoms}
              selectedDate={selectedDate}
              onSelectDate={handleDateSelect}
              onPeriodToggle={handlePeriodToggle}
              predictedNextDate={predictedNextDate}
            />

            <SymptomLogger 
              selectedDate={selectedDate}
              currentLog={symptoms.find(s => s.date === format(selectedDate, 'yyyy-MM-dd'))}
              onUpdateLog={handleUpdateSymptom}
            />
          </div>
        );
      
      case AppTab.CHAT:
        return (
          <div className="h-[calc(100vh-80px)] pb-24">
            <ChatInterface messages={chatMessages} setMessages={setChatMessages} />
          </div>
        );

      case AppTab.SETTINGS:
        return (
          <div className="p-4 pb-24 animate-fade-in space-y-4">
             <h2 className="text-2xl font-bold text-gray-800 mb-6">設定</h2>
             
             {/* API Key Settings */}
             <div className="bg-white rounded-2xl shadow-sm p-4 border border-rose-100">
                <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2">
                  <Key size={18} className="text-rose-500" /> AI 功能設定
                </h3>
                <p className="text-xs text-gray-500 mb-3">
                  請輸入 Google Gemini API Key 以啟用 AI 建議與聊天功能。
                  <br/>(如果已在部署環境設定環境變數，則無需輸入)
                </p>
                <input 
                  type="text" 
                  value={apiKey} 
                  onChange={e => setApiKey(e.target.value)}
                  placeholder="輸入 API Key (如: AIza...)" 
                  className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-rose-300"
                />
                <div className="flex gap-2">
                   <button onClick={handleSaveApiKey} className="flex-1 bg-rose-500 text-white text-sm py-2 rounded-lg font-bold shadow-md active:scale-95 transition-transform">
                     儲存並重新整理
                   </button>
                   <button onClick={handleClearApiKey} className="px-4 text-red-500 text-sm border border-red-200 rounded-lg font-medium hover:bg-red-50">
                     清除
                   </button>
                </div>
             </div>

             {/* Cycle Settings */}
             <div className="bg-white rounded-2xl shadow-sm p-4">
               <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2">
                 <SettingsIcon size={18} /> 週期設定
               </h3>
               <div className="space-y-4">
                 <div className="flex justify-between items-center">
                   <label className="text-gray-600">週期長度 (天)</label>
                   <input 
                      type="number" 
                      value={settings.cycleLength} 
                      onChange={(e) => setSettings({...settings, cycleLength: parseInt(e.target.value) || 28})}
                      className="w-16 bg-gray-50 border border-gray-200 rounded-lg p-2 text-center"
                   />
                 </div>
                 <div className="flex justify-between items-center">
                   <label className="text-gray-600">經期長度 (天)</label>
                   <input 
                      type="number" 
                      value={settings.periodLength} 
                      onChange={(e) => setSettings({...settings, periodLength: parseInt(e.target.value) || 7})}
                      className="w-16 bg-gray-50 border border-gray-200 rounded-lg p-2 text-center"
                   />
                 </div>
               </div>
             </div>

             {/* Notifications */}
             <div className="bg-white rounded-2xl shadow-sm p-4">
               <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2">
                 <Bell size={18} /> 通知設定
               </h3>
               <div className="flex justify-between items-center mb-4">
                 <span className="text-gray-600">開啟經期提醒</span>
                 <button 
                   onClick={toggleNotifications}
                   className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer focus:outline-none focus:ring-2 focus:ring-pink-300 ${settings.notificationsEnabled ? 'bg-rose-500' : 'bg-gray-300'}`}
                   style={{ touchAction: 'manipulation' }}
                 >
                   <span className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow-sm ${settings.notificationsEnabled ? 'left-7' : 'left-1'}`}></span>
                 </button>
               </div>
               
               <button 
                 onClick={simulateUpcomingNotification}
                 className="w-full py-3 bg-pink-100 text-pink-600 rounded-xl text-sm font-bold hover:bg-pink-200 transition-colors active:scale-95 cursor-pointer"
               >
                 模擬「經期前2天」通知
               </button>
               <p className="text-xs text-gray-400 mt-2 text-center">
                 點擊上方按鈕測試手機通知效果 (需先開啟通知權限)
               </p>
             </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-pink-50 max-w-md mx-auto relative shadow-2xl overflow-hidden">
      {/* Main Content Area */}
      <main className="h-full overflow-y-auto no-scrollbar pt-4 px-4">
        {renderContent()}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 w-full max-w-md bg-white border-t border-gray-100 pb-safe pt-2 px-6 flex justify-between items-center text-gray-400 z-50">
        <button 
          onClick={() => setActiveTab(AppTab.CALENDAR)}
          className={`flex flex-col items-center gap-1 p-2 transition-colors cursor-pointer ${activeTab === AppTab.CALENDAR ? 'text-rose-500' : 'hover:text-rose-300'}`}
        >
          <CalendarIcon size={24} strokeWidth={activeTab === AppTab.CALENDAR ? 2.5 : 2} />
          <span className="text-[10px] font-medium">日曆</span>
        </button>

        <button 
          onClick={() => setActiveTab(AppTab.CHAT)}
          className={`flex flex-col items-center gap-1 p-2 transition-colors cursor-pointer ${activeTab === AppTab.CHAT ? 'text-rose-500' : 'hover:text-rose-300'}`}
        >
          <div className="relative">
            <MessageCircleHeart size={24} strokeWidth={activeTab === AppTab.CHAT ? 2.5 : 2} />
            {/* Optional dot for unread */}
          </div>
          <span className="text-[10px] font-medium">AI 閨蜜</span>
        </button>

        <button 
          onClick={() => setActiveTab(AppTab.SETTINGS)}
          className={`flex flex-col items-center gap-1 p-2 transition-colors cursor-pointer ${activeTab === AppTab.SETTINGS ? 'text-rose-500' : 'hover:text-rose-300'}`}
        >
          <SettingsIcon size={24} strokeWidth={activeTab === AppTab.SETTINGS ? 2.5 : 2} />
          <span className="text-[10px] font-medium">設定</span>
        </button>
      </nav>
      
      {/* Safe area spacer for bottom nav */}
      <div className="h-20"></div>
    </div>
  );
};

export default App;