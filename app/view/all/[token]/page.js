// One read-only link to all projects (/view/all/<token>): the list of every project with a design, each opening in the read-only viewer.
// No password or login (proxy.js lets /view/ through); the Supabase function shared_portfolio checks the token.
import Folio from './Folio';
export const metadata = { title: 'Sanam PV · المشاريع', robots: { index: false, follow: false } };
export default async function AllProjects({ params }) {
  const { token } = await params;
  return <Folio token={String(token || '')} />;
}
