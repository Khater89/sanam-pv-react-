'use client';
import dynamic from 'next/dynamic';
const App = dynamic(() => import('@/components/App'), { ssr: false, loading: () => <div style={{ padding: 40, textAlign: 'center', color: '#6b7686' }}>☀ Sanam PV…</div> });
export default function ViewApp({ token, pid }) { return <App share={token} pid={pid} />; }
