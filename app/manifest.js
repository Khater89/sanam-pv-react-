// Lets phones install the tool as an app (Add to Home Screen on iPhone, Install app on Android).
// It opens the same Railway site, so every update reaches the phone app by itself.
export default function manifest() {
  return {
    id: '/',
    name: 'Sanam PV — تصميم الطاقة الشمسية',
    short_name: 'Sanam PV',
    description: 'تصميم أنظمة الطاقة الشمسية (مربوط، هجين، منفصل) للأردن بثوابت PVsyst',
    lang: 'ar',
    dir: 'rtl',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: '#0c2238',
    categories: ['business', 'productivity', 'utilities'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
