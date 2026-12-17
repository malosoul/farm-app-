import { useRef, useState } from "react";
import { exportBackup, importBackup } from "../lib/backup";
import {
  createFarm,
  joinFarm,
  localDataCount,
  regenerateInviteCode,
  sendPasswordReset,
  signIn,
  signOut,
  signUp,
  switchFarm,
  syncNow,
  uploadLocalData,
  useCloud,
} from "../lib/cloud";
import { store, useItems } from "../lib/store";
import { useFeedback, useRemoveWithUndo } from "../components/feedback";
import { Icon } from "../components/Icon";
import { Field, Notice, Seg, TextInput, TopBar } from "../components/ui";
import { SyncLine } from "./SyncLine";

const msg = (e: unknown) => (e instanceof Error ? e.message : "うまくいきませんでした");

export function SettingsPage() {
  return (
    <>
      <TopBar title="設定" back />
      <main className="main">
        <CloudSection />
        <NameList kind="crop" title="作物リスト" placeholder="例：ズッキーニ" />
        <NameList kind="location" title="場所リスト" placeholder="例：ハウス3" />
        <BackupSection />
      </main>
    </>
  );
}

// ---------------- クラウド ----------------

function CloudSection() {
  const c = useCloud();
  return (
    <section>
      <h2 className="h2">
        <Icon name="cloud" /> データの共有
      </h2>
      {!c.configured ? (
        <Notice
          level="info"
          title="この端末だけに保存中です"
          detail="記録はこのスマホの中だけに保存されています。機種変更やブラウザのデータ消去で消えないよう、下の「バックアップ」でときどきファイルに保存してください。"
        />
      ) : !c.user ? (
        <AuthForm />
      ) : !c.farm ? (
        <FarmSetup />
      ) : (
        <FarmInfo />
      )}
    </section>
  );
}

function AuthForm() {
  const { toast } = useFeedback();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");

  const submit = async () => {
    setErr("");
    setInfo("");
    if (!email.trim() || pw.length < 6) {
      setErr("メールアドレスと6文字以上のパスワードを入れてください");
      return;
    }
    setBusy(true);
    try {
      if (mode === "in") {
        await signIn(email, pw);
        toast("ログインしました");
      } else {
        const needConfirm = await signUp(email, pw);
        if (needConfirm) {
          setInfo("確認メールを送りました。メールのリンクを開いてからログインしてください。");
          setMode("in");
        } else toast("登録しました");
      }
    } catch (e) {
      setErr(msg(e));
    }
    setBusy(false);
  };

  const reset = async () => {
    setErr("");
    setInfo("");
    if (!email.trim()) {
      setErr("先にメールアドレスを入れてください");
      return;
    }
    try {
      await sendPasswordReset(email);
      setInfo("パスワードを作り直すためのメールを送りました。");
    } catch (e) {
      setErr(msg(e));
    }
  };

  return (
    <div className="card">
      <p className="small text2" style={{ marginBottom: "var(--sp-4)" }}>
        ログインすると、記録がクラウドに保存され、家族や従業員と同じデータを見られます。電波のない畑でも記録でき、つながったときに自動で送ります。
      </p>
      <Seg
        options={[
          { value: "in", label: "ログイン" },
          { value: "up", label: "はじめての登録" },
        ]}
        value={mode}
        onChange={setMode}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="メールアドレス" htmlFor="a-email">
          <TextInput id="a-email" type="email" autoComplete="email" value={email} onChange={setEmail} placeholder="example@mail.jp" />
        </Field>
        <Field label="パスワード" hint="6文字以上" htmlFor="a-pw">
          <TextInput id="a-pw" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} value={pw} onChange={setPw} />
        </Field>
        {err && (
          <div style={{ marginBottom: "var(--sp-3)" }}>
            <Notice level="danger" title={err} />
          </div>
        )}
        {info && (
          <div style={{ marginBottom: "var(--sp-3)" }}>
            <Notice level="ok" title={info} />
          </div>
        )}
        <button className="btn primary block lg" type="submit" disabled={busy}>
          {busy ? "お待ちください…" : mode === "in" ? "ログイン" : "登録する"}
        </button>
      </form>
      {mode === "in" && (
        <button className="btn ghost block" style={{ marginTop: "var(--sp-2)" }} onClick={() => void reset()}>
          パスワードを忘れたとき
        </button>
      )}
    </div>
  );
}

