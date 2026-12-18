// Read-only link to one project (/view/<token>): opens without the tool's password or a DB login. The token is checked by the Supabase
// function shared_project; proxy.js lets /view/ through. Nothing a visitor does here is saved.
import ViewApp from './ViewApp';
export const metadata = { title: 'Sanam PV · عرض مشروع', robots: { index: false, follow: false } };
export default async function View({ params }) {
  const { token } = await params;
  return <ViewApp token={String(token || '')} />;
}
