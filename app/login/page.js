// Login page of the tool: one password field (APP_PASSWORD on Railway).
export const metadata = { title: 'دخول · Sanam PV Design Tool' };
export const dynamic = 'force-dynamic';

export default async function Login({ searchParams }) {
  const sp = (await searchParams) || {};
  const bad = sp.e === '1', next = typeof sp.next === 'string' ? sp.next : '/';
  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f7fa', fontFamily: 'Tajawal, sans-serif', padding: 16 }}>
      <form method="post" action="/api/login" style={{ background: '#fff', borderRadius: 14, boxShadow: '0 6px 24px rgba(0,0,0,.08)', padding: '32px 28px', width: '100%', maxWidth: 360, textAlign: 'center' }}>
        <img src="/logo.png" alt="Sanam PV" style={{ width: 96, height: 'auto', margin: '0 auto 12px', display: 'block' }} />
        <h1 style={{ fontSize: 20, fontWeight: 800, margin: '0 0 4px' }}>Sanam PV Design Tool</h1>
        <p style={{ color: '#667', fontSize: 14, margin: '0 0 20px' }}>اكتب كلمة السر للدخول</p>
        <input type="hidden" name="next" value={next} />
        <input name="password" type="password" required autoFocus autoComplete="current-password" placeholder="كلمة السر"
          style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', fontSize: 16, border: '1px solid ' + (bad ? '#d33' : '#ccd'), borderRadius: 10, outline: 'none', textAlign: 'center' }} />
        {bad && <p style={{ color: '#d33', fontSize: 13, margin: '8px 0 0' }}>كلمة السر غلط، جرّب مرة ثانية</p>}
        <button type="submit" style={{ marginTop: 16, width: '100%', padding: '12px', fontSize: 16, fontWeight: 700, color: '#fff', background: '#f59e0b', border: 0, borderRadius: 10, cursor: 'pointer' }}>دخول</button>
      </form>
    </main>
  );
}
