const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const db = new sqlite3.Database('./gentle_global_production.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`);
  db.run(`CREATE TABLE IF NOT EXISTS wallets (currency TEXT PRIMARY KEY, bank_balance REAL DEFAULT 0, profit_balance REAL DEFAULT 0, withdrawals_balance REAL DEFAULT 0)`);
  db.run(`CREATE TABLE IF NOT EXISTS apps (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, api_status TEXT DEFAULT 'Official API')`);
  db.run(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, app_user_id TEXT, app_name TEXT, role TEXT, bank_info TEXT, pending_balance REAL DEFAULT 0)`);
  db.run(`CREATE TABLE IF NOT EXISTS ledger (tx_id TEXT PRIMARY KEY, category TEXT, sub_type TEXT, app_name TEXT, party_name TEXT, party_id TEXT, tx_type TEXT, coins REAL DEFAULT 0, amount REAL DEFAULT 0, currency TEXT, host_net REAL DEFAULT 0, profit REAL DEFAULT 0, deduct_bank TEXT DEFAULT 'yes', payout_mode TEXT DEFAULT 'now', maker TEXT, checker TEXT, status TEXT DEFAULT 'pending', created_at TEXT)`);

  db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('agencyId', '100001')`);
  db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('agencyOwner', 'GENTLE GLOBAL')`);
  db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('masterKey', 'GG-OWNER-MASTER-KEY-2026')`);
  db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('apiKey', 'gg_live_official_api_94a8b7c6d5e4f3a2b1_gentle_global')`);
  db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('coins', '0')`);

  ['SAR', 'USD', 'EGP', 'MAD'].forEach(curr => {
    db.run(`INSERT OR IGNORE INTO wallets (currency, bank_balance, profit_balance, withdrawals_balance) VALUES (?, 0, 0, 0)`, [curr]);
  });

  ['يلا لايف (Yalla)', 'بيجو لايف (Bigo)', 'تيك توك (TikTok)', 'سول شيل (SoulChill)', 'تطبيق عام'].forEach(appName => {
    db.run(`INSERT OR IGNORE INTO apps (name) VALUES (?)`, [appName]);
  });
});

function verifyApiKey(req, res, next) {
  const clientKey = req.headers['x-api-key'] || req.body.apiKey;
  db.get(`SELECT value FROM settings WHERE key = 'apiKey'`, (err, row) => {
    if (!row || row.value !== clientKey) return res.status(401).json({ error: 'مفتاح الربط الرسمي (Official API Key) غير صالح' });
    next();
  });
}

function verifyMasterKey(req, res, next) {
  const masterKey = req.headers['x-master-key'] || req.body.masterKey;
  db.get(`SELECT value FROM settings WHERE key = 'masterKey'`, (err, row) => {
    if (!row || row.value !== masterKey) return res.status(403).json({ error: 'مفتاح الإدارة العليا (Master Key) غير صحيح' });
    next();
  });
}

app.get('/api/state', (req, res) => {
  db.all(`SELECT * FROM settings`, (err, settingsRows) => {
    const settings = {};
    (settingsRows || []).forEach(r => settings[r.key] = r.value);
    db.all(`SELECT * FROM wallets`, (err, wallets) => {
      db.all(`SELECT * FROM apps`, (err, apps) => {
        db.all(`SELECT * FROM users`, (err, users) => {
          db.all(`SELECT * FROM ledger ORDER BY rowid DESC`, (err, ledger) => {
            res.json({ settings, wallets, apps, users, ledger });
          });
        });
      });
    });
  });
});

app.post('/api/webhook/coins', verifyApiKey, (req, res) => {
  const { appName, coins, externalRef } = req.body;
  const addedCoins = parseFloat(coins) || 0;
  if (addedCoins <= 0) return res.status(400).json({ error: 'كمية الكوينزات غير صالحة' });

  db.get(`SELECT value FROM settings WHERE key = 'agencyId'`, (err, agRow) => {
    const agencyId = agRow ? agRow.value : '100001';
    db.run(`UPDATE settings SET value = CAST(CAST(value AS REAL) + ? AS TEXT) WHERE key = 'coins'`, [addedCoins]);

    const txId = 'API-' + (externalRef || Date.now().toString().slice(-6));
    const now = new Date().toLocaleString('ar-EG');
    db.run(
      `INSERT INTO ledger (tx_id, category, sub_type, app_name, party_name, party_id, tx_type, coins, amount, currency, maker, checker, status, created_at)
       VALUES (?, 'op', 'api_sync', ?, 'GENTLE GLOBAL', ?, 'تنزيل كوينزات تلقائي (Official API)', ?, 0, 'USD', 'Official API', 'اعتماد تلقائي', 'approved', ?)`,
      [txId, appName || 'Yalla', agencyId, addedCoins, now],
      () => res.json({ success: true, txId, addedCoins, agencyId })
    );
  });
});

