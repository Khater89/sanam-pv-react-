import './globals.css';

export const metadata = {
  title: 'Sanam PV Design Tool',
  description: 'تصميم أنظمة الطاقة الشمسية (مربوط، هجين، منفصل) للأردن بثوابت PVsyst',
  applicationName: 'Sanam PV',
  appleWebApp: { capable: true, title: 'Sanam PV', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

// Phone app look: brand colour in the status bar, zoom kept.
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0c2238',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('lang')==='en'){document.documentElement.dir='ltr';document.documentElement.lang='en'}}catch(e){}" }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
