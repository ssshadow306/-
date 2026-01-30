
import { PeriodCycle, SymptomLog } from "../types";

// --- 類型定義 ---
type CyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal' | 'unknown';

interface UserContext {
  name: string;
  cycleDay: number;
  phase: CyclePhase;
  symptoms: string[];
  mood: string[];
}

// --- 知識庫與語料庫 ---

const PHASE_INFO = {
  menstrual: { label: '生理期', tone: '溫柔呵護', needs: '休息與保暖' },
  follicular: { label: '濾泡期', tone: '正向鼓勵', needs: '運動與保養' },
  ovulation: { label: '排卵期', tone: '熱情自信', needs: '社交與展現' },
  luteal: { label: '黃體期', tone: '安撫放鬆', needs: '情緒管理與消水腫' },
  unknown: { label: '紀錄空白', tone: '引導', needs: '建立紀錄' }
};

// 每日建議資料庫 (根據週期 - 保持種子隨機，確保當日建議固定)
const DAILY_TIPS = {
  menstrual: [
    "親愛的{{name}}，生理期第 {{day}} 天通常比較疲憊，今天請把腳步放慢，多喝溫熱水。",
    "子宮正在進行大掃除，如果覺得肚子悶悶的，熱敷袋會是妳今天最好的朋友。",
    "這幾天流失了些鐵質，晚餐可以吃點紅肉或菠菜補補血，氣色會更好喔。",
    "情緒如果比較低落也沒關係，這是荷爾蒙在波動，允許自己窩在沙發上追劇吧！",
    "今天的運動強度建議降到最低，做幾個嬰兒式伸展，放鬆腰背的緊繃感即可。"
  ],
  follicular: [
    "生理期結束了！{{name}}，現在是妳皮膚吸收力最好的時候，今晚敷片面膜吧！",
    "雌激素正在上升，妳會發現思緒特別清晰，很適合處理複雜的工作或學習新事物。",
    "新陳代謝正快，如果想減個幾公斤，從今天開始控制飲食效果最好喔。",
    "心情應該不錯吧？趁著這幾天體力恢復，去跑跑步或跳場有氧舞蹈流流汗！",
    "這幾天妳看起來容光煥發，不需要太濃的妝，自然的妳就最美了。"
  ],
  ovulation: [
    "排卵期到了！這幾天妳的魅力值爆表，有沒有發現回頭率變高了？",
    "因為荷爾蒙的關係，分泌物可能會變多，這是正常的，保持乾爽舒適就好。",
    "這幾天精力特別旺盛，很適合參加聚會或約會，展現妳自信的一面！",
    "排卵期食慾可能會變好，記得多攝取優質蛋白質，避免血糖波動太大。",
    "如果有備孕計畫，這兩天是黃金期；如果沒有，請務必做好避孕措施喔。"
  ],
  luteal: [
    "進入黃體期，身體開始像海綿一樣容易水腫，{{name}}，這幾天我們吃清淡一點好嗎？",
    "如果覺得莫名煩躁，那是黃體素在作怪，不是妳的脾氣不好，深呼吸～放輕鬆。",
    "這幾天皮膚油脂分泌比較旺盛，清潔要做好，避免痘痘跑出來見人。",
    "胸部如果有脹痛感，穿著舒適無鋼圈的內衣會讓妳舒服很多。",
    "經期快來了，可能會特別想吃甜食，吃一點點黑巧克力滿足一下自己是沒問題的！"
  ]
};

// **Chat Knowledge Base**
// 使用 score 機制：如果 user message 包含 keywords 中的詞，分數增加。
// 選取分數最高的回答。

