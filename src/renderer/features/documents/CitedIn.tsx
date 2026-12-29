/** « Cité dans » (D-1081), dans la fiche d'un élément : les pages du projet qui le citent par « @ ». Rien à dire : rien ne se montre. */
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { concernsDocuments } from './common';

export function CitedIn({ projectId, itemId, onOpen }: { projectId: string; itemId: string; onOpen: ((id: string) => void) | undefined }) {
  const cited = useQuery(() => call('documents.citing', { projectId, itemId }), [projectId, itemId], concernsDocuments(projectId));
  const data = cited.data;
  if (!data || (data.documents.length === 0 && data.unread === 0)) return null;
  return (
    <section className="documents-block" aria-labelledby="item-cited-title" data-testid="item-cited">
      <h3 id="item-cited-title">Cité dans</h3>
      <ul className="documents-related">
        {data.documents.map((d) => {
          const name = <><span className="ref">{d.ref}</span> {d.title}</>;
          return <li key={d.id}>{onOpen ? <button type="button" className="link-button" onClick={() => onOpen(d.id)}>{name}</button> : name}</li>;
        })}
      </ul>
      {data.unread > 0 && <p className="muted small">{plural(data.unread, 'document qui parle de cette fiche n’a pas pu être lu', 'documents qui parlent de cette fiche n’ont pas pu être lus')}.</p>}
    </section>
  );
}
