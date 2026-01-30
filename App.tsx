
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
  // parseISO, // Removed
  // startOfDay // Removed
} from 'date-fns';
import startOfDay from 'date-fns/startOfDay';

import CalendarView from './components/CalendarView';
import SymptomLogger from './components/SymptomLogger';
import ChatInterface from './components/ChatInterface';
import { getAIAdvice } from './services/geminiService';
import { PeriodCycle, SymptomLog, AppTab, UserSettings, ChatMessage } from './types';

// Safe date parser for YYYY-MM-DD to Local Date
const parseLocalDate = (dateStr: string) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const App: React.FC = () => {
  // --- State ---
  const [activeTab, setActiveTab] = useState<AppTab>(AppTab.CALENDAR);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [today, setToday] = useState<Date>(new Date());
  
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

  // --- Logic & Prediction ---

  const sortedPeriods = useMemo(() => {
    return [...periods].sort((a, b) => compareAsc(parseLocalDate(a.startDate), parseLocalDate(b.startDate)));
  }, [periods]);

  const lastPeriod = sortedPeriods.length > 0 ? sortedPeriods[sortedPeriods.length - 1] : undefined;

  const predictedNextDate = useMemo(() => {
    if (!lastPeriod) return null;
    return addDays(parseLocalDate(lastPeriod.startDate), settings.cycleLength);
  }, [lastPeriod, settings.cycleLength]);

  const daysUntilNextPeriod = useMemo(() => {
    if (!predictedNextDate) return null;
    return differenceInDays(predictedNextDate, today);
  }, [predictedNextDate, today]);

  // --- Notification Scheduler (Service Worker Integration) ---
  useEffect(() => {
    // 當設定開啟、或預測日期改變時，通知 Service Worker 更新排程
    if (settings.notificationsEnabled && predictedNextDate && 'serviceWorker' in navigator && navigator.serviceWorker.controller) {
      const targetDateStr = format(predictedNextDate, 'yyyy-MM-dd');
      
      // 傳送訊息給 SW
      navigator.serviceWorker.controller.postMessage({
        type: 'SCHEDULE_NOTIFICATION',
        payload: {
          targetDate: targetDateStr,
          daysBefore: 2, // 提前2天通知
          title: 'LunaFlow 溫馨提醒',
          body: `親愛的，預計月經將在 2 天後 (${format(predictedNextDate, 'M/d')}) 來臨，記得準備衛生用品喔！`
        }
      });
    }
  }, [settings.notificationsEnabled, predictedNextDate]);

  // Logic for the SELECTED date context
  const selectedDateContext = useMemo(() => {
    const sDate = startOfDay(selectedDate);
    const activePeriod = periods.find(p => 
      isWithinInterval(sDate, { start: parseLocalDate(p.startDate), end: endOfDay(parseLocalDate(p.endDate)) })
    );

    if (activePeriod) {
      return {
        isPeriod: true,
        cycleDay: differenceInDays(sDate, parseLocalDate(activePeriod.startDate)) + 1,
        periodData: activePeriod
      };
    }

    const pastPeriods = periods.filter(p => isBefore(parseLocalDate(p.startDate), addDays(sDate, 1)));
    if (pastPeriods.length > 0) {
      pastPeriods.sort((a, b) => compareDesc(parseLocalDate(a.startDate), parseLocalDate(b.startDate)));
      const latest = pastPeriods[0];
      return {
        isPeriod: false,
        cycleDay: differenceInDays(sDate, parseLocalDate(latest.startDate)) + 1,
        periodData: latest
      };
    }

    return { isPeriod: false, cycleDay: 1, periodData: undefined };
  }, [periods, selectedDate]);

  // Logic for TODAY'S context
  const todayContext = useMemo(() => {
    const tDate = startOfDay(today);
    const activePeriod = periods.find(p => 
      isWithinInterval(tDate, { start: parseLocalDate(p.startDate), end: endOfDay(parseLocalDate(p.endDate)) })
    );

    if (activePeriod) {
      return {
        isPeriod: true,
        cycleDay: differenceInDays(tDate, parseLocalDate(activePeriod.startDate)) + 1,
        periodData: activePeriod
      };
    }

    const pastPeriods = periods.filter(p => isBefore(parseLocalDate(p.startDate), addDays(tDate, 1)));
    if (pastPeriods.length > 0) {
      pastPeriods.sort((a, b) => compareDesc(parseLocalDate(a.startDate), parseLocalDate(b.startDate)));
      const latest = pastPeriods[0];
      return {
        isPeriod: false,
        cycleDay: differenceInDays(tDate, parseLocalDate(latest.startDate)) + 1,
        periodData: latest
      };
    }
    return { isPeriod: false, cycleDay: 1, periodData: undefined };
  }, [periods, today]);

  // Fetch Smart Advice
  useEffect(() => {
    let isMounted = true;
    const fetchAdvice = async () => {
      setLoadingAdvice(true);
      const todayStr = format(today, 'yyyy-MM-dd');
      const log = symptoms.find(s => s.date === todayStr);
      
      const advice = await getAIAdvice(
        today,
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

    if (activeTab === AppTab.CALENDAR) {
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
        start: startOfDay(parseLocalDate(p.startDate)), 
        end: endOfDay(parseLocalDate(p.endDate)) 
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
      const pStart = startOfDay(parseLocalDate(p.startDate));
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
      if (existingIndex >= 0) newSymptoms.splice(existingIndex, 1);
    } else {
      if (existingIndex >= 0) newSymptoms[existingIndex] = log;
      else newSymptoms.push(log);
    }
    setSymptoms(newSymptoms);
  };

  // Robust Notification Handler
  const toggleNotifications = () => {
    if (!("Notification" in window)) {
      alert("您的裝置不支援通知功能。");
      return;
    }

    // Always request permission if not explicitly granted
    if (Notification.permission !== 'granted') {
      Notification.requestPermission().then((permission) => {
        if (permission === "granted") {
          setSettings(prev => ({...prev, notificationsEnabled: true}));
          // Send a test notification
          new Notification("通知已啟用", {
             body: "LunaFlow 將會為您追蹤生理週期",
             icon: "/icon.png",
             vibrate: [200], // Short vibration
             tag: 'luna-test'
          } as any);
        } else {
          setSettings(prev => ({...prev, notificationsEnabled: false}));
          alert("請在設定中允許通知權限，才能收到經期提醒。");
        }
      });
    } else {
      // Permission already granted, just toggle logic
      setSettings(prev => ({...prev, notificationsEnabled: !prev.notificationsEnabled}));
    }
  };

  const simulateUpcomingNotification = () => {
     if (Notification.permission === 'granted') {
       // Using Service Worker to show notification ensures it works like background notifications
       if ('serviceWorker' in navigator && navigator.serviceWorker.ready) {
         navigator.serviceWorker.ready.then(registration => {
           registration.showNotification("LunaFlow 溫馨提醒", {
             body: "預計月經將在 2 天後來臨，記得準備衛生用品喔！",
             icon: '/icon.png',
             vibrate: [200], // Short vibration
             tag: 'luna-simulation'
           } as any);
         });
       } else {
         new Notification("LunaFlow 溫馨提醒", {
           body: "預計月經將在 2 天後來臨，記得準備衛生用品喔！",
           icon: '/icon.png',
           vibrate: [200]
         } as any);
       }
     } else {
       toggleNotifications();
     }
  };

  // --- Render Functions ---

  const renderContent = () => {
    switch (activeTab) {
      case AppTab.CALENDAR:
        return (
          <div className="h-full overflow-y-auto no-scrollbar scroll-smooth pb-6">
            <div className="animate-fade-in">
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
          <div className="h-full overflow-y-auto no-scrollbar scroll-smooth">
            <div className="p-4 pb-12 animate-fade-in space-y-4 pt-8">
              <h2 className="text-2xl font-bold text-gray-800 mb-6 px-2">設定</h2>
              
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
              </div>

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
                <p className="text-xs text-gray-400 mb-4">開啟後，Luna 將在經期前 2 天發送提醒。App 需保持背景執行以接收通知。</p>
                
                <button 
                  onClick={simulateUpcomingNotification}
                  className="w-full py-3 bg-pink-100 text-pink-600 rounded-xl text-sm font-bold hover:bg-pink-200 transition-colors active:scale-95 cursor-pointer"
                >
                  測試通知 (立即觸發)
                </button>
              </div>
              
              <div className="text-center text-xs text-gray-400 mt-8">
                  <p>LunaFlow 智能助手</p>
                  <p>離線版 v5.4 • Android 優化</p>
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="h-[100dvh] bg-pink-50 max-w-md mx-auto relative shadow-2xl flex flex-col overflow-hidden">
      <main className="flex-1 relative overflow-hidden w-full">
        {renderContent()}
      </main>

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
