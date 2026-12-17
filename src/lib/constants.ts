import type { Diary, Fertilizer, Material, Pesticide, Shipment, Todo } from "./types";

export const DEFAULT_CROPS = ["いちご","トマト","きゅうり","ほうれん草","春菊","ケール","バジル","パセリ","コリアンダー","チャイブ","ディル","韓国唐辛子","タイ唐辛子","インド唐辛子","ハラペーニョ","その他"];
export const DEFAULT_LOCATIONS = ["ハウス1","ハウス2","露地A","露地B"];
export const WORK_TYPES = ["播種","育苗","定植前作業","定植","収穫","防除","施肥","灌水","整枝・誘引","草取り","土づくり","片付け作業","出荷準備","その他"];
export const CHANNELS = ["中央青果（市場）","たじまんま","直売","その他"];
export const UNITS = ["ケース","袋","kg","本","束","個"];
export const WEATHERS = ["晴れ","曇り","雨","雪"] as const;
export const FERTILIZER_TYPES = ["化成","有機","単肥","石灰系","その他"];
export const PRIORITIES = ["高","中","低"] as const;

const pad = (n: number) => String(n).padStart(2, "0");
/** 端末のローカル日付（UTC ではなく日本時間で「今日」） */
export const today = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** "YYYY-MM-DD" をローカル日付として Date にする */
export const parseDate = (s: string): Date => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addDays = (s: string, days: number): string => {
  const d = parseDate(s);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const WD = ["日","月","火","水","木","金","土"];
export const fmtDate = (s: string): string => {
  if (!s) return "";
  const d = parseDate(s);
  const y = d.getFullYear() !== new Date().getFullYear() ? `${d.getFullYear()}年` : "";
  return `${y}${d.getMonth() + 1}月${d.getDate()}日(${WD[d.getDay()]})`;
};
export const fmtYen = (n: number): string => `¥${Math.round(n).toLocaleString("ja-JP")}`;
/** 入力値を数値に。「1,200」「１２００」「¥1200」「1200円」も受け付ける */
export const num = (s: string | number | undefined | null): number => {
  if (typeof s === "number") return Number.isFinite(s) ? s : 0;
  const t = String(s ?? "").normalize("NFKC").replace(/[,，\s¥￥円]/g, "");
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : 0;
};

export const emptyDiary = (): Diary => ({ date: today(), crop: "", location: "", workType: "", hours: "", weather: "晴れ", memo: "", pesticideId: "", pest: "", dilution: "", sprayAmount: "", fertilizers: [] });
export const emptyShipment = (): Shipment => ({ date: today(), crop: "", location: "", channel: "", amount: "", unit: "ケース", price: "", memo: "" });
export const emptyTodo = (): Todo => ({ title: "", crop: "", dueDate: "", priority: "中", memo: "", done: false, doneAt: "" });
export const emptyPesticide = (): Pesticide => ({ name: "", fracCode: "", iracCode: "", maxUses: "", preharvest: "", applicableCrops: [], pests: "", memo: "" });
export const emptyFertilizer = (): Fertilizer => ({ name: "", type: "化成", bagWeight: "", n: "", p: "", k: "", mg: "", ca: "", price: "", memo: "" });
export const emptyMaterial = (): Material => ({ name: "", category: "", unit: "", stock: "", memo: "" });
