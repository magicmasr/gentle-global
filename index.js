
const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '100kb' }));

const demoApps = [
  { id: 1, name: 'Yalla Live' },
  { id: 2, name: 'Bigo Live' },
  { id: 3, name: 'TikTok' },
  { id: 4, name: 'SoulChill' }
];

// فحص حالة السيرفر
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    app: 'GENTLE GLOBAL',
    mode: 'demo'
  });
});

// بيانات لوحة التحكم التجريبية
app.get('/api/dashboard', (req, res) => {
  res.json({
    agencyName: 'GENTLE GLOBAL',
    agencyId: '100001',
    agencies: 0,
    agents: 0,
    pendingRequests: 0,
    apps: demoApps.length,
    mode: 'demo',
    notice: 'بيانات تجريبية فقط'
  });
});

// قائمة التطبيقات
app.get('/api/apps', (req, res) => {
  res.json({ apps: demoApps });
});

// واجهة لوحة التحكم
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GENTLE GLOBAL</title>
<style>
*{box-sizing:border-box}
body{
  margin:0;
  background:#101827;
  color:white;
  font-family:Arial,sans-serif;
}
main{
  max-width:900px;
  margin:35px auto;
  padding:18px;
}
.panel{
  background:#1d293b;
  border:1px solid #34445d;
  border-radius:16px;
  padding:22px;
  margin:14px 0;
}
h1{color:#d9b66f}
.muted{color:#b8c4d6}
.grid{
  display:grid;
  grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
  gap:12px;
}
.number{
  font-size:28px;
  color:#8bd5b4;
  font-weight:bold;
}
.notice{
  background:#3a2d16;
  padding:12px;
  border-radius:10px;
  color:#ffe2a3;
}
button{
  background:#d9b66f;
  color:#172033;
  border:0;
  border-radius:9px;
  padding:12px 18px;
  font-weight:bold;
}
pre{
  white-space:pre-wrap;
  overflow-wrap:anywhere;
}
</style>
</head>
<body>
<main>
<section class="panel">
<h1>GENTLE GLOBAL</h1>
<p class="muted">لوحة الإدارة - النسخة التجريبية</p>
<div class="notice">
هذه نسخة اختبار فقط. لا توجد معاملات مالية حقيقية.
</div>
</section>

<section class="grid">
<div class="panel">
<div class="muted">معرف الوكالة</div>
<div class="number">100001</div>
</div>

<div class="panel">
<div class="muted">عدد التطبيقات</div>
<div class="number" id="apps">—</div>
</div>

<div class="panel">
<div class="muted">حالة السيرفر</div>
<div class="number" id="status">جارٍ الفحص</div>
</div>
</section>

<section class="panel">
<button id="check">فحص اتصال السيرفر</button>
<pre id="result">جاري الاتصال...</pre>
</section>
</main>

<script>
async function checkServer(){
  const status = document.getElementById('status');
  const result = document.getElementById('result');

  try {
    const response = await fetch('/api/dashboard');

    if (!response.ok) {
      throw new Error('HTTP ' + response.status);
    }

    const data = await response.json();

    status.textContent = 'متصل';
    document.getElementById('apps').textContent = data.apps;
    result.textContent = JSON.stringify(data, null, 2);

  } catch(error) {
    status.textContent = 'غير متصل';
    result.textContent = 'تعذر الاتصال: ' + error.message;
  }
}

document.getElementById('check')
  .addEventListener('click', checkServer);

checkServer();
</script>
</body>
</html>`);
});

// المسارات غير الموجودة
app.use((req, res) => {
  res.status(404).json({
    error: 'المسار غير موجود'
  });
});

// تشغيل السيرفر
app.listen(PORT, () => {
  console.log('GENTLE GLOBAL running on port ' + PORT);
});
