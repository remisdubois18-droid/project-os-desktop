/** Documents des autres projets montrés dans tous (D-1083), sous la liste de ceux du projet. Un clic ouvre le document dans son projet. */
import { useContext } from 'react';
import { foldText } from '../../../core/domain/text';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { requestDocument } from '../../shell/menu/document-request';
import { NavigationContext } from '../../shell/navigation';

const always = () => true;

export function CommonDocuments({ projectId, query }: { projectId: string; query: string }) {
  const nav = useContext(NavigationContext);
  // Tout changement compte : titre, projet renommé ou supprimé, document archivé.
  const commons = useQuery(() => call('documents.commons', {}), [], always);
  const wanted = foldText(query.trim());
  const shown = (commons.data ?? []).filter((d) => d.projectId !== projectId && foldText(`${d.ref} ${d.title}`).includes(wanted));
  if (shown.length === 0 || !nav) return null;
  return (
    <section className="documents-common" aria-labelledby="documents-common-title" data-testid="documents-common">
      <h3 id="documents-common-title">Communs à tous les projets</h3>
      <ul className="documents-rows">
        {shown.map((d) => (
          <li key={d.documentId}>
            <button
              type="button"
              className="documents-row"
              onClick={() => {
                requestDocument(d.projectId, d.documentId, '');
                nav.navigate({ kind: 'project', projectId: d.projectId, tab: 'tab:documents' });
              }}
            >
              <span className="documents-row-title">
                <span className="ref">{d.ref}</span> {d.title}
              </span>
              <span className="documents-row-meta small">Rangé dans « {d.projectName} »</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
