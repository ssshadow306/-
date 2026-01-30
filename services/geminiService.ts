import { GoogleGenAI } from "@google/genai";
import { PeriodCycle, SymptomLog } from "../types";

// Initialize Gemini API
// Safe initialization: Only create client if key exists to avoid immediate crash on import if env is missing
const apiKey = process.env.API_KEY || '';
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

const SYSTEM_INSTRUCTION = `妳是 Luna，一位溫柔、專業且貼心的女性生理期健康助理。
妳的語氣應該像閨蜜一樣親切，同時具備專業的健康知識。
回答請簡短、溫暖 (約 50-100 字)，並給予具體的建議。
請使用繁體中文 (台灣) 回答。
如果使用者提到嚴重的身體不適，請務必建議諮詢醫生。
請勿長篇大論，保持輕鬆的對話風格。`;

export const getAIAdvice = async (
  currentDate: Date,
  lastPeriod: PeriodCycle | undefined,
  symptomsToday: SymptomLog | undefined,
  cycleDay: number,
  isPeriodToday: boolean
): Promise<string> => {
  if (!ai) {
    return "請設定 API Key 以啟用 AI 智能建議功能。";
  }

  try {
    const symptomText = symptomsToday && (symptomsToday.symptoms.length > 0 || symptomsToday.mood.length > 0)
      ? `今日症狀: ${symptomsToday.symptoms.join(', ')}。心情: ${symptomsToday.mood.join(', ')}。`
      : '今日目前無特別症狀記錄。';

    const statusText = isPeriodToday
      ? `目前是生理期第 ${cycleDay} 天。`
      : `目前是非生理期，週期第 ${cycleDay} 天。`;

    const prompt = `
      請根據以下使用者的狀態，給予一句溫暖的健康叮嚀：
      ${statusText}
      ${symptomText}
      
      請根據週期階段 (如濾泡期、排卵期、黃體期) 給予合適的飲食或作息建議。
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.7,
      }
    });

    return response.text || "保持好心情，多喝水，愛自己多一點！";
  } catch (error) {
    console.error("Gemini Advice Error:", error);
    return isPeriodToday 
      ? "生理期期間記得多休息，保持腹部溫暖，不要太勞累喔。" 
      : "保持均衡飲食與適度運動，讓每一天都充滿活力！";
  }
};

export const chatWithAI = async (
  history: { role: string; text: string }[],
  userMessage: string
): Promise<string> => {
  if (!ai) {
    return "目前無法連接到 AI 服務，請檢查 API 設定。";
  }

  try {
    // Convert app history format to Gemini history format
    const geminiHistory = history.map(msg => ({
      role: msg.role === 'model' ? 'model' : 'user',
      parts: [{ text: msg.text }]
    }));

    const chat = ai.chats.create({
      model: 'gemini-3-flash-preview',
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
      },
      history: geminiHistory
    });

    const result = await chat.sendMessage({ message: userMessage });
    return result.text || "抱歉，我現在有點累，請稍後再試。";

  } catch (error) {
    console.error("Gemini Chat Error:", error);
    return "連線似乎有點問題，請檢查網路設定，或稍後再試試看喔！";
  }
};