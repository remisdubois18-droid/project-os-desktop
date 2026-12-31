/** Documents liés (D-591) : ceux que ce document cite et ceux qui le citent. Même lien que sur la fiche d'un élément. */
import { useState } from 'react';
import type { DocumentDetail } from '../../../core/contracts/api/documents';
import { foldText } from '../../../core/domain/text';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { concernsDocuments } from './common';

export function RelatedDocuments({ doc, projectId, writable, onOpen }: { doc: DocumentDetail; projectId: string; writable: boolean; onOpen: (documentId: string) => void }) {
  const id = doc.item.id;
  const all = useQuery(() => call('documents.list', { projectId, includeArchived: true }), [projectId], concernsDocuments(projectId));
  const links = useQuery(() => call('links.list', { projectId, itemId: id, kind: CHAIN_LINK_KIND }), [projectId, id], concernsDocuments(projectId));
  const { run, error, busy } = useRunner();
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const byId = new Map((all.data ?? []).map((d) => [d.item.id, d]));
  const related = (links.data ?? []).flatMap((l) => {
    const other = byId.get(l.fromId === id ? l.toId : l.fromId);
    return other && other.item.id !== id ? [{ link: l, other, cites: l.fromId === id }] : [];
  });
  const taken = new Set(related.map((r) => r.other.item.id));
  const wanted = foldText(query.trim());
  const found = (all.data ?? []).filter((d) => d.item.id !== id && !d.archived && !taken.has(d.item.id) && foldText(`${d.item.ref} ${d.item.title}`).includes(wanted));
  const group = (cites: boolean, title: string) => {
    const list = related.filter((r) => r.cites === cites);
    return list.length === 0 ? null : (
      <div>
        <h4 className="documents-related-title">{title}</h4>
        <ul className="documents-related" data-related={cites ? 'to' : 'from'}>
          {list.map(({ link, other }) => (
            <li key={link.id}>
              <button type="button" className="link-button" onClick={() => onOpen(other.item.id)}>
                <span className="ref">{other.item.ref}</span> {other.item.title}
              </button>
              {writable && (
                <Button size="sm" variant="ghost" disabled={busy} aria-label={`Retirer le lien avec ${other.item.title}`} onClick={() => void run(() => call('links.delete', { id: link.id }), 'Lien retiré')}>
                  Retirer
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  };
  if (!writable && related.length === 0 && !links.error) return null;
  return (
    <section className="documents-block" aria-labelledby="documents-related-title" data-testid="documents-related">
      <h3 id="documents-related-title">Documents liés</h3>
      <ErrorBanner error={links.error ?? all.error ?? error} />
      {group(true, 'Ce document cite')}
      {group(false, 'Cité par')}
      {writable && (
        <Button size="sm" onClick={() => { setQuery(''); setAdding(true); }}>
          Lier un document…
        </Button>
      )}
      {adding && (
        <Modal title="Lier un document" onClose={() => setAdding(false)}>
          <FormField label="Rechercher" htmlFor="documents-related-search">
            <input id="documents-related-search" type="search" placeholder="Rechercher" title="Par titre ou par référence" value={query} maxLength={200} onChange={(e) => setQuery(e.target.value)} />
          </FormField>
          <ErrorBanner error={error} />
          {found.length === 0 && <p className="muted small">Aucun autre document à lier.</p>}
          <ul className="documents-related documents-related-choices">
            {found.slice(0, 50).map((d) => (
              <li key={d.item.id}>
                <button
                  type="button"
                  className="link-button"
                  disabled={busy}
                  onClick={async () => {
                    if (await run(() => call('links.create', { projectId, fromId: id, toId: d.item.id, kind: CHAIN_LINK_KIND }), 'Document lié')) setAdding(false);
                  }}
                >
                  <span className="ref">{d.item.ref}</span> {d.item.title}
                </button>
              </li>
            ))}
          </ul>
          {found.length > 50 && <p className="muted small">Les 50 premiers sont montrés : précisez la recherche.</p>}
        </Modal>
      )}
    </section>
  );
}
