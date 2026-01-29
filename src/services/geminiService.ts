import { CreateMLCEngine, MLCEngine, InitProgressCallback } from "@mlc-ai/web-llm";
import { UserSettings, SymptomLog, PeriodCycle } from "../types";

// 使用 Qwen2-0.5B-Instruct 的極輕量化版本 (q4f32_1)
// 檔案大小約 350MB，非常適合手機端
const SELECTED_MODEL = "Qwen2-0.5B-Instruct-q4f32_1-MLC";

let engine: MLCEngine | null = null;
let isLoading = false;

export interface ModelStatus {
  phase: string;
  progress: number; // 0 to 1
  text: string;
}

// 初始化模型 (只執行一次)
export const initializeLocalModel = async (
  onProgress: (status: ModelStatus) => void
): Promise<boolean> => {
  if (engine) return true;
  if (isLoading) return false;

  try {
    isLoading = true;
    
    // 定義進度回調函數
    const initProgressCallback: InitProgressCallback = (report) => {
      // console.log(report.text, report.progress);
      onProgress({
        phase: 'loading',
        progress: report.progress,
        text: report.text
      });
    };

    // 建立引擎
    engine = await CreateMLCEngine(
      SELECTED_MODEL,
      { 
        initProgressCallback,
        // 設定較保守的記憶體配置以防手機崩潰
        appConfig: {
            model_list: [
                {
                    "model": "https://huggingface.co/mlc-ai/Qwen2-0.5B-Instruct-q4f32_1-MLC",
                    "model_id": "Qwen2-0.5B-Instruct-q4f32_1-MLC",
                    "model_lib": "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0.2.48/Qwen2-0.5B-Instruct-q4f32_1-MLC-webgpu.wasm",
                }
            ]
        }
      }
    );

    isLoading = false;
    onProgress({ phase: 'done', progress: 1, text: '模型載入完成' });
    return true;
  } catch (error) {
    console.error("WebLLM Init Error:", error);
    isLoading = false;
    onProgress({ phase: 'error', progress: 0, text: '載入失敗: ' + (error as Error).message });
    return false;
  }
};

export const getModelStatus = () => {
  return {
    isLoaded: !!engine,
    isLoading: isLoading
  };
};

export const getAIAdvice = async (
  currentDate: Date,
  lastPeriod: PeriodCycle | undefined,
  symptomsToday: SymptomLog | undefined,
  cycleDay: number,
  isPeriodToday: boolean
): Promise<string> => {
  if (!engine) return "AI 模型尚未載入，請稍候...";

  // 1. 構建 System Context
  let statusContext = isPeriodToday 
    ? `今天是經期的第 ${cycleDay} 天。` 
    : `今天是生理週期的第 ${cycleDay} 天（非經期）。`;

  let symptomsDesc = "無特別症狀";
  if (symptomsToday) {
    const s = symptomsToday.symptoms.join('、');
    const m = symptomsToday.mood.join('、');
    if (s || m) symptomsDesc = `症狀：${s}。心情：${m}。`;
  }

  // 2. 構建 Prompt
  // Qwen 0.5B 能力較弱，Prompt 需要非常明確且簡單
  const messages = [
    { role: "system", content: "你是一個溫柔的女性健康助理。請用繁體中文回答。請簡短（60字以內）。" },
    { role: "user", content: `我的狀況：${statusContext} ${symptomsDesc}。請給我一個簡短、溫暖的健康建議。` }
  ];

  try {
    const reply = await engine.chat.completions.create({
      messages: messages as any,
      temperature: 0.7,
      max_tokens: 100, // 限制輸出長度，節省時間
    });

    return reply.choices[0].message.content || "多喝溫水，好好休息！";
  } catch (err) {
    console.error("Advice Gen Error:", err);
    return "生成建議時發生錯誤。";
  }
};

export const chatWithAI = async (
  history: { role: string; text: string }[],
  userMessage: string
): Promise<string> => {
  if (!engine) return "AI 模型尚未載入...";

  // 轉換歷史格式
  const messages = [
    { role: "system", content: "妳是 Luna，一位溫柔的女性生理期助手。請用繁體中文回答。回答請簡短（100字內）。" },
    ...history.slice(-6).map(h => ({ // 只保留最近 6 句，節省 Context
      role: h.role === 'model' ? 'assistant' : 'user',
      content: h.text
    })),
    { role: "user", content: userMessage }
  ];

  try {
    const reply = await engine.chat.completions.create({
      messages: messages as any,
      temperature: 0.7,
      max_tokens: 150,
    });
    return reply.choices[0].message.content || "我不太明白...";
  } catch (err) {
    console.error("Chat Error:", err);
    return "思考時發生錯誤。";
  }
};
