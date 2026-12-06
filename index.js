const express = require('express');
const cors = require('cors');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

const DB_FILE = './gentle_global_db.json';

function loadDB() {
  if (fs.existsSync(DB_FILE)) {
    try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) {}
  }
  const initial = {
    settings: {
      agencyId: '100001',
      agencyOwner: 'GENTLE GLOBAL',
      masterKey: 'GG-OWNER-MASTER-KEY-2026',
      apiKey: 'gg_live_official_api_94a8b7c6d5e4f3a2b1_gentle_global',
      coins: 0
    },
    wallets: {
      SAR: { bank_balance: 0, profit_balance: 0, withdrawals_balance: 0 },
      USD: { bank_balance: 0, profit_balance: 0, withdrawals_balance: 0 },
      EGP: { bank_balance: 0, profit_balance: 0, withdrawals_balance: 0 },
      MAD: { bank_balance: 0, profit_balance: 0, withdrawals_balance: 0 }
    },
    apps: [
      { id: 1, name: 'يلا لايف (Yalla)' },
      { id: 2, name: 'بيجو لايف (Bigo)' },
      { id: 3, name: 'تيك توك (TikTok)' },
      { id: 4, name: 'سول شيل (SoulChill)' }
    ],
    users: [],
    ledger: []
  };
  saveDB(initial);
  return initial;
}

function saveDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function verifyApiKey(req, res, next) {
  const db = loadDB();
  const clientKey = req.headers['x-api-key'] || req.body.apiKey;
  if (clientKey !== db.settings.apiKey) return res.status(401).json({ error: 'مفتاح الربط الرسمي (Official API Key) غير صالح' });
  next();
}

function verifyMasterKey(req, res, next) {
  const db = loadDB();
  const masterKey = req.headers['x-master-key'] || req.body.masterKey;
  if (masterKey !== db.settings.masterKey) return res.status(403).json({ error: 'مفتاح الإدارة العليا (Master Key) غير صحيح' });
  next();
}

app.get('/api/state', (req, res) => {
  const db = loadDB();
  const walletsArr = Object.keys(db.wallets).map(c => ({ currency: c, ...db.wallets[c] }));
  res.json({ settings: db.settings, wallets: walletsArr, apps: db.apps, users: db.users, ledger: db.ledger });
});

app.post('/api/webhook/coins', verifyApiKey, (req, res) => {
  const db = loadDB();
  const addedCoins = parseFloat(req.body.coins) || 0;
  if (addedCoins <= 0) return res.status(400).json({ error: 'كمية الكوينزات غير صالحة' });

  db.settings.coins = (parseFloat(db.settings.coins) || 0) + addedCoins;
  const txId = 'API-' + (req.body.externalRef || Date.now().toString().slice(-6));
  db.ledger.unshift({
    tx_id: txId, category: 'op', sub_type: 'api_sync', app_name: req.body.appName || 'Yalla',
    party_name: 'GENTLE GLOBAL', party_id: db.settings.agencyId, tx_type: 'تنزيل كوينزات تلقائي (Official API)',
    coins: addedCoins, amount: 0, currency: 'USD', host_net: 0, profit: 0,
    maker: 'Official API', checker: 'اعتماد تلقائي', status: 'approved', created_at: new Date().toLocaleString('ar-EG')
  });
  saveDB(db);
  res.json({ success: true, txId, addedCoins, agencyId: db.settings.agencyId });
});

app.post('/api/apps', verifyMasterKey, (req, res) => {
  const db = loadDB();
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'اسم التطبيق مطلوب' });
  db.apps.push({ id: Date.now(), name });
  saveDB(db);
  res.json({ success: true });
});

app.delete('/api/apps/:id', verifyMasterKey, (req, res) => {
  const db = loadDB();
  db.apps = db.apps.filter(a => String(a.id) !== String(req.params.id));
  saveDB(db);
  res.json({ success: true });
});

app.post('/api/transactions', (req, res) => {
  const db = loadDB();
  const d = req.body;
  const txId = (d.prefix || 'TX') + '-' + Date.now().toString().slice(-6);
  db.ledger.unshift({
    tx_id: txId, category: d.category, sub_type: d.subType, app_name: d.appName,
    party_name: d.partyName, party_id: d.partyId, tx_type: d.txType,
    coins: parseFloat(d.coins) || 0, amount: parseFloat(d.amount) || 0, currency: d.currency || 'SAR',
    host_net: parseFloat(d.hostNet) || 0, profit: parseFloat(d.profit) || 0,
    deduct_bank: d.deductBank || 'yes', payout_mode: d.payoutMode || 'now',
    maker: d.maker, checker: 'بانتظار الاعتماد', status: 'pending', created_at: new Date().toLocaleString('ar-EG')
  });
  saveDB(db);
  res.json({ success: true, txId });
});

