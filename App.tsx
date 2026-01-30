
import React, { useState, useEffect, useMemo } from 'react';
import { 
  Calendar as CalendarIcon, 
  MessageCircleHeart, 
  Settings as SettingsIcon, 
  Bell, 
  Sparkles,
  Download
} from 'lucide-react';
import { 
  addDays, 
  format, 
  differenceInDays, 
  isWithinInterval,
  isAfter,
  isBefore,
  compareAsc,
  compareDesc,
  endOfDay,
  isSameDay,
  parseISO,
  startOfDay
} from 'date-fns';
import { zhTW } from 'date-fns/locale';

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
    vibrate: [200, 100, 200],
    tag: 'luna-notification',
    requireInteraction: false
  };

  if (Notification.permission === "granted") {
    try {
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
  const [selectedDate, setSelectedDate] = useState<Date>(new Date()); // 日曆選擇的日期
  const [today, setToday] = useState<Date>(new Date()); // 真實的今天
  
  // 定時更新「今天」的狀態，避免跨日時過期
  useEffect(() => {
    const timer = setInterval(() => setToday(new Date()), 60000 * 60);
    return () => clearInterval(timer);
  }, []);
  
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

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [aiAdvice, setAiAdvice] = useState<string>('');
  const [loadingAdvice, setLoadingAdvice] = useState(false);
  const [isInstallPromptVisible, setIsInstallPromptVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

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

  // PWA Install Prompt Handler
  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallPromptVisible(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallClick = () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then((choiceResult: any) => {
        if (choiceResult.outcome === 'accepted') {
          console.log('User accepted the install prompt');
        }
        setDeferredPrompt(null);
        setIsInstallPromptVisible(false);
      });
    }
  };

  // --- Logic ---

  const sortedPeriods = useMemo(() => {
    return [...periods].sort((a, b) => compareAsc(parseISO(a.startDate), parseISO(b.startDate)));
  }, [periods]);

  const lastPeriod = sortedPeriods.length > 0 ? sortedPeriods[sortedPeriods.length - 1] : undefined;

  const predictedNextDate = useMemo(() => {
    if (!lastPeriod) return null;
    return addDays(parseISO(lastPeriod.startDate), settings.cycleLength);
  }, [lastPeriod, settings.cycleLength]);

  const daysUntilNextPeriod = useMemo(() => {
    if (!predictedNextDate) return null;
    return differenceInDays(predictedNextDate, today);
  }, [predictedNextDate, today]);

  // Logic for the SELECTED date context (for Calendar display)
  const selectedDateContext = useMemo(() => {
    const sDate = startOfDay(selectedDate);
    // Find period active on selected date
    const activePeriod = periods.find(p => 
      isWithinInterval(sDate, { start: parseISO(p.startDate), end: endOfDay(parseISO(p.endDate)) })
    );

    if (activePeriod) {
      return {
        isPeriod: true,
        cycleDay: differenceInDays(sDate, parseISO(activePeriod.startDate)) + 1,
        periodData: activePeriod
      };
    }

    // Find the latest period BEFORE selected date
    const pastPeriods = periods.filter(p => isBefore(parseISO(p.startDate), addDays(sDate, 1)));
    if (pastPeriods.length > 0) {
      pastPeriods.sort((a, b) => compareDesc(parseISO(a.startDate), parseISO(b.startDate)));
      const latest = pastPeriods[0];
      return {
        isPeriod: false,
        cycleDay: differenceInDays(sDate, parseISO(latest.startDate)) + 1,
        periodData: latest
      };
    }

    return { isPeriod: false, cycleDay: 1, periodData: undefined };
  }, [periods, selectedDate]);

  // Logic for TODAY'S context (for AI Advice)
  const todayContext = useMemo(() => {
    const tDate = startOfDay(today);
    const activePeriod = periods.find(p => 
      isWithinInterval(tDate, { start: parseISO(p.startDate), end: endOfDay(parseISO(p.endDate)) })
    );

    if (activePeriod) {
      return {
        isPeriod: true,
        cycleDay: differenceInDays(tDate, parseISO(activePeriod.startDate)) + 1,
        periodData: activePeriod
      };
    }

    const pastPeriods = periods.filter(p => isBefore(parseISO(p.startDate), addDays(tDate, 1)));
    if (pastPeriods.length > 0) {
      pastPeriods.sort((a, b) => compareDesc(parseISO(a.startDate), parseISO(b.startDate)));
      const latest = pastPeriods[0];
      return {
        isPeriod: false,
        cycleDay: differenceInDays(tDate, parseISO(latest.startDate)) + 1,
        periodData: latest
      };
    }
    return { isPeriod: false, cycleDay: 1, periodData: undefined };
  }, [periods, today]);


  // Fetch Smart Advice (Always for TODAY)
  useEffect(() => {
    let isMounted = true;
    const fetchAdvice = async () => {
      setLoadingAdvice(true);
      // AI Always looks at TODAY's symptoms
      const todayStr = format(today, 'yyyy-MM-dd');
      const log = symptoms.find(s => s.date === todayStr);
      
      const advice = await getAIAdvice(
        today,  // Always pass today
        todayContext.periodData, 
        log, 
        todayContext.cycleDay, 
        todayContext.isPeriod,
        settings.name
      );
      
      if (isMounted) {
        setAiAdvice(advice);
        setLoadingAdvice(false);
      }
    };

    // Update advice when symptoms change or tab switches to calendar
    if (activeTab === AppTab.CALENDAR) {
       // Debounce slightly to simulate thinking
       const timer = setTimeout(fetchAdvice, 300);
       return () => clearTimeout(timer);
    }
    return () => { isMounted = false; };
  }, [activeTab, today, symptoms, todayContext, settings.name]); 

  // --- Handlers ---

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date);
  };

  const handlePeriodToggle = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd');

    const exactStartPeriodIndex = periods.findIndex(p => p.startDate === dateStr);

    if (exactStartPeriodIndex >= 0) {
      if (window.confirm('確定要刪除這筆經期紀錄嗎？')) {
        const newPeriods = [...periods];
        newPeriods.splice(exactStartPeriodIndex, 1);
        setPeriods(newPeriods);
      }
      return;
    }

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
      return;
    }

    const nearPeriodIndex = periods.findIndex(p => {
      const pStart = startOfDay(parseISO(p.startDate));
      const diff = Math.abs(differenceInDays(date, pStart));
      return diff <= 5; 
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
    } else {
      const endDate = addDays(date, settings.periodLength - 1);
      const newPeriod: PeriodCycle = {
        id: Date.now().toString(),
        startDate: dateStr,
        endDate: format(endDate, 'yyyy-MM-dd')
      };
      setPeriods([...periods, newPeriod]);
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
      alert("您的裝置不支援原生通知。");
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

  // --- Render Functions ---

  const renderContent = () => {
    switch (activeTab) {
      case AppTab.CALENDAR:
        return (
          // Calendar requires its own scrolling context
          <div className="h-full overflow-y-auto no-scrollbar scroll-smooth pb-6">
            <div className="animate-fade-in">
              {/* Install Banner */}
              {isInstallPromptVisible && (
                <div className="mx-6 mt-4 mb-2 bg-gray-800 text-white p-4 rounded-xl flex justify-between items-center shadow-lg">
                  <div className="text-sm">
                    <p className="font-bold">安裝 LunaFlow</p>
                    <p className="text-xs text-gray-300">加入主畫面，使用更方便</p>
                  </div>
                  <button 
                    onClick={handleInstallClick}
                    className="bg-rose-500 hover:bg-rose-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                  >
                    <Download size={14} /> 安裝
                  </button>
                </div>
              )}

              {/* Header Info Card */}
              <div className="bg-gradient-to-br from-rose-400 to-pink-500 rounded-3xl p-6 text-white shadow-lg mb-6 relative overflow-hidden mx-4 mt-4">
                <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10 blur-2xl"></div>
                <div className="relative z-10">
                  <div className="flex justify-between items-center mb-1">
                    <h1 className="text-sm font-medium opacity-90">
                        {isSameDay(selectedDate, today) 
                          ? (todayContext.isPeriod ? `今天是週期第 ${todayContext.cycleDay} 天` : `嗨，${settings.name}`)
                          : `${format(selectedDate, 'M月d日')} • 週期第 ${selectedDateContext.cycleDay} 天`
                        }
                    </h1>
                    {!isSameDay(selectedDate, today) && (
                      <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full">查詢歷史</span>
                    )}
                  </div>
                  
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
                  
                  {/* Smart Advice Bubble (Always shows info for TODAY) */}
                  <div className="bg-white/20 backdrop-blur-md rounded-xl p-3 text-sm leading-relaxed border border-white/30 flex gap-3 shadow-inner min-h-[60px]">
                      <Sparkles size={18} className="shrink-0 mt-0.5 text-yellow-200" />
                      <div className="w-full">
                        {loadingAdvice ? (
                          <div className="flex items-center gap-2 h-full opacity-80">
                            <span className="w-1.5 h-1.5 bg-white rounded-full animate-bounce"></span>
                            <span className="w-1.5 h-1.5 bg-white rounded-full animate-bounce delay-75"></span>
                            <span className="w-1.5 h-1.5 bg-white rounded-full animate-bounce delay-150"></span>
                            <span className="text-xs ml-1">Luna 思考中...</span>
                          </div>
                        ) : (
                          <span className="animate-fade-in">{aiAdvice || "載入建議中..."}</span>
                        )}
                      </div>
                  </div>
                </div>
              </div>

              <div className="px-4">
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
            </div>
          </div>
        );
      
      case AppTab.CHAT:
        return (
          // Chat takes full height of the main container
          <div className="h-full flex flex-col">
            <ChatInterface 
              messages={chatMessages} 
              setMessages={setChatMessages} 
              userContext={{
                name: settings.name,
                cycleDay: todayContext.cycleDay, 
                isPeriod: todayContext.isPeriod
              }}
            />
          </div>
        );

      case AppTab.SETTINGS:
        return (
          // Settings requires its own scrolling context
          <div className="h-full overflow-y-auto no-scrollbar scroll-smooth">
            <div className="p-4 pb-12 animate-fade-in space-y-4 pt-8">
              <h2 className="text-2xl font-bold text-gray-800 mb-6 px-2">設定</h2>
              
              {/* Profile Settings */}
              <div className="bg-white rounded-2xl shadow-sm p-4">
                <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2">
                  <Sparkles size={18} /> 個人檔案
                </h3>
                <div className="flex justify-between items-center">
                  <label className="text-gray-600">妳的暱稱</label>
                  <input 
                      type="text" 
                      value={settings.name} 
                      onChange={(e) => setSettings({...settings, name: e.target.value})}
                      placeholder="妳"
                      className="w-24 bg-gray-50 border border-gray-200 rounded-lg p-2 text-center focus:ring-2 focus:ring-pink-300 outline-none transition-all"
                  />
                </div>
                <p className="text-xs text-gray-400 mt-2">Luna 會用這個名字稱呼妳喔 ❤️</p>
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
              </div>
              
              {/* Info */}
              <div className="text-center text-xs text-gray-400 mt-8">
                  <p>LunaFlow 智能助手</p>
                  <p>離線版 v5.3 • 無縫 UI</p>
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    // Root container: Full viewport height, flex column
    <div className="h-[100dvh] bg-pink-50 max-w-md mx-auto relative shadow-2xl flex flex-col overflow-hidden">
      
      {/* Main Content Area: Takes up all available space above the nav */}
      <main className="flex-1 relative overflow-hidden w-full">
        {renderContent()}
      </main>

      {/* Bottom Navigation: Natural stack flow (not fixed), ensures no gap with chat input */}
      <nav className="w-full bg-white/95 backdrop-blur-sm border-t border-gray-100 pb-safe pt-2 px-6 flex justify-between items-center text-gray-400 z-50 shrink-0">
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
          </div>
          <span className="text-[10px] font-medium">智能助理</span>
        </button>

        <button 
          onClick={() => setActiveTab(AppTab.SETTINGS)}
          className={`flex flex-col items-center gap-1 p-2 transition-colors cursor-pointer ${activeTab === AppTab.SETTINGS ? 'text-rose-500' : 'hover:text-rose-300'}`}
        >
          <SettingsIcon size={24} strokeWidth={activeTab === AppTab.SETTINGS ? 2.5 : 2} />
          <span className="text-[10px] font-medium">設定</span>
        </button>
      </nav>
      
    </div>
  );
};

export default App;
