import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Calendar as CalendarIcon, 
  MessageCircleHeart, 
  Settings as SettingsIcon, 
  Bell, 
  Sparkles,
  Download,
  Cpu,
  CheckCircle2,
  AlertCircle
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
  startOfDay
} from 'date-fns';
import parseISO from 'date-fns/parseISO';

import CalendarView from './components/CalendarView';
import SymptomLogger from './components/SymptomLogger';
import ChatInterface from './components/ChatInterface';
import { getAIAdvice, initializeLocalModel, getModelStatus, ModelStatus } from './services/geminiService';
import { PeriodCycle, SymptomLog, AppTab, UserSettings, ChatMessage } from './types';

// Browser API Wrapper for Notifications
const sendNotification = (title: string, body: string) => {
  if (!("Notification" in window)) return;
  if ("vibrate" in navigator) navigator.vibrate([200, 100, 200]);
  const options = { body, icon: '/favicon.ico', tag: 'luna-notification' };
  if (Notification.permission === "granted") new Notification(title, options);
};

const App: React.FC = () => {
  // --- State ---
  const [activeTab, setActiveTab] = useState<AppTab>(AppTab.CALENDAR);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  
  const [periods, setPeriods] = useState<PeriodCycle[]>(() => {
    try { return JSON.parse(localStorage.getItem('periods') || '[]'); } catch { return []; }
  });
  const [symptoms, setSymptoms] = useState<SymptomLog[]>(() => {
    try { return JSON.parse(localStorage.getItem('symptoms') || '[]'); } catch { return []; }
  });
  const [settings, setSettings] = useState<UserSettings>(() => {
    try { return JSON.parse(localStorage.getItem('settings') || '{"cycleLength":28,"periodLength":7,"notificationsEnabled":false,"name":"妳"}'); } catch { return { cycleLength: 28, periodLength: 7, notificationsEnabled: false, name: '妳' }; }
  });

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [aiAdvice, setAiAdvice] = useState<string>('');
  const [loadingAdvice, setLoadingAdvice] = useState(false);
  
  // Model Loading State
  const [modelStatus, setModelStatus] = useState<ModelStatus>({ phase: 'idle', progress: 0, text: '等待啟動...' });
  const [isModelReady, setIsModelReady] = useState(false);
  const initRef = useRef(false);

  // --- Effects ---
  useEffect(() => { localStorage.setItem('periods', JSON.stringify(periods)); }, [periods]);
  useEffect(() => { localStorage.setItem('symptoms', JSON.stringify(symptoms)); }, [symptoms]);
  useEffect(() => { localStorage.setItem('settings', JSON.stringify(settings)); }, [settings]);

  // Init Model (One-time)
  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    const startModel = async () => {
       const status = getModelStatus();
       if (status.isLoaded) {
          setIsModelReady(true);
          return;
       }
       
       await initializeLocalModel((statusUpdate) => {
         setModelStatus(statusUpdate);
         if (statusUpdate.phase === 'done') {
           setIsModelReady(true);
         }
       });
    };
    
    // Give UI a moment to paint before blasting WebGPU
    setTimeout(startModel, 1000);
  }, []);

  // --- Logic ---
  const sortedPeriods = useMemo(() => [...periods].sort((a, b) => compareAsc(parseISO(a.startDate), parseISO(b.startDate))), [periods]);
  const currentCyclePeriod = useMemo(() => {
    const today = startOfDay(new Date());
    const pastPeriods = periods.filter(p => isBefore(parseISO(p.startDate), addDays(today, 1)));
    if (pastPeriods.length === 0) return undefined;
    pastPeriods.sort((a, b) => compareDesc(parseISO(a.startDate), parseISO(b.startDate)));
    return pastPeriods[0];
  }, [periods]);
  const lastPeriod = sortedPeriods.length > 0 ? sortedPeriods[sortedPeriods.length - 1] : undefined;
  const predictedNextDate = useMemo(() => lastPeriod ? addDays(parseISO(lastPeriod.startDate), settings.cycleLength) : null, [lastPeriod, settings.cycleLength]);
  const daysUntilNextPeriod = useMemo(() => predictedNextDate ? differenceInDays(predictedNextDate, new Date()) : null, [predictedNextDate]);
  const cycleDay = useMemo(() => {
    if (!currentCyclePeriod) return 1;
    const diff = differenceInDays(startOfDay(new Date()), startOfDay(parseISO(currentCyclePeriod.startDate)));
    return diff >= 0 ? diff + 1 : 1; 
  }, [currentCyclePeriod]);
  const isPeriodToday = useMemo(() => {
    const today = startOfDay(new Date());
    return periods.some(p => isWithinInterval(today, { start: startOfDay(parseISO(p.startDate)), end: endOfDay(parseISO(p.endDate)) }));
  }, [periods]);

  // Fetch AI Advice when model ready
  useEffect(() => {
    let isMounted = true;
    const fetchAdvice = async () => {
      if (!isModelReady || aiAdvice) return;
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
  }, [activeTab, isModelReady, currentCyclePeriod, cycleDay]);

  // --- Handlers (Keep existing) ---
  const handleDateSelect = (date: Date) => setSelectedDate(date);
  const handlePeriodToggle = (date: Date) => {
      /* Simplified for brevity - same logic as before */
      const dateStr = format(date, 'yyyy-MM-dd');
      const idx = periods.findIndex(p => p.startDate === dateStr);
      if (idx >= 0) {
          if(confirm('刪除?')) { const n = [...periods]; n.splice(idx,1); setPeriods(n); setAiAdvice(''); }
      } else {
          setPeriods([...periods, { id: Date.now().toString(), startDate: dateStr, endDate: format(addDays(date, settings.periodLength-1), 'yyyy-MM-dd') }]);
          setAiAdvice('');
      }
  };
  const handleUpdateSymptom = (log: SymptomLog) => {
    const idx = symptoms.findIndex(s => s.date === log.date);
    let n = [...symptoms];
    if (log.symptoms.length===0 && log.mood.length===0) { if(idx>=0) n.splice(idx,1); }
    else { if(idx>=0) n[idx]=log; else n.push(log); }
    setSymptoms(n);
  };

  // --- Render Components ---
  const LoadingBar = () => (
    <div className="fixed bottom-20 left-4 right-4 bg-white p-3 rounded-xl shadow-xl border border-rose-100 z-50 animate-fade-in">
        <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-bold text-gray-600 flex items-center gap-2">
                <Download size={14} className="animate-bounce text-rose-500" />
                正在初始化 AI 腦袋 (Qwen2-0.5B)...
            </span>
            <span className="text-xs text-rose-500 font-mono">{Math.round(modelStatus.progress * 100)}%</span>
        </div>
        <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
            <div 
                className="bg-rose-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${modelStatus.progress * 100}%` }}
            ></div>
        </div>
        <p className="text-[10px] text-gray-400 mt-1 truncate">{modelStatus.text}</p>
    </div>
  );

  const renderContent = () => {
    switch (activeTab) {
      case AppTab.CALENDAR:
        return (
          <div className="pb-24 animate-fade-in">
            <div className="bg-gradient-to-br from-rose-400 to-pink-500 rounded-3xl p-6 text-white shadow-lg mb-6 relative overflow-hidden">
               <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10 blur-2xl"></div>
               <div className="relative z-10">
                 <h1 className="text-sm font-medium opacity-90 mb-1">{currentCyclePeriod ? `週期第 ${cycleDay} 天` : '歡迎使用'}</h1>
                 <div className="flex items-baseline gap-2 mb-4">
                    {daysUntilNextPeriod !== null ? <><span className="text-5xl font-bold">{daysUntilNextPeriod}</span><span className="text-lg">天後生理期</span></> : <span className="text-2xl font-bold">請記錄經期</span>}
                 </div>
                 <div className="bg-white/20 backdrop-blur-md rounded-xl p-3 text-sm leading-relaxed border border-white/30 flex gap-3 min-h-[60px]">
                    <Sparkles size={18} className="shrink-0 mt-0.5 text-yellow-200" />
                    <div>
                      {!isModelReady ? (
                         <span className="opacity-80">正在喚醒 AI 助手... (首次啟動需下載模型)</span>
                      ) : loadingAdvice ? (
                         <span className="animate-pulse">AI 正在思考妳的健康建議...</span>
                      ) : (
                         aiAdvice || "今天也要好好愛自己！"
                      )}
                    </div>
                 </div>
               </div>
            </div>
            <CalendarView periods={periods} symptoms={symptoms} selectedDate={selectedDate} onSelectDate={setSelectedDate} onPeriodToggle={handlePeriodToggle} predictedNextDate={predictedNextDate} />
            <SymptomLogger selectedDate={selectedDate} currentLog={symptoms.find(s => s.date === format(selectedDate, 'yyyy-MM-dd'))} onUpdateLog={handleUpdateSymptom} />
          </div>
        );
      
      case AppTab.CHAT:
        return (
          <div className="h-[calc(100vh-80px)] pb-24 relative">
            {!isModelReady && (
                <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-10 flex flex-col items-center justify-center p-6 text-center">
                    <Download className="w-12 h-12 text-rose-300 mb-4 animate-bounce" />
                    <h3 className="font-bold text-gray-700">AI 準備中</h3>
                    <p className="text-sm text-gray-500 mt-2">首次使用需要下載輕量模型 (約 350MB)。<br/>完成後即可離線使用。</p>
                    <div className="w-full max-w-[200px] mt-4 bg-gray-200 h-1.5 rounded-full overflow-hidden">
                        <div className="h-full bg-rose-400 transition-all duration-300" style={{width: `${modelStatus.progress * 100}%`}}></div>
                    </div>
                </div>
            )}
            <ChatInterface messages={chatMessages} setMessages={setChatMessages} />
          </div>
        );

      case AppTab.SETTINGS:
        return (
          <div className="p-4 pb-24 animate-fade-in space-y-4">
             <h2 className="text-2xl font-bold text-gray-800 mb-6">設定</h2>
             
             {/* Model Status Card */}
             <div className="bg-white rounded-2xl shadow-sm p-4 border border-rose-100">
               <h3 className="font-bold text-gray-700 mb-3 flex items-center gap-2">
                 <Cpu size={18} className="text-rose-500" /> 本地模型狀態
               </h3>
               <div className="flex items-center gap-3 bg-gray-50 p-3 rounded-xl">
                 {isModelReady ? <CheckCircle2 className="text-green-500" size={24} /> : <Download className="text-amber-500 animate-pulse" size={24} />}
                 <div>
                    <p className="text-sm font-bold text-gray-700">{isModelReady ? "模型已就緒" : "模型下載/載入中"}</p>
                    <p className="text-xs text-gray-500 font-mono mt-0.5">Qwen2-0.5B-Instruct (int4)</p>
                 </div>
               </div>
               {!isModelReady && (
                   <div className="mt-3 text-xs text-gray-400">
                       進度: {Math.round(modelStatus.progress * 100)}% <br/>
                       狀態: {modelStatus.text}
                   </div>
               )}
               <p className="text-[10px] text-gray-400 mt-3 pt-3 border-t border-gray-100">
                  此 APP 使用 WebGPU 技術在您的手機上直接運行 AI，資料完全隱私，無須上傳雲端。
               </p>
             </div>

             <div className="bg-white rounded-2xl shadow-sm p-4">
               <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2"><SettingsIcon size={18} /> 週期設定</h3>
               <div className="space-y-4">
                 <div className="flex justify-between items-center"><label>週期長度</label><input type="number" value={settings.cycleLength} onChange={e=>setSettings({...settings, cycleLength: +e.target.value})} className="w-16 bg-gray-50 border rounded p-2 text-center"/></div>
               </div>
             </div>
          </div>
        );
      default: return null;
    }
  };

  return (
    <div className="min-h-screen bg-pink-50 max-w-md mx-auto relative shadow-2xl overflow-hidden">
      <main className="h-full overflow-y-auto no-scrollbar pt-4 px-4">{renderContent()}</main>
      
      {/* Progress Bar Toast for Calendar Tab */}
      {!isModelReady && activeTab !== AppTab.CHAT && <LoadingBar />}

      <nav className="fixed bottom-0 w-full max-w-md bg-white border-t border-gray-100 pb-safe pt-2 px-6 flex justify-between items-center text-gray-400 z-50">
        <button onClick={() => setActiveTab(AppTab.CALENDAR)} className={`flex flex-col items-center gap-1 p-2 ${activeTab === AppTab.CALENDAR ? 'text-rose-500' : ''}`}><CalendarIcon size={24} /><span className="text-[10px]">日曆</span></button>
        <button onClick={() => setActiveTab(AppTab.CHAT)} className={`flex flex-col items-center gap-1 p-2 ${activeTab === AppTab.CHAT ? 'text-rose-500' : ''}`}><MessageCircleHeart size={24} /><span className="text-[10px]">AI 閨蜜</span></button>
        <button onClick={() => setActiveTab(AppTab.SETTINGS)} className={`flex flex-col items-center gap-1 p-2 ${activeTab === AppTab.SETTINGS ? 'text-rose-500' : ''}`}><SettingsIcon size={24} /><span className="text-[10px]">設定</span></button>
      </nav>
      <div className="h-20"></div>
    </div>
  );
};

export default App;