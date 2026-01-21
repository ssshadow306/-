import React from 'react';
import { format } from 'date-fns';
import { SYMPTOM_LIST, MOOD_LIST, SymptomLog } from '../types';
import { Smile, Frown, Meh, Activity } from 'lucide-react';

interface SymptomLoggerProps {
  selectedDate: Date;
  currentLog: SymptomLog | undefined;
  onUpdateLog: (log: SymptomLog) => void;
}

const SymptomLogger: React.FC<SymptomLoggerProps> = ({ selectedDate, currentLog, onUpdateLog }) => {
  const symptoms = currentLog?.symptoms || [];
  // Ensure mood is an array (handle legacy data if string)
  const moods = Array.isArray(currentLog?.mood) 
    ? currentLog.mood 
    : (currentLog?.mood ? [currentLog.mood] : []); 

  // Use date-fns format to match the parent component's date key format
  const dateKey = format(selectedDate, 'yyyy-MM-dd');

  const toggleSymptom = (symptom: string) => {
    const newSymptoms = symptoms.includes(symptom)
      ? symptoms.filter(s => s !== symptom)
      : [...symptoms, symptom];
    
    onUpdateLog({
      date: dateKey,
      symptoms: newSymptoms,
      mood: moods,
      notes: currentLog?.notes || ''
    });
  };

  const toggleMood = (moodOption: string) => {
    const newMoods = moods.includes(moodOption)
      ? moods.filter(m => m !== moodOption)
      : [...moods, moodOption];

    onUpdateLog({
      date: dateKey,
      symptoms: symptoms,
      mood: newMoods,
      notes: currentLog?.notes || ''
    });
  };

  return (
    <div className="bg-white rounded-3xl shadow-lg p-5 w-full">
      <div className="flex items-center gap-2 mb-4 text-gray-700">
        <Activity size={20} className="text-purple-500" />
        <h3 className="font-bold text-lg">今日身體狀況</h3>
      </div>

      <div className="mb-6">
        <h4 className="text-sm font-medium text-gray-500 mb-3">心情 (可複選)</h4>
        <div className="flex flex-wrap gap-2">
          {MOOD_LIST.map(m => (
            <button
              key={m}
              onClick={() => toggleMood(m)}
              className={`px-3 py-1.5 rounded-full text-sm border transition-all cursor-pointer select-none active:scale-95 ${
                moods.includes(m) 
                ? 'bg-purple-100 border-purple-400 text-purple-700 font-bold shadow-sm' 
                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-medium text-gray-500 mb-3">身體症狀</h4>
        <div className="grid grid-cols-3 gap-2">
          {SYMPTOM_LIST.map(s => (
            <button
              key={s}
              onClick={() => toggleSymptom(s)}
              className={`py-2 px-1 rounded-xl text-xs transition-all cursor-pointer select-none active:scale-95 ${
                symptoms.includes(s)
                ? 'bg-rose-100 text-rose-700 font-bold border border-rose-200'
                : 'bg-gray-50 text-gray-500 hover:bg-gray-100'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SymptomLogger;