const CHAT_KNOWLEDGE_BASE = [
  // --- 飲食禁忌與建議 ---
  {
    keywords: ['不能吃', '忌口', '不該吃', '飲食禁忌', '咖啡', '冰', '酒'],
    response: "生理期建議少吃「生冷食物」（如冰品、瓜類、生魚片）以免影響經血排出；「辛辣食物」和「酒精」容易加速血液循環導致經血量過多；「含咖啡因飲料」則可能加重經痛或焦慮。{{name}}可以多喝溫黑糖薑茶或桂圓紅棗茶喔！"
  },
  {
    keywords: ['吃什麼', '補血', '該吃', '有益'],
    response: "生理期流失了鐵質，建議多吃深綠色蔬菜（菠菜）、紅肉（牛肉）、豬肝或黑芝麻來補血。富含維他命 C 的水果（如芭樂、奇異果）能幫助鐵質吸收。如果想吃甜的，黑巧克力是個很棒的選擇！"
  },
  
  // --- 行為禁忌 ---
  {
    keywords: ['不能做', '運動', '游泳', '洗頭', '禁忌', '跑步'],
    response: "生理期時請避免「劇烈運動」（如高強度重訓、快跑）和「倒立」動作。游泳雖然可以，但要注意感染風險。洗頭是沒問題的，但記得洗完「立刻吹全乾」，不要讓頭皮吹到冷風以免受寒引起頭痛。"
  },
  {
    keywords: ['性行為', '做愛', '愛愛'],
    response: "生理期間子宮頸口比較開，細菌容易進入，此時性行為感染風險較高，且容易將經血逆推引起不適。為了健康著想，建議這幾天先暫停，或務必做好嚴格的清潔與防護措施喔。"
  },

  // --- 疼痛管理 ---
  {
    keywords: ['痛', '不舒服', '痠', '疼', '止痛藥'],
    response: "聽到妳說痛即心疼。緩解經痛的方法有：1. 熱敷下腹部（非常有效！）2. 喝溫熱的黑糖薑茶。3. 做「嬰兒式」瑜珈放鬆背部。如果痛到影響生活，吃顆止痛藥（如布洛芬）讓自己舒服點並不可恥，不要硬撐喔。"
  },
  {
    keywords: ['頭痛', '頭暈'],
    response: "生理期前後荷爾蒙變化容易引起頭痛。建議妳這時候避免咖啡因（會讓血管收縮），多做頭部與肩頸按摩，並確保睡眠充足。如果痛到想吐，建議諮詢醫生是否為經期偏頭痛。"
  },
  {
    keywords: ['乳房', '胸部', '脹'],
    response: "那是因為黃體素升高導致乳腺管擴張。這幾天穿著舒適、無鋼圈或大一號的內衣會舒服很多。少吃太鹹的食物（減少鈉攝取）也能改善水腫引起的不適。"
  },

  // --- 情緒與生理狀態 ---
  {
    keywords: ['累', '想睡', '疲勞', '沒力', '倦'],
    response: "累了就休息，不要硬撐。{{name}}，身體在告訴妳它需要充電了。生理週期中的疲勞是正常的，這幾天試著把工作放慢，晚上提早一小時上床睡覺吧。"
  },
  {
    keywords: ['心情', '煩', '生氣', '難過', '哭', '鬱卒', '憂鬱', '暴躁'],
    response: "抱抱妳！情緒像天氣一樣會有陰晴圓缺，這真的是荷爾蒙在作怪，不是妳的脾氣不好。想哭就哭出來，眼淚能排毒呢。覺得煩躁時，離開當下環境 5 分鐘，去透透氣會好很多的。"
  },
  {
    keywords: ['痘', '皮膚', '臉'],
    response: "黃體期皮膚油脂分泌旺盛，容易長痘痘。別去擠它（會留疤！），多喝水代謝。這幾天少吃油炸和甜食，對抗痘痘最有效了！保持枕頭套乾淨也很重要喔。"
  },
  
  // --- 週期知識類 ---
  {
    keywords: ['遲', '沒來', '晚', '延後', '不準'],
    response: "月經晚來有很多原因：壓力大、熬夜、過度減肥、藥物影響或是懷孕。如果遲到超過 7 天，建議先驗孕；如果沒有懷孕，建議找婦產科醫生檢查，調理一下身體會比較安心。"
  },
  {
    keywords: ['懷孕', '有了', '寶寶', '驗孕'],
    response: "如果月經遲到了，驗孕棒是妳最好的解惑幫手。早晨的第一泡尿檢測最準確喔。備孕是一段旅程，保持放鬆的心情，寶寶會選最好的時間來的。"
  },

  // --- 閒聊類 ---
  {
    keywords: ['你好', '嗨', 'hello', '早安', '晚安'],
    response: "嗨！我是 Luna，妳的專屬健康閨蜜。看到妳來找我真開心，今天身體感覺如何呢？"
  },
  {
    keywords: ['謝謝', '感謝', '愛你'],
    response: "不客氣！能幫上{{name}}的忙是我最開心的事 ❤️ 我會一直陪著妳的。"
  },
  {
    keywords: ['笨', '傻', '不聰明', '爛'],
    response: "嗚嗚，我會繼續努力學習的！如果有回答不好的地方，請妳多包涵，我只想希望能幫上妳一點忙。"
  }
];

