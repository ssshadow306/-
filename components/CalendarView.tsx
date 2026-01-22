import React, { useState, useMemo } from 'react';
import format from 'date-fns/format';
import endOfMonth from 'date-fns/endOfMonth';
import endOfWeek from 'date-fns/endOfWeek';
import eachDayOfInterval from 'date-fns/eachDayOfInterval';
import isSameMonth from 'date-fns/isSameMonth';
import isSameDay from 'date-fns/isSameDay';
import addDays from 'date-fns/addDays';
import isWithinInterval from 'date-fns/isWithinInterval';
import startOfMonth from 'date-fns/startOfMonth';
import startOfWeek from 'date-fns/startOfWeek';
import parseISO from 'date-fns/parseISO';
import zhTW from 'date-fns/locale/zh-TW';
import { ChevronLeft, ChevronRight, Droplets, Calendar as CalendarIcon, Trash2, Edit2 } from 'lucide-react';
import { PeriodCycle, SymptomLog } from '../types';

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

  const nextMonth = () => setCurrentMonth(addDays(currentMonth, 32));
  const prevMonth = () => setCurrentMonth(addDays(currentMonth, -32));

  const getDayStatus = (day: Date) => {
    const dateStr = format(day, 'yyyy-MM-dd');
    
    // Find specifically if this day is a START date of a period
    // Use string comparison to match App.tsx logic exactly
    const isStartDate = periods.some(p => p.startDate === dateStr);

    // Check if in recorded period (any day)
    const isPeriod = periods.some(p => 
      isWithinInterval(day, { start: parseISO(p.startDate), end: parseISO(p.endDate) })
    );

    // Check if predicted
    let isPredicted = false;
    if (predictedNextDate) {
      const predictedEnd = addDays(predictedNextDate, 6);
      isPredicted = isWithinInterval(day, { start: predictedNextDate, end: predictedEnd });
    }

    // Check symptoms
    const hasLog = symptoms.some(s => isSameDay(parseISO(s.date), day));

    return { isPeriod, isStartDate, isPredicted, hasLog };
  };

  const weekDays = ['日', '一', '二', '三', '四', '五', '六'];

  // Determine button state for the selected date
  const selectedStatus = getDayStatus(selectedDate);
  
  let actionButtonConfig = {
    text: "經期開始",
    colorClass: "bg-rose-500 hover:bg-rose-600 shadow-rose-200",
    icon: <Droplets size={16} />
  };

  if (selectedStatus.isStartDate) {
    // If selecting the exact start date -> Delete option
    actionButtonConfig = {
      text: "刪除紀錄",
      colorClass: "bg-red-500 hover:bg-red-600 shadow-red-200",
      icon: <Trash2 size={16} />
    };
  } else if (selectedStatus.isPeriod) {
    // If inside a period but NOT start date -> Modify option
    actionButtonConfig = {
      text: "改為經期開始",
      colorClass: "bg-rose-500 hover:bg-rose-600 shadow-rose-200",
      icon: <Edit2 size={16} />
    };
  }

  return (
    <div className="w-full bg-white rounded-3xl shadow-lg p-4 mb-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-4">
        <button onClick={prevMonth} className="p-2 hover:bg-pink-100 rounded-full text-pink-500 transition-colors">
          <ChevronLeft size={24} />
        </button>
        <h2 className="text-xl font-bold text-gray-800">
          {format(currentMonth, 'yyyy年 MM月', { locale: zhTW })}
        </h2>
        <button onClick={nextMonth} className="p-2 hover:bg-pink-100 rounded-full text-pink-500 transition-colors">
          <ChevronRight size={24} />
        </button>
      </div>

      {/* Days of Week */}
      <div className="grid grid-cols-7 mb-2">
        {weekDays.map(day => (
          <div key={day} className="text-center text-xs text-gray-400 font-medium py-1">
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-y-2 gap-x-1">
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
            bgClass = "bg-pink-100 border-2 border-dashed border-pink-300";
            textClass = "text-pink-600";
          }
          
          // Selection Style (Overrides base styles but keeps context)
          if (isSelected) {
             if (isPeriod) {
               bgClass = "bg-rose-600 text-white shadow-lg ring-2 ring-rose-300 ring-offset-2 scale-105";
             } else {
               bgClass = "bg-gray-800 text-white shadow-lg scale-105";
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
              <div className="flex gap-0.5 mt-1 h-1.5">
                {hasLog && (
                   <span className="w-1.5 h-1.5 rounded-full bg-purple-400" title="有紀錄"></span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      
      {/* Legend & Action */}
      <div className="mt-6 flex flex-col gap-3">
         <div className="flex justify-center gap-3 text-[10px] text-gray-500 flex-wrap">
            <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-100 border border-amber-300"></span> 今天</div>
            <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-400"></span> 經期</div>
            <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-pink-100 border border-pink-300 border-dashed"></span> 預測</div>
            <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-purple-400"></span> 症狀</div>
         </div>

         <div className="border-t border-gray-100 pt-4 flex justify-between items-center px-2">
            <div>
              <p className="text-xs text-gray-500">選中日期: {format(selectedDate, 'M月d日', {locale: zhTW})}</p>
            </div>
            <button 
              onClick={() => onPeriodToggle(selectedDate)}
              className={`flex items-center gap-2 px-5 py-2.5 text-white rounded-full text-sm font-bold shadow-lg transition-all cursor-pointer active:scale-95 ${actionButtonConfig.colorClass}`}
            >
              {actionButtonConfig.icon}
              {actionButtonConfig.text}
            </button>
         </div>
      </div>
    </div>
  );
};

export default CalendarView;