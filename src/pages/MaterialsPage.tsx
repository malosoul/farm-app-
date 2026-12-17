import { useState } from "react";
import { emptyFertilizer, emptyMaterial, emptyPesticide, FERTILIZER_TYPES } from "../lib/constants";
import { askPesticideInfo, aiAvailable } from "../lib/ai";
import { useCloud } from "../lib/cloud";
import { pesticideUsageOf, rotationWarning } from "../lib/domain";
import { store, useItems, useNames } from "../lib/store";
import type { Fertilizer, Material, Pesticide } from "../lib/types";
import { useFeedback, useRemoveWithUndo } from "../components/feedback";
import { Icon } from "../components/Icon";
import { aiReason } from "../components/aiReason";
import { Sheet } from "../components/Sheet";
import { Chips, Empty, Fab, Field, MultiChips, NumInput, Seg, TextInput, TopBar } from "../components/ui";

type Tab = "pesticide" | "fertilizer" | "material";
type Editing = { tab: Tab; id?: string } | null;

export function MaterialsPage() {
  const [tab, setTab] = useState<Tab>("pesticide");
  const [edit, setEdit] = useState<Editing>(null);
  const diaries = useItems("diary");
  const pesticides = useItems("pesticide");
  const fertilizers = useItems("fertilizer");
  const materials = useItems("material");
  const byName = <T extends { name: string }>(a: T[]) => [...a].sort((x, y) => x.name.localeCompare(y.name, "ja"));
  const addLabel = tab === "pesticide" ? "農薬を登録" : tab === "fertilizer" ? "肥料を登録" : "資材を登録";

  return (
    <>
      <TopBar title="資材" back />
      <main className="main">
        <Seg
          options={[
            { value: "pesticide", label: `農薬 ${pesticides.length}` },
            { value: "fertilizer", label: `肥料 ${fertilizers.length}` },
            { value: "material", label: `その他 ${materials.length}` },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === "pesticide" &&
          (pesticides.length === 0 ? (
            <Empty icon="flask" title="農薬が登録されていません" desc="登録すると、防除の記録で使用回数や収穫前日数を自動でチェックできます" />
          ) : (
            <div className="stack">
              {byName(pesticides).map((p) => {
                const u = pesticideUsageOf(diaries, pesticides, p.id);
                const over = u.remaining !== null && u.remaining <= 0;
                const near = u.remaining !== null && u.remaining === 1;
                const rot = rotationWarning(diaries, pesticides, p.id);
                return (
                  <button key={p.id} className="card rec" onClick={() => setEdit({ tab: "pesticide", id: p.id })}>
                    <span className={`rec-bar${over ? " danger" : " soil"}`} />
                    <div className="rec-body">
                      <div className="rec-title">{p.name}</div>
                      <div className="rec-meta">
                        {p.fracCode && <span className="tag soil">FRAC {p.fracCode}</span>}
                        {p.iracCode && <span className="tag info">IRAC {p.iracCode}</span>}
                        {p.preharvest && <span className="tag warn">収穫{p.preharvest}日前まで</span>}
                      </div>
                      {p.pests && <div className="rec-memo">対象：{p.pests}</div>}
                      {rot && (
                        <div className="small" style={{ color: "var(--c-warn)", fontWeight: 700, marginTop: 4 }}>
                          次に使うと前回の防除と同じ系統（連用）になります
                        </div>
                      )}
                    </div>
                    <div className="rec-side">
                      <div className="xs text2">今年</div>
                      <div className="bold num" style={{ fontSize: "var(--fs-lg)", color: over ? "var(--c-danger)" : near ? "var(--c-warn)" : undefined }}>
                        {u.used}
                        <span className="small text2">/{u.max ?? "—"}回</span>
                      </div>
                      {over && <span className="tag danger">上限</span>}
                      {near && <span className="tag warn">あと1回</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}

        {tab === "fertilizer" &&
          (fertilizers.length === 0 ? (
            <Empty icon="sprout" title="肥料が登録されていません" desc="成分を登録しておくと、施肥の記録で窒素・リン酸・カリの量を自動計算します" />
          ) : (
            <div className="stack">
              {byName(fertilizers).map((f) => (
                <button key={f.id} className="card rec" onClick={() => setEdit({ tab: "fertilizer", id: f.id })}>
                  <span className="rec-bar" />
                  <div className="rec-body">
                    <div className="rec-title">{f.name}</div>
                    <div className="rec-meta">
                      <span className="tag green">{f.type}</span>
                      {f.bagWeight && <span className="tag">1袋 {f.bagWeight}kg</span>}
                    </div>
                    <div className="rec-memo num">
                      N {f.n || 0}%・P {f.p || 0}%・K {f.k || 0}%{f.mg ? `・苦土 ${f.mg}%` : ""}
                      {f.ca ? `・石灰 ${f.ca}%` : ""}
                    </div>
                  </div>
                  <span className="rec-chevron">
                    <Icon name="next" />
                  </span>
                </button>
              ))}
            </div>
          ))}

        {tab === "material" &&
          (materials.length === 0 ? (
            <Empty icon="box" title="資材が登録されていません" desc="マルチ・ポット・支柱など、在庫を記録できます" />
          ) : (
            <div className="stack">
              {byName(materials).map((m) => (
                <button key={m.id} className="card rec" onClick={() => setEdit({ tab: "material", id: m.id })}>
                  <span className="rec-bar" />
                  <div className="rec-body">
                    <div className="rec-title">{m.name}</div>
                    {m.category && (
                      <div className="rec-meta">
                        <span className="tag">{m.category}</span>
                      </div>
                    )}
                    {m.memo && <div className="rec-memo">{m.memo}</div>}
                  </div>
                  <div className="rec-side">
                    <div className="xs text2">在庫</div>
                    <div className="bold num" style={{ fontSize: "var(--fs-lg)" }}>
                      {m.stock || "—"}
                      <span className="small text2">{m.unit}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ))}
      </main>
      <Fab label={addLabel} onClick={() => setEdit({ tab })} />

      {edit?.tab === "pesticide" && <PesticideForm id={edit.id} onClose={() => setEdit(null)} />}
      {edit?.tab === "fertilizer" && <FertilizerForm id={edit.id} onClose={() => setEdit(null)} />}
      {edit?.tab === "material" && <MaterialForm id={edit.id} onClose={() => setEdit(null)} />}
    </>
  );
}

function load<K extends "pesticide" | "fertilizer" | "material">(kind: K, id: string | undefined) {
  if (!id) return undefined;
  const it = store.get(kind, id);
  if (!it) return undefined;
  const { id: _omit, ...rest } = it;
  void _omit;
  return rest;
}

function Footer({ id, label, onSave, onClose }: { id?: string; label: string; onSave: () => void; onClose: () => void }) {
  const removeUndo = useRemoveWithUndo();
  return (
    <>
      {id && (
        <button
          className="btn danger"
          aria-label="削除"
          onClick={() => {
            removeUndo(id, label);
            onClose();
          }}
        >
          <Icon name="trash" />
        </button>
      )}
      <button className="btn primary lg" onClick={onSave}>
        <Icon name="check" stroke={2.6} />
        {id ? "更新する" : "登録する"}
      </button>
    </>
  );
}

function PesticideForm({ id, onClose }: { id?: string; onClose: () => void }) {
  const crops = useNames("crop");
  const cloud = useCloud();
  const { toast } = useFeedback();
  const [f, setF] = useState<Pesticide>(() => ({ ...emptyPesticide(), ...load("pesticide", id) }));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aiErr, setAiErr] = useState("");
  const set = <K extends keyof Pesticide>(k: K, v: Pesticide[K]) => setF((x) => ({ ...x, [k]: v }));
  const canAi = !!cloud.user && aiAvailable();
  const extraCrops = f.applicableCrops.filter((c) => !crops.includes(c));
  const [otherCrops, setOtherCrops] = useState(extraCrops.join("、"));

  const fill = async () => {
    if (!f.name.trim() || busy) return;
    setBusy(true);
    setAiErr("");
    try {
      const r = await askPesticideInfo(f.name);
      setF((x) => ({
        ...x,
        fracCode: r.fracCode ?? x.fracCode,
        iracCode: r.iracCode ?? x.iracCode,
        maxUses: r.maxUses ?? x.maxUses,
        preharvest: r.preharvest ?? x.preharvest,
        pests: r.pests ?? x.pests,
        memo: r.memo ?? x.memo,
        applicableCrops: r.applicableCrops?.length ? [...new Set([...x.applicableCrops, ...r.applicableCrops])] : x.applicableCrops,
      }));
      if (r.applicableCrops?.length) {
        const ex = [...new Set([...f.applicableCrops, ...r.applicableCrops])].filter((c) => !crops.includes(c));
        setOtherCrops(ex.join("、"));
      }
      toast("AIが入力しました。ラベルと見比べて確認してください");
    } catch (e) {
      setAiErr(e instanceof Error ? e.message : "AIの取得に失敗しました");
    }
    setBusy(false);
  };

  const save = () => {
    setTried(true);
    if (!f.name.trim()) return;
    const others = otherCrops.split(/[、,，\s]+/).map((s) => s.trim()).filter(Boolean);
    const applicableCrops = [...new Set([...f.applicableCrops.filter((c) => crops.includes(c)), ...others])];
    store.put("pesticide", { ...f, name: f.name.trim(), applicableCrops }, id);
    toast(id ? "農薬を更新しました" : "農薬を登録しました");
    onClose();
  };

  return (
    <Sheet title={id ? "農薬を編集" : "農薬を登録"} onClose={onClose} full footer={<Footer id={id} label="農薬" onSave={save} onClose={onClose} />}>
      <Field label="農薬名" required htmlFor="p-name" error={tried && !f.name.trim() ? "農薬名を入れてください" : undefined}>
        <TextInput id="p-name" value={f.name} onChange={(v) => set("name", v)} placeholder="例：アファーム乳剤" />
        <button className="btn block" style={{ marginTop: "var(--sp-2)" }} disabled={!canAi || !f.name.trim() || busy} onClick={fill}>
          {busy ? <span className="spinner" style={{ width: 20, height: 20 }} /> : <Icon name="spark" />}
          {busy ? "AIが調べています…" : "AIで自動入力"}
        </button>
        {!canAi && (
          <div className="xs text2" style={{ marginTop: 4 }}>
            AI自動入力はクラウドにログインすると使えます。{aiReason(cloud)}
          </div>
        )}
        {aiErr && <div className="err">{aiErr}</div>}
      </Field>
      <div className="grid2">
        <Field label="FRACコード" hint="殺菌剤" htmlFor="p-frac">
          <TextInput id="p-frac" value={f.fracCode} onChange={(v) => set("fracCode", v)} placeholder="例：M1" />
        </Field>
        <Field label="IRACコード" hint="殺虫剤" htmlFor="p-irac">
          <TextInput id="p-irac" value={f.iracCode} onChange={(v) => set("iracCode", v)} placeholder="例：6" />
        </Field>
        <Field label="年間の使用上限" htmlFor="p-max">
          <NumInput id="p-max" value={f.maxUses} onChange={(v) => set("maxUses", v)} suffix="回" integer />
        </Field>
        <Field label="収穫前日数" htmlFor="p-pre">
          <NumInput id="p-pre" value={f.preharvest} onChange={(v) => set("preharvest", v)} suffix="日" integer />
        </Field>
      </div>
      <Field label="対象の病害虫" htmlFor="p-pests">
        <TextInput id="p-pests" value={f.pests} onChange={(v) => set("pests", v)} placeholder="例：アザミウマ、灰色かび病" />
      </Field>
      <Field label="使える作物（適用作物）" hint="ラベルにある作物を選ぶ">
        <MultiChips options={crops} value={f.applicableCrops.filter((c) => crops.includes(c))} onChange={(v) => setF((x) => ({ ...x, applicableCrops: [...v, ...x.applicableCrops.filter((c) => !crops.includes(c))] }))} />
      </Field>
      <Field label="ほかの適用作物" hint="「、」で区切る。作物リストと同じ名前で入れてください" htmlFor="p-other">
        <TextInput id="p-other" value={otherCrops} onChange={setOtherCrops} placeholder="例：なす、ピーマン" />
      </Field>
      <Field label="メモ" htmlFor="p-memo">
        <textarea id="p-memo" className="textarea" value={f.memo} onChange={(e) => set("memo", e.target.value)} />
      </Field>
    </Sheet>
  );
}

function FertilizerForm({ id, onClose }: { id?: string; onClose: () => void }) {
  const { toast } = useFeedback();
  const [f, setF] = useState<Fertilizer>(() => ({ ...emptyFertilizer(), ...load("fertilizer", id) }));
  const [tried, setTried] = useState(false);
  const set = <K extends keyof Fertilizer>(k: K, v: Fertilizer[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = () => {
    setTried(true);
    if (!f.name.trim()) return;
    store.put("fertilizer", { ...f, name: f.name.trim() }, id);
    toast(id ? "肥料を更新しました" : "肥料を登録しました");
    onClose();
  };
  return (
    <Sheet title={id ? "肥料を編集" : "肥料を登録"} onClose={onClose} full footer={<Footer id={id} label="肥料" onSave={save} onClose={onClose} />}>
      <Field label="肥料名" required htmlFor="f-name" error={tried && !f.name.trim() ? "肥料名を入れてください" : undefined}>
        <TextInput id="f-name" value={f.name} onChange={(v) => set("name", v)} placeholder="例：苦土石灰、CDU複合" />
      </Field>
      <Field label="種類">
        <Chips options={FERTILIZER_TYPES} value={f.type} onChange={(v) => v && set("type", v)} allowEmpty={false} />
      </Field>
      <div className="grid2">
        <Field label="1袋の重さ" htmlFor="f-bag">
          <NumInput id="f-bag" value={f.bagWeight} onChange={(v) => set("bagWeight", v)} suffix="kg" />
        </Field>
        <Field label="1袋の値段" htmlFor="f-price">
          <NumInput id="f-price" value={f.price} onChange={(v) => set("price", v)} suffix="円" integer />
        </Field>
      </div>
      <div className="label small bold text2" style={{ marginBottom: "var(--sp-2)" }}>
        成分（%）
      </div>
      <div className="grid3">
        <Field label="窒素 N">
          <NumInput value={f.n} onChange={(v) => set("n", v)} suffix="%" />
        </Field>
        <Field label="リン酸 P">
          <NumInput value={f.p} onChange={(v) => set("p", v)} suffix="%" />
        </Field>
        <Field label="カリ K">
          <NumInput value={f.k} onChange={(v) => set("k", v)} suffix="%" />
        </Field>
      </div>
      <div className="grid2">
        <Field label="苦土 Mg">
          <NumInput value={f.mg} onChange={(v) => set("mg", v)} suffix="%" />
        </Field>
        <Field label="石灰 Ca">
          <NumInput value={f.ca} onChange={(v) => set("ca", v)} suffix="%" />
        </Field>
      </div>
      <Field label="メモ" htmlFor="f-memo">
        <textarea id="f-memo" className="textarea" value={f.memo} onChange={(e) => set("memo", e.target.value)} />
      </Field>
    </Sheet>
  );
}

function MaterialForm({ id, onClose }: { id?: string; onClose: () => void }) {
  const { toast } = useFeedback();
  const [f, setF] = useState<Material>(() => ({ ...emptyMaterial(), ...load("material", id) }));
  const [tried, setTried] = useState(false);
  const set = <K extends keyof Material>(k: K, v: Material[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = () => {
    setTried(true);
    if (!f.name.trim()) return;
    store.put("material", { ...f, name: f.name.trim() }, id);
    toast(id ? "資材を更新しました" : "資材を登録しました");
    onClose();
  };
  return (
    <Sheet title={id ? "資材を編集" : "資材を登録"} onClose={onClose} footer={<Footer id={id} label="資材" onSave={save} onClose={onClose} />}>
      <Field label="資材名" required htmlFor="m-name" error={tried && !f.name.trim() ? "資材名を入れてください" : undefined}>
        <TextInput id="m-name" value={f.name} onChange={(v) => set("name", v)} placeholder="例：黒マルチ 135cm" />
      </Field>
      <Field label="分類" htmlFor="m-cat">
        <TextInput id="m-cat" value={f.category} onChange={(v) => set("category", v)} placeholder="例：マルチ、ポット、支柱" />
      </Field>
      <div className="grid2">
        <Field label="在庫" htmlFor="m-stock">
          <NumInput id="m-stock" value={f.stock} onChange={(v) => set("stock", v)} />
        </Field>
        <Field label="単位" htmlFor="m-unit">
          <TextInput id="m-unit" value={f.unit} onChange={(v) => set("unit", v)} placeholder="本・巻・枚" />
        </Field>
      </div>
      <Field label="メモ" htmlFor="m-memo">
        <textarea id="m-memo" className="textarea" value={f.memo} onChange={(e) => set("memo", e.target.value)} />
      </Field>
    </Sheet>
  );
}
