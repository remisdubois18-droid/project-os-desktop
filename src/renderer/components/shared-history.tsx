/** Journal commun d'une rubrique partagée (D-1041) : qui a changé quoi, et quand. Un bouton, puis une fenêtre à lire. */
import { useState } from 'react';
import { searchFold } from '../../core/domain/search-text';
import type { SharedHistory } from '../../core/team/history';
import { useQuery } from '../api/hooks';
import { useMoreRows } from './more-rows';
import { Button, EmptyState, ErrorBanner, formatDateTime, Modal, Spinner } from './ui';
import './shared-history.css';

const SHOWN = 50;

export function SharedHistoryButton({ title, read, inTeam }: { title: string; read: () => Promise<SharedHistory>; inTeam: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Journal…</Button>
      {open && <HistoryDialog title={title} read={read} inTeam={inTeam} onClose={() => setOpen(false)} />}
    </>
  );
}

function HistoryDialog({ title, read, inTeam, onClose }: { title: string; read: () => Promise<SharedHistory>; inTeam: boolean; onClose: () => void }) {
  const q = useQuery(read, []);
  const [text, setText] = useState('');
  const words = searchFold(text).split(/\s+/).filter(Boolean);
  const all = q.data?.lines ?? [];
  const lines = all.filter((l) => words.every((w) => searchFold(`${l.by} ${l.text}`).includes(w)));
  const { shown, more } = useMoreRows(lines, SHOWN, 'lignes du journal');
  return (
    <Modal title={title} wide ownQuestion onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <ErrorBanner error={q.error} />
      {inTeam && <p className="muted small">Les changements de toute l’équipe, tels que cet ordinateur les a reçus.</p>}
      {!q.data && !q.error && <Spinner />}
      {q.data && all.length === 0 && <EmptyState title="Rien pour l’instant">Chaque ajout et chaque changement s’inscrira ici, avec son auteur et sa date.</EmptyState>}
      {all.length > 0 && (
        <>
          <input type="search" aria-label="Rechercher dans le journal" placeholder="Rechercher un nom ou une personne" value={text} onChange={(e) => setText(e.target.value)} />
          <p className="sr-only" role="status">
            {words.length > 0 ? `${lines.length} sur ${all.length}` : ''}
          </p>
          {lines.length === 0 ? (
            <p className="muted">Rien ne correspond à cette recherche.</p>
          ) : (
            <ul className="shared-history" data-testid="shared-history">
              {shown.map((l) => (
                <li key={l.id}>
                  <span className="muted small">
                    {formatDateTime(l.at)}, {l.mine ? 'vous' : l.by || 'auteur inconnu'}
                    {l.late && ' (heure à vérifier : l’horloge de cet ordinateur était en retard)'}
                  </span>
                  <span>{l.text}</span>
                </li>
              ))}
              {more}
            </ul>
          )}
          {q.data?.more && <p className="muted small">Les changements plus anciens ne sont pas montrés.</p>}
        </>
      )}
    </Modal>
  );
}
