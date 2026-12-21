// One project out of the all-projects link (/view/all/<token>/<id>): same read-only viewer as /view/<token>, with a way back to the list.
import ViewApp from '../../../[token]/ViewApp';
export const metadata = { title: 'Sanam PV · عرض مشروع', robots: { index: false, follow: false } };
export default async function FolioProject({ params }) {
  const { token, id } = await params;
  return <ViewApp token={String(token || '')} pid={String(id || '')} />;
}
