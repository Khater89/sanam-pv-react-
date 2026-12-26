// fonts are served from the site itself: IBM Plex Sans Arabic for the interface, Tajawal for the drawings and 3D labels
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-500.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-700.css';
import '@fontsource/ibm-plex-sans-arabic/latin-400.css';
import '@fontsource/ibm-plex-sans-arabic/latin-500.css';
import '@fontsource/ibm-plex-sans-arabic/latin-600.css';
import '@fontsource/ibm-plex-sans-arabic/latin-700.css';
import '@fontsource/tajawal/arabic-500.css';
import '@fontsource/tajawal/arabic-700.css';
import '@fontsource/tajawal/arabic-800.css';
import '@fontsource/tajawal/latin-500.css';
import '@fontsource/tajawal/latin-700.css';
import '@fontsource/tajawal/latin-800.css';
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
  themeColor: '#12251a',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('lang')==='en'){document.documentElement.dir='ltr';document.documentElement.lang='en'}}catch(e){}" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
