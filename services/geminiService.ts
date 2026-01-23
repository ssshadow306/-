import { SymptomLog, PeriodCycle } from "../types";

// 移除 Google SDK 引用，改用本地邏輯

/**
 * 本地端建議資料庫
 */
const ADVICE_DATABASE = {
  period_start: [
    "親愛的，生理期剛開始，請多喝溫熱水，避免生冷食物喔！",
    "第一天辛苦了，如果腹痛可以使用熱敷袋舒緩。",
    "今天記得要早點休息，不要太勞累了。",
    "經期第一天，可以喝點黑糖薑茶暖暖宮。"
  ],
  period_end: [
    "經期快結束了，可以開始補充含鐵質的食物，像菠菜或紅肉。",
    "氣色看起來不錯喔！經期尾聲可以稍微做點輕度伸展。",
    "月經快走了，心情是不是也跟著變好了呢？"
  ],
  follicular: [ // 濾泡期 (經期後)
    "現在是濾泡期，精神最好的時候，適合做點運動！",
    "皮膚狀況最穩定的時期，適合嘗試新的保養品。",
    "趁著精神好，去完成一些困難的工作吧！"
  ],
  ovulation: [ // 排卵期
    "排卵期分泌物可能會變多，記得保持清潔乾爽喔。",
    "這幾天體溫可能會稍微升高，是正常的生理現象。",
    "如果你有備孕計畫，這幾天是黃金期喔！"
  ],
  luteal: [ // 黃體期 (經前)
    "經前可能會容易水腫，建議吃清淡一點，少鹽少油。",
    "如果覺得胸部脹痛，可以穿著舒適寬鬆的內衣。",
    "經前情緒容易波動，給自己多一點獨處的時間吧。",
    "可能會特別想吃甜食，可以吃點黑巧克力滿足一下。"
  ],
  symptom_pain: [
    "不舒服的話要熱敷肚子，或者喝點溫開水喔。",
    "腹痛嚴重的話，適度休息是為了走更長遠的路。",
    "如果痛到無法忍受，建議諮詢醫師是否需要止痛藥。"
  ],
  symptom_mood: [
    "心情不好沒關係，抱抱自己，這都是荷爾蒙在作祟。",
    "聽點輕音樂，泡個熱水澡，放鬆一下心情吧。",
    "想哭就哭出來，宣洩情緒對身心都有幫助喔。"
  ]
};

/**
 * 隨機選取一條建議
 */
const pickRandom = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];

export const getAIAdvice = async (
  currentDate: Date,
  lastPeriod: PeriodCycle | undefined,
  symptomsToday: SymptomLog | undefined,
  cycleDay: number,
  isPeriodToday: boolean
): Promise<string> => {
  // 模擬異步延遲，讓體驗感覺像是在思考
  await new Promise(resolve => setTimeout(resolve, 600));

  let advice = "";

  // 1. 優先處理今日症狀
  if (symptomsToday) {
    const hasPain = symptomsToday.symptoms.some(s => s.includes('痛') || s.includes('痠'));
    const hasBadMood = symptomsToday.mood.some(m => ['煩躁', '難過', '疲憊', '焦慮', '易怒'].includes(m));

    if (hasPain) return `偵測到妳身體不適，${pickRandom(ADVICE_DATABASE.symptom_pain)}`;
    if (hasBadMood) return `感受到妳情緒低落，${pickRandom(ADVICE_DATABASE.symptom_mood)}`;
  }

  // 2. 根據週期給建議
  if (isPeriodToday) {
    if (cycleDay <= 3) advice = pickRandom(ADVICE_DATABASE.period_start);
    else advice = pickRandom(ADVICE_DATABASE.period_end);
  } else {
    if (cycleDay > 7 && cycleDay <= 14) advice = pickRandom(ADVICE_DATABASE.follicular); // 濾泡期
    else if (cycleDay > 14 && cycleDay <= 16) advice = pickRandom(ADVICE_DATABASE.ovulation); // 排卵期
    else if (cycleDay > 16) advice = pickRandom(ADVICE_DATABASE.luteal); // 黃體期
    else advice = "今天也要保持好心情，多喝水喔！";
  }

  return `今天是週期第 ${cycleDay} 天。${advice}`;
};

/**
 * 本地關鍵字聊天機器人
 */
export const chatWithAI = async (
  history: { role: string; text: string }[],
  userMessage: string
): Promise<string> => {
  await new Promise(resolve => setTimeout(resolve, 800)); // 模擬打字延遲

  const msg = userMessage.toLowerCase();

  // 規則庫匹配
  if (msg.includes('痛') || msg.includes('不舒服') || msg.includes('痠')) {
    return "抱抱妳！如果經痛嚴重，試試看：\n1. 熱敷下腹部\n2. 喝黑糖薑茶或是溫水\n3. 呈現嬰兒式趴著休息\n如果真的很痛，不要忍耐，尋求醫生幫助喔！";
  }

  if (msg.includes('心情') || msg.includes('煩') || msg.includes('難過') || msg.includes('想哭')) {
    return "這幾天荷爾蒙變化大，情緒起伏是很正常的。不要對自己太嚴苛，去吃點好吃的，或是追個劇放鬆一下吧！我會一直陪著妳的。";
  }

  if (msg.includes('懷孕') || msg.includes('有喜')) {
    return "如果有懷孕的疑慮，建議直接購買驗孕棒測試，或是到婦產科檢查最準確喔！Luna 只能幫妳紀錄日期，無法進行醫療診斷。";
  }

  if (msg.includes('痘') || msg.includes('皮膚')) {
    return "生理期前後黃體素升高，皮脂分泌旺盛容易長痘痘。這幾天記得：\n1. 做好清潔\n2. 少吃油炸甜食\n3. 早點睡覺\n經期過後皮膚就會變好了！";
  }

  if (msg.includes('吃') || msg.includes('食慾')) {
    return "生理期前食慾大增是正常的！\n建議可以吃：深綠色蔬菜、香蕉(含鉀消水腫)、黑巧克力。\n少吃：過鹹的食物(避免水腫)、冰品。";
  }

  if (msg.includes('你好') || msg.includes('嗨') || msg.includes('哈囉')) {
    return "嗨！我是妳的生理期小助理 Luna。妳今天感覺還好嗎？";
  }

  if (msg.includes('謝謝')) {
    return "不客氣！希望能幫上妳的忙 ❤️";
  }

  // 預設回應
  return "我收到妳的訊息了！雖然我只是小小的紀錄助理，可能無法回答太複雜的問題，但我建議妳多休息、多喝溫水，保持心情愉快是變美的關鍵喔！";
};