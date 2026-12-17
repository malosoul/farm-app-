// 作業日誌の入力・編集シート
import { useMemo, useState } from "react";
import { emptyDiary, fmtDate, WEATHERS, WORK_TYPES } from "../lib/constants";
import { isApplicable, lastDiary, npkTotal, pesticideUsageOf, preharvestBlocks, rotationWarning } from "../lib/domain";
import { store, useItems, useNames } from "../lib/store";
import type { Diary } from "../lib/types";
import { useFeedback, useRemoveWithUndo } from "./feedback";
import { Icon, weatherIcon } from "./Icon";
import { Sheet } from "./Sheet";
import { Chips, Field, NumInput, Notice, Select, TextInput } from "./ui";

const HOURS = ["0.5", "1", "2", "3", "4", "6", "8"];

export function DiaryForm({ id, date, onClose }: { id?: string; date?: string; onClose: () => void }) {
  const diaries = useItems("diary");
  const pesticides = useItems("pesticide");
  const fertilizers = useItems("fertilizer");
  const crops = useNames("crop");
  const locations = useNames("location");
  const { toast, confirm } = useFeedback();
  const removeUndo = useRemoveWithUndo();

  const [form, setForm] = useState<Diary>(() => {
    const base = emptyDiary();
    if (id) {
      const it = store.get("diary", id);
      if (it) {
        const { id: _omit, ...rest } = it;
        void _omit;
        return { ...base, ...rest, fertilizers: rest.fertilizers ?? [] };
      }
    }
    return date ? { ...base, date } : base;
  });
  const [tried, setTried] = useState(false);
  const set = <K extends keyof Diary>(k: K, v: Diary[K]) => setForm((f) => ({ ...f, [k]: v }));

  const others = useMemo(() => diaries.filter((d) => d.id !== id), [diaries, id]);
  const last = useMemo(() => lastDiary(others), [others]);
  const isSpray = form.workType === "防除";
  const isFert = form.workType === "土づくり" || form.workType === "施肥";
  const isHarvest = form.workType === "収穫";

  const pest = pesticides.find((p) => p.id === form.pesticideId);
  const applicable = isSpray && pest ? isApplicable(pest, form.crop) : null;
  const thisYear = new Date().getFullYear();
  const formYear = Number(form.date.slice(0, 4)) || thisYear;
  const yearLabel = formYear === thisYear ? "今年" : `${formYear}年`;
  const usage = isSpray && form.pesticideId ? pesticideUsageOf(others, pesticides, form.pesticideId, formYear) : null;
  const overLimit = !!usage && usage.remaining !== null && usage.remaining <= 0;
  const rotation =
    isSpray && form.pesticideId
      ? rotationWarning(diaries, pesticides, form.pesticideId, { excludeId: id, date: form.date, crop: form.crop, location: form.location })
      : false;
  const blocks = isHarvest ? preharvestBlocks(others, pesticides, form.crop, form.location, form.date) : [];
  const npk = isFert && form.fertilizers.length ? npkTotal(form.fertilizers, fertilizers) : null;

  const cropOpts = form.crop && !crops.includes(form.crop) ? [...crops, form.crop] : crops;
  const locOpts = form.location && !locations.includes(form.location) ? [...locations, form.location] : locations;

  const save = async () => {
    setTried(true);
    if (!form.crop || !form.workType) return;
    const problems: string[] = [];
    if (isHarvest && blocks.length) problems.push(`収穫前日数が足りません（${blocks.map((b) => `${b.pesticideName}：${fmtDate(b.okDate)}から`).join("、")}）`);
    if (isSpray && overLimit && usage) problems.push(`${pest?.name ?? "この農薬"}は${yearLabel}の使用回数の上限（${usage.max}回）を超えます`);
    if (problems.length) {
      const ok = await confirm({ title: "このまま記録しますか？", message: problems.join("\n"), ok: "それでも記録する", cancel: "やめる", danger: true });
      if (!ok) return;
    }
    const data: Diary = {
      ...form,
      pesticideId: isSpray ? form.pesticideId : "",
      pest: isSpray ? form.pest : "",
      dilution: isSpray ? form.dilution : "",
      sprayAmount: isSpray ? form.sprayAmount : "",
      fertilizers: isFert ? form.fertilizers.filter((f) => f.fertilizerId) : [],
    };
    store.put("diary", data, id);
    toast(id ? "日誌を更新しました" : "作業を記録しました");
    onClose();
  };

  const updFert = (i: number, k: "fertilizerId" | "bags" | "kg", v: string) =>
    setForm((f) => ({ ...f, fertilizers: f.fertilizers.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));

  return (
    <Sheet
      title={id ? "日誌を編集" : "作業を記録"}
      onClose={onClose}
      full
      footer={
        <>
          {id && (
            <button
              className="btn danger"
              aria-label="この記録を削除"
              onClick={() => {
                removeUndo(id, "日誌");
                onClose();
              }}
            >
              <Icon name="trash" />
            </button>
          )}
          <button className="btn primary lg" onClick={() => void save()}>
            <Icon name="check" stroke={2.6} />
            {id ? "更新する" : "記録する"}
          </button>
        </>
      }
    >
      {!id && last && (
        <button
          className="btn block"
          style={{ marginBottom: "var(--sp-5)", justifyContent: "flex-start" }}
          onClick={() =>
            setForm((f) => ({
              ...f,
              crop: last.crop,
              location: last.location,
              workType: last.workType,
              ...(last.workType === "防除"
                ? { pesticideId: last.pesticideId, pest: last.pest, dilution: last.dilution, sprayAmount: last.sprayAmount }
                : {}),
            }))
          }
        >
          <Icon name="repeat" />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
            前回と同じ：{[last.crop, last.location, last.workType].filter(Boolean).join("・")}
          </span>
        </button>
      )}

      <div className="grid2">
        <Field label="日付" htmlFor="d-date">
          <input id="d-date" type="date" className="input" value={form.date} onChange={(e) => set("date", e.target.value)} />
        </Field>
        <Field label="作業時間" htmlFor="d-hours">
          <NumInput id="d-hours" value={form.hours} onChange={(v) => set("hours", v)} suffix="時間" placeholder="0" />
        </Field>
      </div>
      <div style={{ marginTop: "calc(-1 * var(--sp-3))", marginBottom: "var(--sp-5)" }}>
        <Chips options={HOURS} value={HOURS.includes(form.hours) ? form.hours : ""} onChange={(v) => set("hours", v)} small render={(h) => `${h}時間`} />
      </div>

      <Field label="作物" required error={tried && !form.crop ? "作物を選んでください" : undefined}>
        <Chips options={cropOpts} value={form.crop} onChange={(v) => set("crop", v)} />
      </Field>
      <Field label="場所">
        <Chips options={locOpts} value={form.location} onChange={(v) => set("location", v)} />
      </Field>
      <Field label="作業内容" required error={tried && !form.workType ? "作業内容を選んでください" : undefined}>
        <Chips options={WORK_TYPES} value={form.workType} onChange={(v) => set("workType", v)} />
      </Field>

      {isHarvest && blocks.length > 0 && (
        <div style={{ marginBottom: "var(--sp-5)" }}>
          {blocks.map((b, i) => (
            <Notice
              key={i}
              level="danger"
              title={`収穫前日数が足りません（${b.pesticideName}）`}
              detail={`${fmtDate(b.sprayDate)}に散布 → ${fmtDate(b.okDate)}から収穫できます`}
            />
          ))}
        </div>
      )}

      {isSpray && (
        <div className="subpanel soil">
          <div className="title">
            <Icon name="flask" /> 農薬の記録
          </div>
          <Field label="使った農薬" htmlFor="d-pest">
            {pesticides.length === 0 ? (
              <div className="small text2">農薬が登録されていません。メニューの「資材」から登録できます。</div>
            ) : (
              <Select
                id="d-pest"
                value={form.pesticideId}
                onChange={(v) => set("pesticideId", v)}
                placeholder="選んでください"
                options={[...pesticides].sort((a, b) => a.name.localeCompare(b.name, "ja")).map((p) => ({ value: p.id, label: p.name }))}
              />
            )}
          </Field>
          {(applicable !== null || usage || rotation) && (
            <div style={{ marginBottom: "var(--sp-5)" }}>
              {applicable === true && <Notice level="ok" title={`${form.crop}に使える農薬です`} />}
              {applicable === false && <Notice level="warn" title={`${form.crop}は適用作物に入っていません`} detail="登録外の使用にならないか確認してください" />}
              {usage && usage.max !== null && usage.remaining !== null && (
                <Notice
                  level={usage.remaining <= 0 ? "danger" : usage.remaining <= 1 ? "warn" : "ok"}
                  title={usage.remaining <= 0 ? `${yearLabel}の使用回数の上限に達しています` : `${yearLabel}はあと${usage.remaining}回使えます`}
                  detail={`${yearLabel} ${usage.used}/${usage.max}回使用済み（この記録を除く）`}
                />
              )}
              {rotation && <Notice level="warn" title="前回の防除と同じ系統の農薬です" detail="同じ FRAC / IRAC コードが続くと効きにくくなります。ローテーションを検討してください" />}
            </div>
          )}
          <Field label="対象の病害虫" htmlFor="d-pestname">
            <TextInput id="d-pestname" value={form.pest} onChange={(v) => set("pest", v)} placeholder="例：アザミウマ" />
          </Field>
          <div className="grid2">
            <Field label="希釈倍数" htmlFor="d-dil">
              <NumInput id="d-dil" value={form.dilution} onChange={(v) => set("dilution", v)} suffix="倍" placeholder="1000" />
            </Field>
            <Field label="散布量" htmlFor="d-amt">
              <NumInput id="d-amt" value={form.sprayAmount} onChange={(v) => set("sprayAmount", v)} suffix="L" placeholder="100" />
            </Field>
          </div>
        </div>
      )}

      {isFert && (
        <div className="subpanel green">
          <div className="title">
            <Icon name="sprout" /> 肥料の記録
          </div>
          {fertilizers.length === 0 && <div className="small text2" style={{ marginBottom: "var(--sp-3)" }}>肥料が登録されていません。メニューの「資材」から登録できます。</div>}
          {form.fertilizers.map((u, i) => {
            const f = fertilizers.find((x) => x.id === u.fertilizerId);
            return (
              <div className="subitem" key={i}>
                <div className="row" style={{ marginBottom: "var(--sp-2)" }}>
                  <div className="grow">
                    <Select value={u.fertilizerId} onChange={(v) => updFert(i, "fertilizerId", v)} placeholder="肥料を選ぶ" options={fertilizers.map((x) => ({ value: x.id, label: x.name }))} />
                  </div>
                  <button className="iconbtn" aria-label={`肥料${i + 1}を外す`} onClick={() => setForm((ff) => ({ ...ff, fertilizers: ff.fertilizers.filter((_, j) => j !== i) }))}>
                    <Icon name="trash" />
                  </button>
                </div>
                <div className="grid2">
                  <NumInput value={u.bags} onChange={(v) => updFert(i, "bags", v)} suffix="袋" placeholder="0" />
                  <NumInput value={u.kg} onChange={(v) => updFert(i, "kg", v)} suffix="kg" placeholder={f?.bagWeight ? `${f.bagWeight}/袋` : "0"} />
                </div>
                {f && (
                  <div className="xs text2" style={{ marginTop: "var(--sp-2)" }}>
                    成分 N {f.n || 0}%・P {f.p || 0}%・K {f.k || 0}%{f.bagWeight ? `・1袋 ${f.bagWeight}kg` : ""}
                  </div>
                )}
              </div>
            );
          })}
          <button className="btn block" onClick={() => setForm((f) => ({ ...f, fertilizers: [...f.fertilizers, { fertilizerId: "", bags: "", kg: "" }] }))} disabled={fertilizers.length === 0}>
            <Icon name="plus" /> 肥料を追加
          </button>
          {npk && (
            <div style={{ marginTop: "var(--sp-4)" }}>
              <div className="small bold text2" style={{ marginBottom: "var(--sp-2)" }}>
                入れた成分の合計
              </div>
              <div className="npk num">
                <div>
                  <small>窒素 N</small>
                  <b>{npk.N}</b>kg
                </div>
                <div>
                  <small>リン酸 P</small>
                  <b>{npk.P}</b>kg
                </div>
                <div>
                  <small>カリ K</small>
                  <b>{npk.K}</b>kg
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <Field label="天気">
        <Chips
          options={WEATHERS}
          value={form.weather as (typeof WEATHERS)[number]}
          onChange={(v) => set("weather", v)}
          render={(w) => (
            <>
              <Icon name={weatherIcon(w)} size={20} />
              {w}
            </>
          )}
        />
      </Field>
      <Field label="メモ" htmlFor="d-memo">
        <textarea id="d-memo" className="textarea" value={form.memo} onChange={(e) => set("memo", e.target.value)} placeholder="気づいたこと、生育の様子など" />
      </Field>
    </Sheet>
  );
}
