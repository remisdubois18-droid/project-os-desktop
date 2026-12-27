/** Choisir un modèle de schéma du Studio pour le poser en image sur une diapositive libre (D-694). L'image ne suit pas le modèle s'il change. */
import { useState } from 'react';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { drawDiagramPng } from '../../../components/diagram/png-export';
import { Button, EmptyState, ErrorBanner, Modal, Spinner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';

const KINDS = { mindmap: 'Carte d’idées', procedure: 'Procédure', whiteboard: 'Tableau blanc' } as const;

export function DiagramPick({ onClose, onPicked }: { onClose: () => void; onPicked: (file: File, title: string) => void }) {
  const list = useQuery(() => call('documents.listDiagramTemplates', {}), []);
  const { run, busy, error } = useRunner();
  const [drawing, setDrawing] = useState<string | null>(null);
  const pick = async (id: string, title: string) => {
    setDrawing(id);
    const file = await run(async () => {
      const { content } = await call('documents.readDiagramTemplate', { id });
      const drawn = await drawDiagramPng(content, title);
      return new File([Uint8Array.from(atob(drawn.base64), (c) => c.charCodeAt(0))], 'schema.png', { type: 'image/png' });
    });
    setDrawing(null);
    if (!file) return;
    onPicked(file, title);
    onClose();
  };
  return (
    <Modal title="Poser un schéma" onClose={onClose} footer={<Button onClick={onClose}>Annuler</Button>}>
      <ErrorBanner error={error ?? list.error} />
      {!list.data && !list.error && <Spinner />}
      {list.data?.length === 0 && <EmptyState title="Aucun modèle de schéma">Dessinez-en un dans « Modèles de schémas », puis revenez ici.</EmptyState>}
      {list.data && list.data.length > 0 && (
        <>
          <p className="small muted">Le schéma est posé comme une image. S’il change plus tard, posez-le de nouveau.</p>
          <ul className="free-diagrams">
            {list.data.map((t) => (
              <li key={t.id}>
                <button type="button" className="template-value" disabled={busy} onClick={() => void pick(t.id, t.title)}>
                  <strong>{t.title}</strong> <span className="small muted">{drawing === t.id ? 'Préparation…' : KINDS[t.kind]}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}
