// Login page of the tool: one password field (APP_PASSWORD on Railway).
export const metadata = { title: 'دخول · Sanam PV Design Tool' };
export const dynamic = 'force-dynamic';

export default async function Login({ searchParams }) {
  const sp = (await searchParams) || {};
  const bad = sp.e === '1', next = typeof sp.next === 'string' ? sp.next : '/';
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form method="post" action="/api/login" className="w-full max-w-[380px] rounded-2xl border border-slate-200 bg-white px-7 py-9 text-center">
        <img src="/logo.png" alt="Sanam PV" className="mx-auto mb-5 w-28" />
        <h1 className="text-xl font-bold text-slate-900">Sanam PV Design Tool</h1>
        <p className="mb-6 mt-1 text-sm text-slate-600">اكتب كلمة السر للدخول</p>
        <input type="hidden" name="next" value={next} />
        <input name="password" type="password" required autoFocus autoComplete="current-password" placeholder="كلمة السر" aria-label="كلمة السر" aria-invalid={bad || undefined}
          className={'h-12 w-full rounded-xl border bg-white px-4 text-center text-base focus:outline-none focus:ring-3 focus:ring-brand-500/25 ' + (bad ? 'border-red-600' : 'border-slate-300 focus:border-brand-600')} />
        {bad && <p role="alert" className="mt-2 text-sm text-red-700">كلمة السر غلط، جرّب مرة ثانية</p>}
        <button type="submit" className="mt-4 h-12 w-full cursor-pointer rounded-xl bg-amber-400 text-base font-bold text-navy hover:bg-amber-300">دخول</button>
      </form>
    </main>
  );
}
