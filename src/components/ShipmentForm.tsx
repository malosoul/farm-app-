// 出荷の入力・編集シート
import { useState } from "react";
import { CHANNELS, emptyShipment, fmtDate, fmtYen, num, UNITS } from "../lib/constants";
import { preharvestBlocks } from "../lib/domain";
import { store, useItems, useNames } from "../lib/store";
import type { Shipment } from "../lib/types";
import { useFeedback, useRemoveWithUndo } from "./feedback";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { Chips, Field, NumInput, Notice, TextInput } from "./ui";

export function ShipmentForm({ id, date, onClose }: { id?: string; date?: string; onClose: () => void }) {
  const diaries = useItems("diary");
  const pesticides = useItems("pesticide");
  const crops = useNames("crop");
  const locations = useNames("location");
  const { toast, confirm } = useFeedback();
  const removeUndo = useRemoveWithUndo();

  const [form, setForm] = useState<Shipment>(() => {
    const base = emptyShipment();
    if (id) {
      const it = store.get("shipment", id);
      if (it) {
        const { id: _omit, ...rest } = it;
        void _omit;
        return { ...base, ...rest };
      }
    }
    return date ? { ...base, date } : base;
  });
  const [tried, setTried] = useState(false);
  const set = <K extends keyof Shipment>(k: K, v: Shipment[K]) => setForm((f) => ({ ...f, [k]: v }));

  const blocks = preharvestBlocks(diaries, pesticides, form.crop, form.location, form.date);
  const cropOpts = form.crop && !crops.includes(form.crop) ? [...crops, form.crop] : crops;
  const locOpts = form.location && !locations.includes(form.location) ? [...locations, form.location] : locations;
  const chOpts = form.channel && !CHANNELS.includes(form.channel) ? [...CHANNELS, form.channel] : CHANNELS;
  const unitPrice = num(form.amount) > 0 && num(form.price) > 0 ? num(form.price) / num(form.amount) : 0;

  const errs = { crop: !form.crop, channel: !form.channel, amount: !num(form.amount) };
  const save = async () => {
    setTried(true);
    if (errs.crop || errs.channel || errs.amount) return;
    if (blocks.length) {
      const ok = await confirm({
        title: "このまま記録しますか？",
        message: `収穫前日数が足りません（${blocks.map((b) => `${b.pesticideName}：${fmtDate(b.okDate)}から`).join("、")}）`,
        ok: "それでも記録する",
        cancel: "やめる",
        danger: true,
      });
      if (!ok) return;
    }
    store.put("shipment", form, id);
    toast(id ? "出荷記録を更新しました" : "出荷を記録しました");
    onClose();
  };

  return (
    <Sheet
      title={id ? "出荷を編集" : "出荷を記録"}
      onClose={onClose}
      full
      footer={
        <>
          {id && (
            <button
              className="btn danger"
              aria-label="この記録を削除"
              onClick={() => {
                removeUndo(id, "出荷記録");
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
      <Field label="日付" htmlFor="s-date">
        <input id="s-date" type="date" className="input" value={form.date} onChange={(e) => set("date", e.target.value)} />
      </Field>
      <Field label="作物" required error={tried && errs.crop ? "作物を選んでください" : undefined}>
        <Chips options={cropOpts} value={form.crop} onChange={(v) => set("crop", v)} />
      </Field>
      <Field label="場所">
        <Chips options={locOpts} value={form.location} onChange={(v) => set("location", v)} />
      </Field>

      {blocks.length > 0 && (
        <div style={{ marginBottom: "var(--sp-5)" }}>
          {blocks.map((b, i) => (
            <Notice key={i} level="danger" title={`収穫前日数が足りません（${b.pesticideName}）`} detail={`${fmtDate(b.sprayDate)}に散布 → ${fmtDate(b.okDate)}から出荷できます`} />
          ))}
        </div>
      )}

      <Field label="出荷先" required error={tried && errs.channel ? "出荷先を選んでください" : undefined}>
        <Chips options={chOpts} value={form.channel} onChange={(v) => set("channel", v)} />
      </Field>
      <Field label="数量" required htmlFor="s-amt" error={tried && errs.amount ? "数量を入れてください" : undefined}>
        <NumInput id="s-amt" value={form.amount} onChange={(v) => set("amount", v)} suffix={form.unit} placeholder="0" />
      </Field>
      <div style={{ marginTop: "calc(-1 * var(--sp-3))", marginBottom: "var(--sp-5)" }}>
        <Chips options={UNITS} value={form.unit} onChange={(v) => v && set("unit", v)} allowEmpty={false} small />
      </div>
      <Field label="金額" htmlFor="s-price" hint={unitPrice ? `1${form.unit}あたり ${fmtYen(unitPrice)}` : undefined}>
        <NumInput id="s-price" value={form.price} onChange={(v) => set("price", v)} suffix="円" placeholder="0" integer />
      </Field>
      <Field label="メモ" htmlFor="s-memo">
        <TextInput id="s-memo" value={form.memo} onChange={(v) => set("memo", v)} placeholder="等級・規格など" />
      </Field>
    </Sheet>
  );
}