function FarmSetup() {
  const c = useCloud();
  const { toast } = useFeedback();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async (f: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setErr("");
    try {
      await f();
      toast(ok);
    } catch (e) {
      setErr(msg(e));
    }
    setBusy(false);
  };
  return (
    <div className="card">
      <div className="row" style={{ marginBottom: "var(--sp-4)" }}>
        <Icon name="user" />
        <span className="grow small text2" style={{ overflowWrap: "anywhere" }}>
          {c.user?.email} でログイン中
        </span>
        <button className="btn sm" onClick={() => void signOut()}>
          ログアウト
        </button>
      </div>
      {c.farms.length > 0 && (
        <Field label="参加している農場を開く">
          <div className="chips">
            {c.farms.map((f) => (
              <button key={f.id} className="chip" disabled={busy} onClick={() => void run(() => switchFarm(f.id), `${f.name}を開きました`)}>
                {f.name}
              </button>
            ))}
          </div>
        </Field>
      )}
      <Field label="新しく農場を作る" hint="家族の代表の人" htmlFor="fm-name">
        <div className="row">
          <input id="fm-name" className="input grow" value={name} onChange={(e) => setName(e.target.value)} placeholder="例：〇〇農園" />
          <button className="btn primary" disabled={busy} onClick={() => void run(() => createFarm(name), "農場を作りました")}>
            作る
          </button>
        </div>
      </Field>
      <Field label="招待コードで参加する" hint="家族・従業員" htmlFor="fm-code">
        <div className="row">
          <input id="fm-code" className="input grow num" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="招待コード" autoCapitalize="characters" />
          <button className="btn primary" disabled={busy || !code.trim()} onClick={() => void run(() => joinFarm(code.trim()), "農場に参加しました")}>
            参加
          </button>
        </div>
      </Field>
      {err && <Notice level="danger" title={err} />}
    </div>
  );
}

