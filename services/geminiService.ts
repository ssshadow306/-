import { PeriodCycle, SymptomLog } from "../types";

// Offline logic database
const ADVICE_DATABASE = {
  period_start: [
    "經期剛開始，請多休息，保持腹部溫暖，可以喝點黑糖薑茶舒緩不適。",
    "這幾天可能會感到比較疲憊，記得早點睡覺，不要太勉強自己喔。",
    "經血量較多時，記得勤換衛生棉，避免感染，也能讓心情清爽一些。",
    "如果感到經痛，試試熱敷肚子或做些溫和的伸展運動。"
  ],
  period_end: [
    "經期快結束了，氣色會越來越好，可以開始規劃一些輕量運動囉。",
    "經期尾聲，記得多補充含鐵質的食物，像是菠菜、紅肉或葡萄。",
    "身體正在慢慢恢復活力，保持均衡飲食，幫助體力回升。"
  ],
  follicular: [ // Day 6-13
    "濾泡期是妳精神最好的時候！適合嘗試新事物或進行高強度運動。",
    "皮膚狀況最穩定的時期，趁現在好好保養，妝容也會特別服貼喔！",
    "心情愉悅、思緒清晰，是工作和學習效率最高的黃金期。",
    "代謝率提升，是進行體重管理或嘗試新食譜的好時機。"
  ],
  ovulation: [ // Day 14-16
    "排卵期魅力值爆表！這幾天妳可能會覺得自己特別有吸引力。",
    "如果感到腹部微痛或分泌物增加，是排卵期的正常現象，不用太擔心。",
    "這幾天體溫可能會稍微升高，記得多補充水分。"
  ],
  luteal: [ // Day 17-28
    "黃體期容易水腫或情緒起伏，飲食建議清淡，少吃太鹹的食物。",
    "如果感到焦慮或易怒，給自己多一點空間，做些讓自己放鬆的事。",
    "經期快來了，可能會食慾大增或長痘痘，這都是荷爾蒙在作怪，對自己寬容點。",
    "可能會感到乳房脹痛，穿著舒適寬鬆的衣物會讓妳感覺好一點。"
  ],
  symptoms: {
    headache: "頭痛時請多喝溫水，避免長時間看螢幕，適度按摩太陽穴。",
    cramps: "腹痛不適可以熱敷，或採取嬰兒式蜷曲側臥，放鬆腹部肌肉。",
    acne: "生理痘別去擠它，做好清潔保濕，保持枕頭套乾淨最重要。",
    fatigue: "身體在發出休息訊號了，今晚就早點睡吧，別熬夜追劇囉。",
    mood: "情緒低落沒關係的，給自己一個擁抱，喝杯熱可可轉換心情。"
  }
};

export const getAIAdvice = async (
  currentDate: Date,
  lastPeriod: PeriodCycle | undefined,
  symptomsToday: SymptomLog | undefined,
  cycleDay: number,
  isPeriodToday: boolean
): Promise<string> => {
  // Simulate a short "thinking" delay for better UX
  await new Promise(resolve => setTimeout(resolve, 600));

  // 1. Prioritize Symptom Advice
  if (symptomsToday) {
    const s = symptomsToday.symptoms;
    const m = symptomsToday.mood;
    
    if (s.includes('頭痛')) return ADVICE_DATABASE.symptoms.headache;
    if (s.includes('腹痛') || s.includes('腰痠')) return ADVICE_DATABASE.symptoms.cramps;
    if (s.includes('長痘痘')) return ADVICE_DATABASE.symptoms.acne;
    if (s.includes('疲勞') || s.includes('失眠')) return ADVICE_DATABASE.symptoms.fatigue;
    if (m.includes('煩躁') || m.includes('難過') || m.includes('焦慮')) return ADVICE_DATABASE.symptoms.mood;
  }

  // 2. Cycle Phase Advice
  const getRandom = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];

  if (isPeriodToday) {
    if (cycleDay <= 3) return getRandom(ADVICE_DATABASE.period_start);
    return getRandom(ADVICE_DATABASE.period_end);
  } else {
    if (cycleDay <= 13) return getRandom(ADVICE_DATABASE.follicular);
    if (cycleDay <= 16) return getRandom(ADVICE_DATABASE.ovulation);
    return getRandom(ADVICE_DATABASE.luteal);
  }
};

export const chatWithAI = async (
  history: { role: string; text: string }[],
  userMessage: string
): Promise<string> => {
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 800));

  const msg = userMessage.toLowerCase();

  // Simple offline keyword matching logic
  if (msg.includes('痛') || msg.includes('不舒服')) {
    return "抱歉聽到妳不舒服。如果是經痛，試試熱敷、喝溫熱的黑糖薑茶，或者做些緩和的瑜伽伸展。如果疼痛非常劇烈且持續，建議諮詢醫生喔。";
  }
  if (msg.includes('懷孕') || msg.includes('寶寶') || msg.includes('有了')) {
    return "LunaFlow 主要是經期紀錄工具。如果有懷孕的疑慮，建議直接使用驗孕棒或至婦產科檢查，這是最準確的方式喔！";
  }
  if (msg.includes('晚') || msg.includes('沒來') || msg.includes('延遲')) {
    return "經期延遲可能與壓力、作息、飲食或荷爾蒙變化有關。如果超過 7 天沒來，建議可以驗孕或看醫生檢查一下。";
  }
  if (msg.includes('吃') || msg.includes('飲食') || msg.includes('餓')) {
    return "經期建議多吃溫熱食物、含鐵質的紅肉或深綠色蔬菜。避免冰品、咖啡因和太鹹的食物，以免加重水腫或不適。";
  }
  if (msg.includes('運動')) {
    return "經期前幾天量多時建議多休息，之後可以做瑜伽或快走。非經期時，高強度運動可以幫助代謝，讓氣色更好喔！";
  }
  if (msg.includes('你好') || msg.includes('嗨') || msg.includes('hello')) {
    return "妳好呀！我是 Luna，妳的貼身健康小幫手。今天身體還好嗎？";
  }
  if (msg.includes('謝謝')) {
    return "不客氣！希望能幫到妳，隨時都可以來找我聊天，我會一直陪著妳。";
  }
  if (msg.includes('心情') || msg.includes('難過') || msg.includes('想哭') || msg.includes('生氣')) {
    return "摸摸頭～荷爾蒙變化會影響情緒，這不是妳的錯。試著深呼吸，做點讓自己開心的事，或者什麼都不做，發發呆也好。";
  }
  if (msg.includes('痘') || msg.includes('皮膚')) {
    return "生理期前後皮脂腺分泌旺盛，容易長痘痘。保持清潔，多喝水，少吃炸物和甜食會很有幫助喔！";
  }

  // Default response
  return "我是 LunaFlow 的離線助手。雖然我不能像真人一樣對話，但我會根據妳的紀錄提供建議。如果有具體醫療問題，請記得諮詢專業醫師喔！";
};
