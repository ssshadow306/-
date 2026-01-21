export interface PeriodCycle {
  id: string;
  startDate: string; // ISO Date String YYYY-MM-DD
  endDate: string;   // ISO Date String YYYY-MM-DD
}

export interface SymptomLog {
  date: string; // ISO Date String YYYY-MM-DD
  symptoms: string[];
  mood: string[]; // Changed to array for multi-selection
  notes: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export interface UserSettings {
  cycleLength: number; // Default 28
  periodLength: number; // Default 7
  notificationsEnabled: boolean;
  name: string;
}

export enum AppTab {
  CALENDAR = 'calendar',
  INSIGHTS = 'insights',
  CHAT = 'chat',
  SETTINGS = 'settings'
}

export const SYMPTOM_LIST = [
  '頭痛', '腹痛', '腰痠', '乳房脹痛', 
  '疲勞', '長痘痘', '腹脹', '易怒', 
  '焦慮', '失眠', '食慾大增', '噁心'
];

export const MOOD_LIST = [
  '開心', '平靜', '煩躁', '難過', '疲憊', '充滿活力'
];