app.post('/api/transactions/:txId/approve', (req, res) => {
  const db = loadDB();
  const tx = db.ledger.find(x => x.tx_id === req.params.txId);
  if (!tx) return res.status(404).json({ error: 'العملية غير موجودة' });
  if (tx.status === 'approved') return res.status(400).json({ error: 'معتمدة مسبقاً' });
  if (tx.maker === req.body.checker) return res.status(403).json({ error: 'مخالفة رقابية: الموظف الذي ينفذ العملية لا يعتمدها بنفسه!' });

  tx.status = 'approved';
  tx.checker = req.body.checker;
  const w = db.wallets[tx.currency] || db.wallets.SAR;

  if (tx.sub_type === 'charge') {
    db.settings.coins -= tx.coins;
    w.bank_balance += tx.amount;
    w.profit_balance += tx.profit;
  } else if (tx.sub_type === 'buy') {
    db.settings.coins += tx.coins;
    if (tx.deduct_bank === 'yes') w.bank_balance -= tx.amount;
  } else if (tx.sub_type === 'target') {
    w.profit_balance += tx.profit;
    w.withdrawals_balance += tx.host_net;
    if (tx.payout_mode === 'now') w.bank_balance -= tx.host_net;
  } else if (tx.sub_type === 'bank_in') {
    w.bank_balance += tx.amount;
    w.profit_balance += tx.profit;
  } else if (tx.sub_type === 'bank_out') {
    w.bank_balance -= tx.amount;
    w.profit_balance += tx.profit;
  }
  saveDB(db);
  res.json({ success: true });
});

app.post('/api/users', (req, res) => {
  const db = loadDB();
  db.users.push({ id: Date.now(), name: req.body.name, app_user_id: req.body.appUserId, app_name: req.body.appName, role: req.body.role, bank_info: req.body.bankInfo });
  saveDB(db);
  res.json({ success: true });
});

app.delete('/api/users/:id', (req, res) => {
  const db = loadDB();
  db.users = db.users.filter(u => String(u.id) !== String(req.params.id));
  saveDB(db);
  res.json({ success: true });
});

const HTML_DASHBOARD = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GENTLE GLOBAL - المنصة المالية المتصلة</title>
  <style>
    :root { --bg: #0f172a; --card: #1e293b; --border: #334155; --primary: #3b82f6; --success: #10b981; --warning: #f59e0b; --danger: #ef4444; --text: #f8fafc; --muted: #94a3b8; }
    * { box-sizing: border-box; font-family: system-ui, sans-serif; }
    body { margin: 0; background: var(--bg); color: var(--text); }
    .container { max-width: 1280px; margin: 0 auto; padding: 20px; }
    .header { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 20px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 15px; margin-bottom: 16px; }
    .badge { background: rgba(59, 130, 246, 0.15); border: 1px solid var(--primary); color: #93c5fd; padding: 6px 14px; border-radius: 8px; font-size: 13px; font-weight: bold; }
    .staff-bar { background: #172033; border: 1px solid var(--border); border-radius: 10px; padding: 10px 18px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
    .tab-btn { background: var(--card); color: var(--muted); border: 1px solid var(--border); padding: 12px; border-radius: 10px; cursor: pointer; font-weight: 600; flex: 1; min-width: 160px; }
    .tab-btn.active { background: var(--primary); color: #fff; }
    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 15px; margin-bottom: 20px; }
    .stat-card, .card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 18px; margin-bottom: 18px; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
    input, select { background: var(--bg); border: 1px solid var(--border); color: #fff; padding: 10px; border-radius: 8px; width: 100%; }
    .btn { background: var(--primary); color: #fff; border: none; padding: 10px 16px; border-radius: 8px; cursor: pointer; font-weight: 600; }
    .btn-success { background: var(--success); } .btn-warning { background: var(--warning); color: #000; } .btn-danger { background: var(--danger); }
    .tab-content { display: none; } .tab-content.active { display: block; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 10px; text-align: right; border-bottom: 1px solid var(--border); }
    .key-box { background: var(--bg); border: 1px dashed var(--primary); padding: 12px; border-radius: 8px; font-family: monospace; color: #38bdf8; word-break: break-all; }
  </style>
</head>
<body>
<div class="container">
  <div class="header">
    <div><h1>GENTLE GLOBAL</h1><p>المنصة المالية السحابية المتصلة (مصر • السعودية • المغرب • دولي)</p></div>
    <div style="display:flex; gap:10px;"><div class="badge">ID الوكالة: <span id="displayAgencyId">100001</span></div><div class="badge" style="color:#6ee7b7; border-color:#10b981;">متصل أونلاين ✅</div></div>
  </div>
  <div class="staff-bar">
    <strong>👤 الموظف النشط (الرقابة المزدوجة):</strong>
    <select id="currentStaffSelect" style="width:auto;" onchange="renderApprovalQueue()">
      <option value="موظف 1 (أحمد)">موظف 1 (أحمد)</option>
      <option value="موظف 2 (سارة)">موظف 2 (سارة)</option>
      <option value="المراجع المالي (Checker)">المراجع المالي (Checker)</option>
      <option value="المدير العام (GENTLE GLOBAL)">المدير العام (GENTLE GLOBAL)</option>
    </select>
  </div>
  <div class="tabs">
    <button class="tab-btn active" onclick="switchTab('t1',this)">1. العمليات (شحن / شراء / تارجت)</button>
    <button class="tab-btn" onclick="switchTab('t2',this)">2. التحويلات الدولية والبنكية</button>
