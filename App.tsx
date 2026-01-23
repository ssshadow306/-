import React, { useState, useEffect, useMemo } from 'react';
import { 
  Calendar as CalendarIcon, 
  MessageCircleHeart, 
  Settings as SettingsIcon, 
  Bell, 
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  ShieldAlert
} from 'lucide-react';
import { 
  addDays, 
  format, 
  differenceInDays, 
  isWithinInterval, 
  isBefore, 
  compareAsc, 
  compareDesc, 
  endOfDay,
  startOfDay,
  parseISO
} from 'date-fns';
import { zhTW } from 'date-fns/locale';

import CalendarView from './components/CalendarView';
import SymptomLogger from './components/SymptomLogger';
import ChatInterface from './components/ChatInterface';
import { getAIAdvice } from './services/geminiService';
import { PeriodCycle, SymptomLog, AppTab, UserSettings, ChatMessage } from './types';

// Browser API Wrapper for Notifications
const sendNotification = (title: string, body: string) => {
  if (!("Notification" in window)) return;
  if ("vibrate" in navigator) navigator.vibrate([200, 100, 200]);
  
  const options = {
    body,
    icon: '/favicon.ico',
    tag: 'luna-notification',
  };

  if (Notification.permission === "granted") {
    new Notification(title, options);
  }
};