app.post('/api/apps', verifyMasterKey, (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'اسم التطبيق مطلوب' });
  db.run(`INSERT INTO apps (name) VALUES (?)`, [name], function(err) {
    if (err) return res.status(400).json({ error: 'التطبيق موجود مسبقاً' });
    res.json({ success: true, id: this.lastID });
  });
});

app.delete('/api/apps/:id', verifyMasterKey, (req, res) => {
  db.run(`DELETE FROM apps WHERE id = ?`, [req.params.id], () => res.json({ success: true }));
});

app.post('/api/transactions', (req, res) => {
  const d = req.body;
  const txId = (d.prefix || 'TX') + '-' + Date.now().toString().slice(-6);
  const now = new Date().toLocaleString('ar-EG');
  db.run(
    `INSERT INTO ledger (tx_id, category, sub_type, app_name, party_name, party_id, tx_type, coins, amount, currency, host_net, profit, deduct_bank, payout_mode, maker, checker, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'بانتظار الاعتماد', 'pending', ?)`,
    [txId, d.category, d.subType, d.appName, d.partyName, d.partyId, d.txType, d.coins || 0, d.amount || 0, d.currency || 'SAR', d.hostNet || 0, d.profit || 0, d.deductBank || 'yes', d.payoutMode || 'now', d.maker, now],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, txId });
    }
  );
});

app.post('/api/transactions/:txId/approve', (req, res) => {
  const { checker } = req.body;
  db.get(`SELECT * FROM ledger WHERE tx_id = ?`, [req.params.txId], (err, tx) => {
    if (!tx) return res.status(404).json({ error: 'العملية غير موجودة' });
    if (tx.status === 'approved') return res.status(400).json({ error: 'العملية معتمدة مسبقاً' });
    if (tx.maker === checker) return res.status(403).json({ error: 'مخالفة رقابية: الموظف الذي ينفذ العملية لا يعتمدها بنفسه!' });

    db.run(`UPDATE ledger SET status = 'approved', checker = ? WHERE tx_id = ?`, [checker, tx.tx_id]);

    if (tx.sub_type === 'charge') {
      db.run(`UPDATE settings SET value = CAST(CAST(value AS REAL) - ? AS TEXT) WHERE key = 'coins'`, [tx.coins]);
      db.run(`UPDATE wallets SET bank_balance = bank_balance + ?, profit_balance = profit_balance + ? WHERE currency = ?`, [tx.amount, tx.profit, tx.currency]);
    } else if (tx.sub_type === 'buy') {
      db.run(`UPDATE settings SET value = CAST(CAST(value AS REAL) + ? AS TEXT) WHERE key = 'coins'`, [tx.coins]);
      if (tx.deduct_bank === 'yes') db.run(`UPDATE wallets SET bank_balance = bank_balance - ? WHERE currency = ?`, [tx.amount, tx.currency]);
    } else if (tx.sub_type === 'target') {
      db.run(`UPDATE wallets SET profit_balance = profit_balance + ?, withdrawals_balance = withdrawals_balance + ? WHERE currency = ?`, [tx.profit, tx.host_net, tx.currency]);
      if (tx.payout_mode === 'now') db.run(`UPDATE wallets SET bank_balance = bank_balance - ? WHERE currency = ?`, [tx.host_net, tx.currency]);
    } else if (tx.sub_type === 'bank_in') {
      db.run(`UPDATE wallets SET bank_balance = bank_balance + ?, profit_balance = profit_balance + ? WHERE currency = ?`, [tx.amount, tx.profit, tx.currency]);
    } else if (tx.sub_type === 'bank_out') {
      db.run(`UPDATE wallets SET bank_balance = bank_balance - ?, profit_balance = profit_balance + ? WHERE currency = ?`, [tx.amount, tx.profit, tx.currency]);
    }
    res.json({ success: true });
  });
});

app.post('/api/settings/agency', (req, res) => {
  const { agencyId, agencyOwner } = req.body;
  db.run(`UPDATE settings SET value = ? WHERE key = 'agencyId'`, [agencyId]);
  db.run(`UPDATE settings SET value = ? WHERE key = 'agencyOwner'`, [agencyOwner]);
  res.json({ success: true });
});

app.post('/api/users', (req, res) => {
  const { name, appUserId, appName, role, bankInfo } = req.body;
  db.run(`INSERT INTO users (name, app_user_id, app_name, role, bank_info) VALUES (?, ?, ?, ?, ?)`, [name, appUserId, appName, role, bankInfo], () => res.json({ success: true }));
});

app.delete('/api/users/:id', (req, res) => {
  db.run(`DELETE FROM users WHERE id = ?`, [req.params.id], () => res.json({ success: true }));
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
