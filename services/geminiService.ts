import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { UserSettings, SymptomLog, PeriodCycle } from "../types";

// Using the Flash model for quick UI responses
const MODEL_NAME = 'gemini-3-flash-preview';

// Helper to get API Key from storage or env
const getApiKey = (): string | undefined => {
  return localStorage.getItem('gemini_api_key') || process.env.API_KEY;
};

export const getAIAdvice = async (
  currentDate: Date,
  lastPeriod: PeriodCycle | undefined,
  symptomsToday: SymptomLog | undefined,
  cycleDay: number,
  isPeriodToday: boolean
): Promise<string> => {
  const apiKey = getApiKey();
  if (!apiKey) return "請至「設定」頁面輸入 API Key 以獲取 AI 建議。";

  // Detailed status construction
  let statusContext = "";
  if (isPeriodToday) {
    statusContext = `今天是經期的第 ${cycleDay} 天。使用者正在流血中。`;
  } else {
    statusContext = `今天是生理週期的第 ${cycleDay} 天（非經期）。`;
    // Rough estimation of phase for better context (assuming 28 days cycle)
    if (cycleDay > 7 && cycleDay <= 14) statusContext += " (可能是濾泡期/排卵前)";
    if (cycleDay > 14 && cycleDay <= 21) statusContext += " (可能是黃體期前期)";
    if (cycleDay > 21) statusContext += " (可能是經前/黃體期後期)";
  }

  let prompt = `你是一位專業、溫柔的女性健康助理。${statusContext}`;

  if (symptomsToday) {
    const symptomList = symptomsToday.symptoms.length > 0 ? symptomsToday.symptoms.join(', ') : '';
    const moodList = symptomsToday.mood.length > 0 ? symptomsToday.mood.join(', ') : '';
    
    if (symptomList || moodList) {
       prompt += `她今天的紀錄：${symptomList ? `症狀包含[${symptomList}]` : ''} ${moodList ? `心情感到[${moodList}]` : ''}。`;
    } else {
       prompt += `她今天暫時沒有特別的不適症狀或心情紀錄。`;
    }
  } else {
    prompt += `她今天暫時沒有紀錄症狀。`;
  }

  prompt += `
  請根據「${statusContext}」以及她的身體狀況，提供一段簡短、溫馨且實用的健康建議（限制 60 字以內）。
  1. 必須明確針對「第 ${cycleDay} 天」給予建議。
  2. 如果是經期前幾天（第1-3天），多給予止痛、熱敷、休息的建議。
  3. 如果是經期後幾天，建議補充營養。
  4. 語氣像閨蜜一樣親切。
  不要使用Markdown格式，直接給出純文字。
  `;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
    });
    return response.text || "保持心情愉快，多喝溫水喔！";
  } catch (error: any) {
    console.error("Error fetching advice:", error);
    if (error.message?.includes('401') || error.message?.includes('403')) {
      return "API Key 無效或過期，請檢查設定。";
    }
    return "無法連線到 AI 助理，請檢查網路或 API Key。";
  }
};

export const chatWithAI = async (
  history: { role: string; text: string }[],
  userMessage: string
): Promise<string> => {
  const apiKey = getApiKey();
  if (!apiKey) return "請至「設定」頁面輸入 API Key 以使用聊天功能。";

  try {
    const ai = new GoogleGenAI({ apiKey });
    const chat = ai.chats.create({
      model: MODEL_NAME,
      config: {
        systemInstruction: "你是一位名為 'Luna' 的女性生理期健康助手。你的個性溫柔、專業。請用繁體中文回答。回答必須非常簡短（100字以內），直接列出重點，不要長篇大論。如果遇到醫療緊急狀況，請建議使用者就醫。",
      },
      history: history.map(h => ({
        role: h.role,
        parts: [{ text: h.text }]
      }))
    });

    const result = await chat.sendMessage({ message: userMessage });
    return result.text || "抱歉，我現在有點累，請稍後再跟我說話。";
  } catch (error) {
    console.error("Chat error:", error);
    return "發生錯誤，請稍後再試。";
  }
};