const App: React.FC = () => {
  // --- State ---
  const [activeTab, setActiveTab] = useState<AppTab>(AppTab.CALENDAR);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  
  // Safe check for API Key existence without crashing if process is undefined
  const hasApiKey = useMemo(() => {
    try {
      return typeof process !== 'undefined' && process.env && process.env.API_KEY && process.env.API_KEY.length > 0;
    } catch (e) {
      return false;
    }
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

  // Confirmation Modal State
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    step: 1 | 2;
    action: 'add' | 'delete' | 'edit' | null;
    targetDate: Date | null;
  }>({ isOpen: false, step: 1, action: null, targetDate: null });

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [aiAdvice, setAiAdvice] = useState<string>('');
  const [loadingAdvice, setLoadingAdvice] = useState(false);

  // --- Effects ---
  useEffect(() => { localStorage.setItem('periods', JSON.stringify(periods)); }, [periods]);
  useEffect(() => { localStorage.setItem('symptoms', JSON.stringify(symptoms)); }, [symptoms]);
  useEffect(() => { localStorage.setItem('settings', JSON.stringify(settings)); }, [settings]);

  // --- Logic ---
  const sortedPeriods = useMemo(() => {
    return [...periods].sort((a, b) => compareAsc(parseISO(a.startDate), parseISO(b.startDate)));
  }, [periods]);

  const currentCyclePeriod = useMemo(() => {
    const today = startOfDay(new Date());
    const pastPeriods = periods.filter(p => isBefore(parseISO(p.startDate), addDays(today, 1)));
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
    return differenceInDays(predictedNextDate, new Date());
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

  useEffect(() => {
    let isMounted = true;
    const fetchAdvice = async () => {
      if (!hasApiKey) {
        setAiAdvice("⚠️ 請至設定確認 API Key 狀態");
        return;
      }
      setLoadingAdvice(true);
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const todayLog = symptoms.find(s => s.date === todayStr);
      const advice = await getAIAdvice(new Date(), currentCyclePeriod, todayLog, cycleDay, isPeriodToday);
      if (isMounted) {
        setAiAdvice(advice);
        setLoadingAdvice(false);
      }
    };
    if (activeTab === AppTab.CALENDAR) fetchAdvice();
    return () => { isMounted = false; };
  }, [activeTab, currentCyclePeriod, cycleDay, isPeriodToday, hasApiKey]); 

  // --- Handlers ---
  const handleDateSelect = (date: Date) => setSelectedDate(date);

  const initiatePeriodToggle = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    let action: 'add' | 'delete' | 'edit' = 'add';

    const exactStartPeriodIndex = periods.findIndex(p => p.startDate === dateStr);
    if (exactStartPeriodIndex >= 0) {
      action = 'delete';
    } else {
      const overlappingPeriodIndex = periods.findIndex(p => 
        isWithinInterval(date, { 
          start: startOfDay(parseISO(p.startDate)), 
          end: endOfDay(parseISO(p.endDate)) 
        })
      );
      if (overlappingPeriodIndex >= 0) {
        action = 'edit';
      }
    }

    // Start Confirmation Flow
    setConfirmState({
      isOpen: true,
      step: 1,
      action: action,
      targetDate: date
    });
  };

  const executePeriodAction = () => {
    const { action, targetDate } = confirmState;
    if (!targetDate || !action) return;

    const dateStr = format(targetDate, 'yyyy-MM-dd');
    let newPeriods = [...periods];

    if (action === 'delete') {
      const idx = periods.findIndex(p => p.startDate === dateStr);
      if (idx >= 0) newPeriods.splice(idx, 1);
    } else if (action === 'edit' || action === 'add') {
      const idx = periods.findIndex(p => 
        isWithinInterval(targetDate, { 
          start: startOfDay(parseISO(p.startDate)), 
          end: endOfDay(parseISO(p.endDate)) 
        })
      );
      
      const endDate = addDays(targetDate, settings.periodLength - 1);
      const newRecord: PeriodCycle = {
        id: idx >= 0 ? periods[idx].id : Date.now().toString(),
        startDate: dateStr,
        endDate: format(endDate, 'yyyy-MM-dd')
      };

      if (idx >= 0) newPeriods[idx] = newRecord;
      else {
        const nearIdx = periods.findIndex(p => Math.abs(differenceInDays(targetDate, startOfDay(parseISO(p.startDate)))) <= 5);
        if (nearIdx >= 0) newPeriods[nearIdx] = newRecord; 
        else newPeriods.push(newRecord);
      }
    }

    setPeriods(newPeriods);
    setAiAdvice('');
    setConfirmState({ isOpen: false, step: 1, action: null, targetDate: null });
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

  const toggleNotifications = async () => {
    if (!("Notification" in window)) {
      alert("不支援原生通知");
      return;
    }
    if (!settings.notificationsEnabled) {
      if (Notification.permission === 'granted') {
         setSettings(prev => ({...prev, notificationsEnabled: true}));
         sendNotification("通知已開啟", "LunaFlow 將提醒妳。");
      } else {
         const permission = await Notification.requestPermission();
         if (permission === 'granted') {
            setSettings(prev => ({...prev, notificationsEnabled: true}));
         }
      }
    } else {
      setSettings(prev => ({...prev, notificationsEnabled: false}));
    }
  };

  // --- Render ---
  const renderContent = () => {
    switch (activeTab) {
      case AppTab.CALENDAR:
        return (
          <div className="pb-24 animate-fade-in">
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
                 <div className="bg-white/20 backdrop-blur-md rounded-xl p-3 text-sm leading-relaxed border border-white/30 flex gap-3">
                    <Sparkles size={18} className="shrink-0 mt-0.5 text-yellow-200" />
                    <div>{loadingAdvice ? "生成建議中..." : aiAdvice || "今天也要開心喔！"}</div>
                 </div>
               </div>
            </div>
            <CalendarView 
              periods={periods}
              symptoms={symptoms}
              selectedDate={selectedDate}
              onSelectDate={handleDateSelect}
              onPeriodToggle={initiatePeriodToggle}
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
        return <div className="h-[calc(100vh-80px)] pb-24"><ChatInterface messages={chatMessages} setMessages={setChatMessages} /></div>;
      case AppTab.SETTINGS:
        return (
          <div className="p-4 pb-24 animate-fade-in space-y-4">
             <h2 className="text-2xl font-bold text-gray-800 mb-6">設定</h2>
             
             {/* API Key Status Indicator */}
             <div className={`rounded-2xl shadow-sm p-4 flex items-center justify-between ${hasApiKey ? 'bg-green-50 border border-green-100' : 'bg-red-50 border border-red-100'}`}>
                <div className="flex items-center gap-3">
                  {hasApiKey ? <ShieldCheck className="text-green-500" size={24} /> : <ShieldAlert className="text-red-500" size={24} />}
                  <div>
                    <h3 className={`font-bold ${hasApiKey ? 'text-green-700' : 'text-red-700'}`}>
                      {hasApiKey ? 'AI 功能已就緒' : 'API Key 未偵測到'}
                    </h3>
                    <p className={`text-xs mt-0.5 ${hasApiKey ? 'text-green-600' : 'text-red-600'}`}>
                      {hasApiKey 
                        ? '環境變數設定正確，AI 功能可正常使用。' 
                        : '請檢查 Netlify "Environment variables" 設定 (API_KEY) 並重新部署 (Rebuild)。'}
                    </p>
                  </div>
                </div>
             </div>
             
             <div className="bg-white rounded-2xl shadow-sm p-4">
               <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2"><SettingsIcon size={18} /> 週期設定</h3>
               <div className="space-y-4">
                 <div className="flex justify-between items-center">
                   <label className="text-gray-600">週期長度 (天)</label>
                   <input type="number" value={settings.cycleLength} onChange={(e) => setSettings({...settings, cycleLength: parseInt(e.target.value) || 28})} className="w-16 bg-gray-50 border rounded-lg p-2 text-center" />
                 </div>
                 <div className="flex justify-between items-center">
                   <label className="text-gray-600">經期長度 (天)</label>
                   <input type="number" value={settings.periodLength} onChange={(e) => setSettings({...settings, periodLength: parseInt(e.target.value) || 7})} className="w-16 bg-gray-50 border rounded-lg p-2 text-center" />
                 </div>
               </div>
             </div>

             <div className="bg-white rounded-2xl shadow-sm p-4">
               <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2"><Bell size={18} /> 通知設定</h3>
               <div className="flex justify-between items-center">
                 <span className="text-gray-600">開啟經期提醒</span>
                 <button onClick={toggleNotifications} className={`w-12 h-6 rounded-full relative transition-colors ${settings.notificationsEnabled ? 'bg-rose-500' : 'bg-gray-300'}`}>
                   <span className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.notificationsEnabled ? 'left-7' : 'left-1'}`}></span>
                 </button>
               </div>
             </div>
             <div className="bg-white rounded-2xl shadow-sm p-4">
                <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2">關於</h3>
                <p className="text-sm text-gray-500">LunaFlow v3.5</p>
                <p className="text-xs text-gray-400 mt-1">資料僅存於本機。</p>
             </div>
          </div>
        );
      default: return null;
    }
  };

  return (
    <div className="min-h-screen bg-pink-50 max-w-md mx-auto relative shadow-2xl overflow-hidden">
      <main className="h-full overflow-y-auto no-scrollbar pt-4 px-4">{renderContent()}</main>

      {/* Strict Confirmation Modal */}
      {confirmState.isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl transform transition-all scale-100">
            {confirmState.step === 1 ? (
              <>
                <div className="flex justify-center mb-4">
                   <div className="w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center text-rose-500">
                     <AlertCircle size={28} />
                   </div>
                </div>
                <h3 className="text-xl font-bold text-center text-gray-800 mb-2">日期確認</h3>
                <p className="text-center text-gray-600 mb-6">
                  您選擇的日期是 <span className="text-rose-600 font-bold text-lg">{confirmState.targetDate && format(confirmState.targetDate, 'yyyy年 M月 d日', {locale: zhTW})}</span><br/>
                  請確認日期是否正確？
                </p>
                <div className="flex gap-3">
                  <button 
                    onClick={() => setConfirmState(prev => ({ ...prev, isOpen: false }))}
                    className="flex-1 py-3 text-gray-500 font-bold bg-gray-100 rounded-xl hover:bg-gray-200"
                  >
                    取消
                  </button>
                  <button 
                    onClick={() => setConfirmState(prev => ({ ...prev, step: 2 }))}
                    className="flex-1 py-3 text-white font-bold bg-rose-500 rounded-xl hover:bg-rose-600 shadow-lg shadow-rose-200"
                  >
                    正確，下一步
                  </button>
                </div>
              </>
            ) : (
               <>
                <div className="flex justify-center mb-4">
                   <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center text-green-500">
                     <CheckCircle2 size={28} />
                   </div>
                </div>
                <h3 className="text-xl font-bold text-center text-gray-800 mb-2">最後確認</h3>
                <p className="text-center text-gray-600 mb-6">
                  系統即將
                  <span className="font-bold text-gray-800 mx-1">
                    {confirmState.action === 'add' ? '新增經期開始紀錄' : confirmState.action === 'delete' ? '刪除此經期紀錄' : '將此日修改為經期開始'}
                  </span>
                  。<br/>確定要執行嗎？
                </p>
                <div className="flex gap-3">
                  <button 
                    onClick={() => setConfirmState(prev => ({ ...prev, step: 1 }))}
                    className="flex-1 py-3 text-gray-500 font-bold bg-gray-100 rounded-xl hover:bg-gray-200"
                  >
                    返回檢查
                  </button>
                  <button 
                    onClick={executePeriodAction}
                    className="flex-1 py-3 text-white font-bold bg-green-500 rounded-xl hover:bg-green-600 shadow-lg shadow-green-200"
                  >
                    確認執行
                  </button>
                </div>
               </>
            )}
          </div>
        </div>
      )}

      <nav className="fixed bottom-0 w-full max-w-md bg-white border-t border-gray-100 pb-safe pt-2 px-6 flex justify-between items-center text-gray-400 z-50">
        <button onClick={() => setActiveTab(AppTab.CALENDAR)} className={`flex flex-col items-center gap-1 p-2 ${activeTab === AppTab.CALENDAR ? 'text-rose-500' : ''}`}>
          <CalendarIcon size={24} strokeWidth={activeTab === AppTab.CALENDAR ? 2.5 : 2} />
          <span className="text-[10px] font-medium">日曆</span>
        </button>
        <button onClick={() => setActiveTab(AppTab.CHAT)} className={`flex flex-col items-center gap-1 p-2 ${activeTab === AppTab.CHAT ? 'text-rose-500' : ''}`}>
          <MessageCircleHeart size={24} strokeWidth={activeTab === AppTab.CHAT ? 2.5 : 2} />
          <span className="text-[10px] font-medium">AI 閨蜜</span>
        </button>
        <button onClick={() => setActiveTab(AppTab.SETTINGS)} className={`flex flex-col items-center gap-1 p-2 ${activeTab === AppTab.SETTINGS ? 'text-rose-500' : ''}`}>
          <SettingsIcon size={24} strokeWidth={activeTab === AppTab.SETTINGS ? 2.5 : 2} />
          <span className="text-[10px] font-medium">設定</span>
        </button>
      </nav>
      <div className="h-20"></div>
    </div>
  );
};

export default App;