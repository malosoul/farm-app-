// アプリで扱うデータの型。
// すべてのデータは「レコード」（id・種類・中身・更新時刻・削除フラグ）として保存し、
// 端末内とクラウド（Supabase）の同期を同じ仕組みで行う。

export type Kind =
  | "diary"
  | "shipment"
  | "todo"
  | "pesticide"
  | "fertilizer"
  | "material"
  | "crop"
  | "location";

export interface Weather {
  weather: "晴れ" | "曇り" | "雨" | "雪";
}

export interface FertilizerUse {
  fertilizerId: string;
  bags: string;
  kg: string;
}

export interface Diary {
  date: string; // YYYY-MM-DD
  crop: string;
  location: string;
  workType: string;
  hours: string;
  weather: string;
  memo: string;
  pesticideId: string;
  pest: string;
  dilution: string;
  sprayAmount: string;
  fertilizers: FertilizerUse[];
}

export interface Shipment {
  date: string;
  crop: string;
  location: string;
  channel: string;
  amount: string;
  unit: string;
  price: string;
  memo: string;
}

export interface Todo {
  title: string;
  crop: string;
  dueDate: string;
  priority: "高" | "中" | "低";
  memo: string;
  done: boolean;
  doneAt: string;
}

export interface Pesticide {
  name: string;
  fracCode: string;
  iracCode: string;
  maxUses: string;
  preharvest: string;
  applicableCrops: string[];
  pests: string;
  memo: string;
}

export interface Fertilizer {
  name: string;
  type: string;
  bagWeight: string;
  n: string;
  p: string;
  k: string;
  mg: string;
  ca: string;
  price: string;
  memo: string;
}

export interface Material {
  name: string;
  category: string;
  unit: string;
  stock: string;
  memo: string;
}

export interface NamedItem {
  name: string;
  order: number;
}

export interface DataByKind {
  diary: Diary;
  shipment: Shipment;
  todo: Todo;
  pesticide: Pesticide;
  fertilizer: Fertilizer;
  material: Material;
  crop: NamedItem;
  location: NamedItem;
}

export interface Rec<K extends Kind = Kind> {
  id: string;
  kind: K;
  data: DataByKind[K];
  /** 端末側で付ける更新時刻（ISO）。同じレコードを複数人が直したときは新しい方を採用する */
  updatedAt: string;
  deleted: boolean;
}

export type Item<K extends Kind> = { id: string } & DataByKind[K];