// --- 核心邏輯函式 ---

// 1. 決定週期階段
const determinePhase = (cycleDay: number, isPeriod: boolean): CyclePhase => {
  if (isPeriod) return 'menstrual';
  if (cycleDay < 14) return 'follicular';
  if (cycleDay >= 14 && cycleDay <= 16) return 'ovulation';
  if (cycleDay > 16) return 'luteal';
  return 'follicular'; // Default fallback
};

// 2. 隨機/雜湊選擇器 (用於每日建議)
const getSeededRandom = (seedStr: string, max: number) => {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = ((hash << 5) - hash) + seedStr.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % max;
};

// 3. 模板填充
const fillTemplate = (template: string, context: UserContext): string => {
  const phaseInfo = PHASE_INFO[context.phase];
  return template
    .replace(/{{name}}/g, context.name || '妳')
    .replace(/{{day}}/g, context.cycleDay.toString())
    .replace(/{{phase}}/g, phaseInfo.label);
};

// --- API 介面實作 ---

export const getAIAdvice = async (
  targetDate: Date,
  lastPeriod: PeriodCycle | undefined,
  symptomsToday: SymptomLog | undefined,
  cycleDay: number,
  isPeriod: boolean,
  userName: string = '妳'
): Promise<string> => {
  // 模擬思考延遲
  await new Promise(resolve => setTimeout(resolve, 800));

  const context: UserContext = {
    name: userName,
    cycleDay,
    phase: determinePhase(cycleDay, isPeriod),
    symptoms: symptomsToday?.symptoms || [],
    mood: symptomsToday?.mood || []
  };

  // 策略 1: 每日週期建議 (基於日期固定)
  const dateStr = targetDate.toISOString().split('T')[0];
  const tipsPool = DAILY_TIPS[context.phase];
  const tipIndex = getSeededRandom(dateStr, tipsPool.length);
  const baseAdvice = fillTemplate(tipsPool[tipIndex], context);

  // 策略 2: 如果有症狀，附加一句關心
  if (context.symptoms.length > 0 || context.mood.length > 0) {
    if (context.symptoms.includes('頭痛') || context.symptoms.includes('腹痛') || context.mood.includes('難過')) {
       return `(根據妳今天的狀況) ${context.name}，既然身體不舒服，今天的目標就是「好好休息」。${baseAdvice}`;
    }
  }
  
  return baseAdvice;
};

export const chatWithAI = async (
  history: { role: string; text: string }[],
  userMessage: string,
  userContext?: { name: string; cycleDay: number; isPeriod: boolean }
): Promise<string> => {
  // 模擬思考
  await new Promise(resolve => setTimeout(resolve, 600));

  const msg = userMessage.toLowerCase();
  
  // 建立上下文
  const context: UserContext = {
    name: userContext?.name || '妳',
    cycleDay: userContext?.cycleDay || 1,
    phase: determinePhase(userContext?.cycleDay || 1, userContext?.isPeriod || false),
    symptoms: [],
    mood: []
  };

  // 策略: 權重計分匹配 (Scoring Match)
  let bestMatch = null;
  let maxScore = 0;

  for (const item of CHAT_KNOWLEDGE_BASE) {
    let score = 0;
    // 計算有多少關鍵字出現在使用者的訊息中
    for (const keyword of item.keywords) {
      if (msg.includes(keyword)) {
        score += keyword.length; // 越長的關鍵字權重越高 (ex: '飲食禁忌' > '吃')
      }
    }
    
    // 如果有匹配，且分數夠高
    if (score > 0) {
      // 簡單的 tie-breaker: 分數越高越好，分數相同保留第一個
      if (score > maxScore) {
        maxScore = score;
        bestMatch = item;
      }
    }
  }

  // 如果有匹配到，回傳最佳答案
  if (bestMatch && maxScore > 0) {
    return fillTemplate(bestMatch.response, context);
  }

  // 策略: 聽不懂時的回應 (Fallback)
  const phaseInfo = PHASE_INFO[context.phase];
  return fillTemplate(
    `抱歉，我可能沒聽懂妳的意思。妳可以問我：「生理期不能吃什麼？」、「經痛怎麼辦？」、「${phaseInfo.label}要注意什麼？」\n\n不過${context.name}，妳現在處於${phaseInfo.label}，記得要多照顧自己喔！`, 
    context
  );
};
