# Sanam PV Design Tool — Next.js

أداة تصميم أنظمة طاقة شمسية للأردن: مربوطة وهجينة ومنفصلة، بثوابت PVsyst ومعايرة على مشروع مدامة يجوز 2.

## المكونات
| المجلد | شو فيه |
|---|---|
| `lib/engine/` | محرك الحسابات، نفس كود النسخة الأولى بدون أي تغيير: PVsyst chain و PVGIS وقواعد الهيئة وفحص الـ strings |
| `lib/controller.js` | منطق التصميم: التصميم التلقائي، والمحاكاة، والفاتورة، والمشاريع، وقاعدة البيانات |
| `lib/help.js` | الشرح اللي بيطلع جنب كل رقم (؟) |
| `components/` | واجهة React: القائمة الجانبية والمشاريع، والصفحات الست، وصفحة قاعدة البيانات |
| `app/api/pvgis/route.js` | سيرفر PVGIS. المتصفح ما بيقدر يطلب PVGIS مباشرة (CORS)، فالسيرفر بيجيب البيانات وبيخزنها 30 يوم |

قاعدة البيانات Supabase (المشروع `ilmjdunufukrfbjwoyiz`): المعدات والموردين والأسعار والمشاريع، ومحمية بـ RLS.

## التشغيل محلياً
```bash
npm install
npm run dev        # http://localhost:3000
```

## النشر على Railway
1. railway.com ← **New Project** ← **Deploy from GitHub repo** ← اختار `sanam-pv-react-`.
2. **Variables** (اختياري، القيم الافتراضية موجودة بالكود):
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://ilmjdunufukrfbjwoyiz.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_KEY` = المفتاح العام (publishable)
3. **Settings ← Networking ← Generate Domain** عشان ياخد رابط.
4. أي push على `main` بيعمل deploy لحاله.

`railway.json` بيحدد أوامر البناء والتشغيل (`npm run build` و`npm start`، والـ PORT من Railway).

## Supabase Auth
بعد ما تاخد رابط Railway، ضيفه بـ Supabase ← Authentication ← URL Configuration ← Site URL / Redirect URLs.

## 🔗 Engineer link (AI employee → design tool)

The "Engineer" employee (a Claude project) reaches the tool through an MCP server at `/api/engineer`.

1. Railway → Variables: `ENGINEER_TOKEN` = a random string, 16+ characters.
2. Claude → the employee's project → Settings → Connectors → Add custom connector → URL `https://<site>/api/engineer?key=<ENGINEER_TOKEN>`.
3. Open the tool in the browser → 🤖 assistant → «🔗 ربط المهندس» → paste the same token once.

Tools: `tool_status`, `ask_assistant` (hands a whole request to the built-in assistant) and every assistant tool (`get_state`, `check_errors`, `set_location`, `draw_roof`, `run`, …). They run on the project open in that tab, so the tab must stay open. The queue lives in the server process (one replica).

## Password

The whole tool asks for a password when the Railway variable `APP_PASSWORD` is set (Railway → sanam-pv → Variables). Leave it empty to keep the tool open. Changing it logs everyone out. A login lasts until the browser is closed, and at most 12 hours. Log out at `/api/login?out=1`.
`/api/engineer` (the MCP endpoint and its browser bridge) stays outside the password and keeps using `ENGINEER_TOKEN`.
