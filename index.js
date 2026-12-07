
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("Supabase environment variables are missing");
}

const baseUrl = SUPABASE_URL.replace(/\/$/, "");

function getCookie(req, name) {
  const cookies = (req.headers.cookie || "").split(";");
  const item = cookies.find(c => c.trim().startsWith(name + "="));
  return item ? decodeURIComponent(item.trim().slice(name.length + 1)) : null;
}

async function getAdmin(req) {
  const token = getCookie(req, "gg_session");
  if (!token) return null;

  const userResponse = await fetch(`${baseUrl}/auth/v1/user`, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${token}`
    }
  });

  if (!userResponse.ok) return null;

  const user = await userResponse.json();

  const profileResponse = await fetch(
    `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
    {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (!profileResponse.ok) return null;

  const profiles = await profileResponse.json();

  if (!profiles.length || profiles[0].role !== "super_admin") {
    return null;
  }

  return user;
}

app.get("/", (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GENTLE GLOBAL</title>
<style>
body{margin:0;background:#10131c;color:white;font-family:Arial;text-align:center}
main{max-width:420px;margin:70px auto;padding:25px}
h1{color:#e7bd62}
input,button{box-sizing:border-box;width:100%;padding:14px;margin:9px 0;border-radius:9px;border:0}
input{background:#252b39;color:white}
button{background:#d6ad51;color:#171717;font-weight:bold;cursor:pointer}
#panel{display:none;background:#202737;padding:20px;border-radius:12px}
#message{color:#f2c76a}
</style>
</head>
<body>
<main>
<h1>GENTLE GLOBAL</h1>
<p>لوحة الإدارة</p>
<section id="login">
<h3>تسجيل دخول الإدارة</h3>
<input id="email" type="email" placeholder="البريد الإلكتروني">
<input id="password" type="password" placeholder="كلمة المرور">
<button onclick="login()">تسجيل الدخول</button>
</section>
<section id="panel">
<h2>أهلاً بك في لوحة الإدارة</h2>
<p>تم التحقق من صلاحية Super Admin</p>
<button onclick="logout()">تسجيل الخروج</button>
</section>
<p id="message"></p>
</main>
<script>
const message = document.getElementById("message");

async function checkSession(){
  const r = await fetch("/api/me");
  if(r.ok){
    document.getElementById("login").style.display="none";
    document.getElementById("panel").style.display="block";
  }
}

async function login(){
  message.textContent="جاري التحقق...";
  const r = await fetch("/api/login",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({
      email:document.getElementById("email").value,
      password:document.getElementById("password").value
    })
  });
  const data = await r.json();
  if(!r.ok){message.textContent=data.error || "تعذر تسجيل الدخول";return;}
  message.textContent="تم تسجيل الدخول بنجاح";
  checkSession();
}

async function logout(){
  await fetch("/api/logout",{method:"POST"});
  document.getElementById("panel").style.display="none";
  document.getElementById("login").style.display="block";
  message.textContent="تم تسجيل الخروج";
}

checkSession();
</script>
</body>
</html>`);
});

app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ error: "اكتب البريد الإلكتروني وكلمة المرور" });
    }

    const response = await fetch(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY
      },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();

    if (!response.ok || !data.access_token) {
      return res.status(401).json({ error: "بيانات تسجيل الدخول غير صحيحة" });
    }

    const userResponse = await fetch(`${baseUrl}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${data.access_token}`
      }
    });

    if (!userResponse.ok) {
      return res.status(401).json({ error: "تعذر التحقق من الحساب" });
    }

    const user = await userResponse.json();

    const profileResponse = await fetch(
      `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${data.access_token}`
        }
      }
    );

    if (!profileResponse.ok) {
      return res.status(403).json({ error: "تعذر التحقق من الصلاحيات" });
    }

    const profiles = await profileResponse.json();

    if (!profiles.length || profiles[0].role !== "super_admin") {
      return res.status(403).json({ error: "الحساب لا يملك صلاحية Super Admin" });
    }

    res.setHeader("Set-Cookie",
      `gg_session=${encodeURIComponent(data.access_token)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=3600`
    );

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: "حدث خطأ في الاتصال بالخادم" });
  }
});

app.get("/api/me", async (req, res) => {
  try {
    const user = await getAdmin(req);
    if (!user) return res.status(401).json({ error: "غير مسجل الدخول" });
    res.json({ authenticated: true, role: "super_admin" });
  } catch {
    res.status(500).json({ error: "حدث خطأ" });
  }
});

app.post("/api/logout", (req, res) => {
  res.setHeader("Set-Cookie",
    "gg_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0"
  );
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log("GENTLE GLOBAL server is running");
});
