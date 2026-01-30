
import React, { useState, useMemo } from 'react';
import { 
  format, 
  endOfMonth, 
  endOfWeek, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay, 
  addDays,
  addMonths,
  isWithinInterval,
  startOfMonth as startOfMonthFn, // Rename to avoid conflict if we used mixed imports
  // startOfWeek, // Removed from destructuring
  // parseISO     // Removed from destructuring
} from 'date-fns';
// Direct imports to fix "no exported member" errors
import startOfMonth from 'date-fns/startOfMonth';
import startOfWeek from 'date-fns/startOfWeek';
// Import locale from specific path
import zhTW from 'date-fns/locale/zh-TW';
import { ChevronLeft, ChevronRight, Droplets, Trash2, Edit2 } from 'lucide-react';
import { PeriodCycle, SymptomLog } from '../types';

// Safe date parser for YYYY-MM-DD to Local Date
const parseLocalDate = (dateStr: string) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
};

interface CalendarViewProps {
  periods: PeriodCycle[];
  symptoms: SymptomLog[];
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onPeriodToggle: (date: Date) => void;
  predictedNextDate: Date | null;
}

const CalendarView: React.FC<CalendarViewProps> = ({ 
  periods, 
  symptoms, 
  selectedDate, 
  onSelectDate, 
  onPeriodToggle,
  predictedNextDate
}) => {
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart);
    const endDate = endOfWeek(monthEnd);

    return eachDayOfInterval({ start: startDate, end: endDate });
  }, [currentMonth]);

  const nextMonth = () => setCurrentMonth(prev => addMonths(prev, 1));
  const prevMonth = () => setCurrentMonth(prev => addMonths(prev, -1));

  const getDayStatus = (day: Date) => {
    const dateStr = format(day, 'yyyy-MM-dd');
    
    // Check if this day is a START date of a period
    const isStartDate = periods.some(p => p.startDate === dateStr);

    // Check if in recorded period (any day)
    const isPeriod = periods.some(p => 
      isWithinInterval(day, { start: parseLocalDate(p.startDate), end: parseLocalDate(p.endDate) })
    );

    // Check if predicted
    let isPredicted = false;
    if (predictedNextDate) {
      const predictedEnd = addDays(predictedNextDate, 6);
      isPredicted = isWithinInterval(day, { start: predictedNextDate, end: predictedEnd });
    }

    // Check symptoms
    const hasLog = symptoms.some(s => isSameDay(parseLocalDate(s.date), day));

    return { isPeriod, isStartDate, isPredicted, hasLog };
  };

  const weekDays = ['日', '一', '二', '三', '四', '五', '六'];

  // Determine button state for the selected date
  const selectedStatus = getDayStatus(selectedDate);
  
  let actionButtonConfig = {
    text: "紀錄經期開始",
    subText: "點擊按鈕標記此日為第一天",
    colorClass: "bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 shadow-rose-200 animate-pulse-slow",
    icon: <Droplets size={18} />
  };

  if (selectedStatus.isStartDate) {
    actionButtonConfig = {
      text: "刪除此筆紀錄",
      subText: "移除這段經期資料",
      colorClass: "bg-red-500 hover:bg-red-600 shadow-red-200",
      icon: <Trash2 size={18} />
    };
  } else if (selectedStatus.isPeriod) {
    actionButtonConfig = {
      text: "改為經期開始",
      subText: "修正週期，將此日設為首日",
      colorClass: "bg-rose-500 hover:bg-rose-600 shadow-rose-200",
      icon: <Edit2 size={18} />
    };
  }

  return (
    <div className="w-full bg-white rounded-3xl shadow-lg p-5 mb-6 transition-all duration-300">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <button onClick={prevMonth} className="p-2 hover:bg-pink-100 rounded-full text-pink-500 transition-colors active:scale-95">
          <ChevronLeft size={24} />
        </button>
        <h2 className="text-xl font-bold text-gray-800 tracking-wide">
          {format(currentMonth, 'yyyy年 M月', { locale: zhTW })}
        </h2>
        <button onClick={nextMonth} className="p-2 hover:bg-pink-100 rounded-full text-pink-500 transition-colors active:scale-95">
          <ChevronRight size={24} />
        </button>
      </div>

      {/* Days of Week */}
      <div className="grid grid-cols-7 mb-3">
        {weekDays.map(day => (
          <div key={day} className="text-center text-xs text-gray-400 font-bold py-1">
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-y-3 gap-x-1 mb-4">
        {calendarDays.map((day, idx) => {
          const { isPeriod, isPredicted, hasLog } = getDayStatus(day);
          const isSelected = isSameDay(day, selectedDate);
          const isCurrentMonth = isSameMonth(day, currentMonth);
          const isToday = isSameDay(day, new Date());

          let bgClass = "bg-transparent";
          let textClass = isCurrentMonth ? "text-gray-700" : "text-gray-300";

          // Base Styles
          if (isPeriod) {
            bgClass = "bg-rose-400 text-white shadow-md shadow-rose-200";
            textClass = "text-white";
          } else if (isPredicted) {
            bgClass = "bg-pink-50 border-2 border-dashed border-pink-200";
            textClass = "text-pink-400";
          }
          
          // Selection Style
          if (isSelected) {
             if (isPeriod) {
               bgClass = "bg-rose-600 text-white shadow-lg ring-2 ring-rose-300 ring-offset-2 scale-105 z-10";
             } else {
               bgClass = "bg-gray-800 text-white shadow-lg ring-2 ring-gray-200 ring-offset-2 scale-105 z-10";
               textClass = "text-white";
             }
          } else if (isToday) {
            if (!isPeriod && !isPredicted) {
               bgClass = "bg-amber-100 text-amber-700 font-bold border border-amber-300";
            } else {
               bgClass += " ring-2 ring-amber-400 ring-offset-1";
            }
          }

          return (
            <div key={idx} className="flex flex-col items-center justify-center relative">
              <button
                onClick={() => onSelectDate(day)}
                className={`
                  w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-200
                  ${bgClass} ${textClass}
                  ${isToday && !isSelected && !isPeriod && !isPredicted ? 'shadow-sm' : ''}
                `}
              >
                {format(day, 'd')}
              </button>
              {/* Dots indicators */}
              <div className="flex gap-0.5 mt-1 h-1.5 justify-center">
                {hasLog && (
                   <span className="w-1.5 h-1.5 rounded-full bg-purple-400" title="有紀錄"></span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      
      {/* Legend */}
       <div className="flex justify-center gap-4 text-[10px] text-gray-400 mb-6 flex-wrap">
          <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-400"></span> 經期</div>
          <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-pink-100 border border-pink-300 border-dashed"></span> 預測</div>
          <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-400"></span> 症狀</div>
       </div>

      {/* Action Area - Enhanced */}
      <div className="border-t border-gray-100 pt-5 animate-fade-in">
         <div className="flex justify-between items-center bg-gray-50 rounded-2xl p-4 transition-all hover:bg-gray-100 group cursor-pointer" onClick={() => onPeriodToggle(selectedDate)}>
            <div className="flex flex-col">
              <span className="text-xs text-gray-500 font-medium mb-0.5">選中日期</span>
              <span className="text-lg font-bold text-gray-800">{format(selectedDate, 'M月d日', {locale: zhTW})}</span>
              <span className="text-[10px] text-gray-400 mt-1 transition-colors group-hover:text-gray-500">{actionButtonConfig.subText}</span>
            </div>
            <button 
              className={`flex items-center gap-2 px-5 py-3 text-white rounded-xl text-sm font-bold shadow-lg transition-all transform active:scale-95 hover:shadow-xl ${actionButtonConfig.colorClass}`}
            >
              {actionButtonConfig.icon}
              {actionButtonConfig.text}
            </button>
         </div>
      </div>
      <style>{`
        @keyframes pulse-slow {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.02); opacity: 0.95; }
        }
        .animate-pulse-slow {
          animation: pulse-slow 2s infinite ease-in-out;
        }
      `}</style>
    </div>
  );
};

export default CalendarView;
