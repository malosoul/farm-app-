// 動作確認スクリプト（農場管理アプリ / index.html）
// 使い方: node scripts/verify.cjs
// 実データは使わない。毎回まっさらなブラウザで開き、架空の出荷を登録して確かめる。
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

(async () => {
const root = path.resolve(__dirname, '..');
const server = createServer(async (req, res) => {
  try {
    const body = await readFile(path.join(root, 'index.html'));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(body);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); };

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  // CDNに繋がらない環境用：CDN_DIR に npm の node_modules を指定すると、同じ版をそこから読む
  // 例: npm i react@18.2.0 react-dom@18.2.0 @babel/standalone@7.23.2 を入れたフォルダの node_modules
  if (process.env.CDN_DIR) {
    const map = {
      'react.production.min.js': 'react/umd/react.production.min.js',
      'react-dom.production.min.js': 'react-dom/umd/react-dom.production.min.js',
      'babel.min.js': '@babel/standalone/babel.min.js',
    };
    await page.route('https://cdnjs.cloudflare.com/**', async route => {
      const file = map[path.basename(new URL(route.request().url()).pathname)];
      if (!file) return route.abort();
      route.fulfill({ contentType: 'application/javascript', body: await readFile(path.join(process.env.CDN_DIR, file)) });
    });
  }
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.getByText('FARM MANAGER').waitFor({ timeout: 30000 });
  check('起動', errors.length === 0, errors.join(' / ') || '画面が表示された');

  const shipments = () => page.evaluate(() => JSON.parse(localStorage.getItem('farm_shipment') || '[]'));
  const openForm = async () => {
    await page.getByRole('button', { name: /出荷記録/ }).last().click();
    await page.getByRole('button', { name: '＋ 出荷記録' }).click();
  };
  const fill = async () => {
    const selects = page.locator('select');
    await selects.nth(0).selectOption('トマト');
    await page.getByRole('button', { name: '中央青果（市場）' }).click();
    const nums = page.locator('input[type=number]');
    await nums.nth(0).fill('30');
    await nums.nth(1).fill('15000');
  };

  // 1. 通常の登録
  await openForm(); await fill();
  await page.getByRole('button', { name: '保存する' }).click();
  let s = await shipments();
  check('出荷1件の登録', s.length === 1, `保存件数 ${s.length}`);

  // 2. 再読込しても残る
  await page.reload();
  await page.getByText('FARM MANAGER').waitFor();
  s = await shipments();
  check('再読込後も残る', s.length === 1, `保存件数 ${s.length}`);

  // 3. 保存ボタンの二重タップ
  await page.evaluate(() => localStorage.removeItem('farm_shipment'));
  await page.reload(); await page.getByText('FARM MANAGER').waitFor();
  await openForm(); await fill();
  await page.getByRole('button', { name: '保存する' }).dblclick();
  s = await shipments();
  check('保存ボタン二重タップで1件だけ', s.length === 1, `保存件数 ${s.length}`);

  // 4. 同じ内容をもう一度入力（再入力）。現状は確認表示なしで2件目になる
  await openForm(); await fill();
  await page.getByRole('button', { name: '保存する' }).click();
  s = await shipments();
  const total = await page.getByText(/^¥[\d,]+$/).first().textContent();
  check('同じ内容の再入力に重複の注意が出る', false,
    `注意表示なし。保存件数 ${s.length}、累計売上 ${total}（参考：現状の仕様。T00-06で指摘済み）`);

  check('実行中のエラーなし', errors.length === 0, errors.join(' / ') || 'なし');
} finally {
  await browser.close();
  server.close();
}

for (const r of results) console.log(`${r.ok ? '合格' : '不合格'}  ${r.name}：${r.detail}`);
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length}項目中 ${results.length - failed} 合格 / ${failed} 不合格`);
process.exitCode = failed ? 1 : 0;
})();