function FarmInfo() {
  const c = useCloud();
  const { toast, confirm } = useFeedback();
  const [busy, setBusy] = useState(false);
  const farm = c.farm!;
  const localN = localDataCount();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(farm.inviteCode);
      toast("招待コードをコピーしました");
    } catch {
      toast("コピーできませんでした。コードを書き写してください");
    }
  };
  const regen = async () => {
    if (!(await confirm({ title: "招待コードを作り直しますか？", message: "今のコードは使えなくなります。すでに参加している人はそのまま使えます。", ok: "作り直す" }))) return;
    try {
      await regenerateInviteCode();
      toast("新しい招待コードを作りました");
    } catch (e) {
      toast(msg(e));
    }
  };
  const upload = async () => {
    if (!(await confirm({ title: "この端末のデータを農場に追加しますか？", message: `この端末だけにある記録 ${localN}件 を「${farm.name}」に追加します。同じ名前の作物・農薬などは重ならないようにまとめます。`, ok: "追加する" }))) return;
    setBusy(true);
    try {
      const n = await uploadLocalData();
      toast(`${n}件を農場に追加しました`);
    } catch (e) {
      toast(msg(e));
    }
    setBusy(false);
  };
  const out = async () => {
    if (
      !(await confirm({
        title: "ログアウトしますか？",
        message: c.pending ? `まだ送っていない記録が${c.pending}件あります。電波のある所で同期してからログアウトしてください。` : "この端末では、もう一度ログインするまで農場の記録が見えなくなります。",
        ok: "ログアウト",
        danger: true,
      }))
    )
      return;
    await signOut();
    toast("ログアウトしました");
  };

  return (
    <>
      <div className="card">
        <div className="row">
          <span className="li-ico">
            <Icon name="users" />
          </span>
          <div className="grow">
            <div className="bold" style={{ fontSize: "var(--fs-lg)" }}>
              {farm.name}
            </div>
            <div className="xs text2" style={{ overflowWrap: "anywhere" }}>
              {farm.role === "owner" ? "代表者" : "メンバー"}・{c.user?.email}
            </div>
          </div>
        </div>
        <div className="divider" />
        <div className="small bold text2">招待コード（家族・従業員に伝える）</div>
        <div className="row wrap" style={{ marginTop: 4 }}>
          <span className="code grow">{farm.inviteCode}</span>
          <button className="btn sm" onClick={() => void copy()}>
            <Icon name="copy" size={18} />
            コピー
          </button>
          {farm.role === "owner" && (
            <button className="btn sm" onClick={() => void regen()}>
              作り直す
            </button>
          )}
        </div>
        {c.farms.length > 1 && (
          <>
            <div className="divider" />
            <div className="small bold text2" style={{ marginBottom: 8 }}>
              農場を切り替える
            </div>
            <div className="chips">
              {c.farms.map((f) => (
                <button key={f.id} className="chip sm" aria-pressed={f.id === farm.id} onClick={() => void switchFarm(f.id)}>
                  {f.name}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div style={{ marginTop: "var(--sp-3)" }}>
        <SyncLine />
      </div>
      <div className="grid2" style={{ marginTop: "var(--sp-3)" }}>
        <button className="btn" onClick={() => void syncNow().then(() => toast("同期しました")).catch((e) => toast(msg(e)))}>
          <Icon name="refresh" /> 今すぐ同期
        </button>
        <button className="btn" onClick={() => void out()}>
          <Icon name="logout" /> ログアウト
        </button>
      </div>
      {localN > 0 && (
        <div style={{ marginTop: "var(--sp-3)" }}>
          <Notice level="info" title={`この端末だけにある記録が${localN}件あります`} detail="ログイン前に記録したものです。農場に追加すると家族と共有できます。">
            <button className="btn sm" style={{ marginTop: 8 }} disabled={busy} onClick={() => void upload()}>
              <Icon name="upload" size={18} />
              {busy ? "追加しています…" : "この端末のデータを農場に追加"}
            </button>
          </Notice>
        </div>
      )}
    </>
  );
}

// ---------------- 作物・場所 ----------------

function NameList({ kind, title, placeholder }: { kind: "crop" | "location"; title: string; placeholder: string }) {
  const items = useItems(kind);
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const removeUndo = useRemoveWithUndo();
  const { toast } = useFeedback();
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);

  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (sorted.some((x) => x.name === n)) {
      toast(`「${n}」はすでにあります`);
      return;
    }
    const max = sorted.reduce((a, x) => Math.max(a, x.order), -1);
    store.put(kind, { name: n, order: max + 1 });
    setName("");
  };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= sorted.length) return;
    const arr = [...sorted];
    [arr[i], arr[j]] = [arr[j], arr[i]];
    // 並び順を 0,1,2… に振り直す（変わったものだけ保存）
    arr.forEach((x, k) => {
      if (x.order !== k) store.put(kind, { name: x.name, order: k }, x.id);
    });
  };

  return (
    <section>
      <h2 className="h2">
        <Icon name={kind === "crop" ? "leaf" : "pin"} /> {title}
        <span className="small text2" style={{ fontWeight: 500 }}>
          {sorted.length}件
        </span>
        <button className="more" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "閉じる" : "編集する"}
          <Icon name={open ? "up" : "down"} size={18} />
        </button>
      </h2>
      {!open ? (
        <div className="card small text2">{sorted.map((x) => x.name).join("・") || "まだありません"}</div>
      ) : (
        <>
          <div className="row" style={{ marginBottom: "var(--sp-3)" }}>
            <input
              className="input grow"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={placeholder}
              aria-label={`${title}に追加`}
              onKeyDown={(e) => e.key === "Enter" && add()}
            />
            <button className="btn primary" onClick={add} disabled={!name.trim()}>
              <Icon name="plus" /> 追加
            </button>
          </div>
          <div className="list">
            {sorted.map((x, i) => (
              <div key={x.id} className="listitem" style={{ minHeight: 56, paddingRight: 4, gap: 0 }}>
                <span className="li-body bold">{x.name}</span>
                <button className="iconbtn" aria-label={`${x.name}を上へ`} disabled={i === 0} onClick={() => move(i, -1)}>
                  <Icon name="up" />
                </button>
                <button className="iconbtn" aria-label={`${x.name}を下へ`} disabled={i === sorted.length - 1} onClick={() => move(i, 1)}>
                  <Icon name="down" />
                </button>
                <button className="iconbtn" aria-label={`${x.name}を削除`} onClick={() => removeUndo(x.id, `「${x.name}」`)}>
                  <Icon name="trash" />
                </button>
              </div>
            ))}
          </div>
          <p className="xs muted" style={{ marginTop: "var(--sp-2)" }}>
            リストから消しても、これまでの記録は消えません。
          </p>
        </>
      )}
    </section>
  );
}

// ---------------- バックアップ ----------------

function BackupSection() {
  const { toast, confirm } = useFeedback();
  const fileRef = useRef<HTMLInputElement>(null);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (!(await confirm({ title: "バックアップを読み込みますか？", message: `「${f.name}」の記録を今のデータに追加します。同じ記録は新しい方が残ります。`, ok: "読み込む" }))) {
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    try {
      const n = await importBackup(f);
      toast(`${n}件を読み込みました`);
    } catch (e) {
      toast(msg(e));
    }
    if (fileRef.current) fileRef.current.value = "";
  };
  return (
    <section>
      <h2 className="h2">
        <Icon name="file" /> バックアップ
      </h2>
      <p className="small text2" style={{ marginBottom: "var(--sp-3)" }}>
        すべての記録を1つのファイルに保存します。機種変更のときや、念のための控えに使えます。
      </p>
      <div className="grid2">
        <button
          className="btn"
          onClick={() => {
            try {
              exportBackup();
              toast("バックアップを保存しました");
            } catch (e) {
              toast(msg(e));
            }
          }}
        >
          <Icon name="download" /> 保存する
        </button>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          <Icon name="upload" /> 読み込む
        </button>
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
    </section>
  );
}
