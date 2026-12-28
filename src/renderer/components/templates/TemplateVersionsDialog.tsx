/** Versions précédentes d'un modèle (D-738) : ce que chacune contenait, et la reprendre. L'état remplacé est gardé à son tour. */
import { useState } from 'react';
import type { TemplateFamily } from '../../../core/templates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../confirm-dialog';
import { formatDateTime } from '../dates';
import { Button, EmptyState, ErrorBanner, Modal, Spinner } from '../ui';
import { useRunner } from '../use-runner';
import { readTemplate, saveTemplate } from './template-gestures';
import './templates.css';

export function TemplateVersionsDialog({ family, id, title, readOnly = false, onClose, onRestored }: {
  family: TemplateFamily;
  id: string;
  title: string;
  /** Modèle archivé : ses versions se lisent, sans se reprendre. */
  readOnly?: boolean;
  onClose: () => void;
  onRestored?: () => void;
}) {
  const list = useQuery(() => call('template.versions', { family, id }), [family, id], (n) => n.some((x) => x.entityId === id));
  const [chosen, setChosen] = useState<number | null>(null);
  const shown = list.data?.find((v) => v.id === chosen) ?? list.data?.[0];
  const read = useQuery(() => (shown ? call('template.readVersion', { versionId: shown.id }) : Promise.resolve(null)), [shown?.id], () => false);
  const version = read.data && read.data.id === shown?.id ? read.data : null;
  const { run, error, busy } = useRunner({ once: true });
  const restore = async () => {
    if (!version) return;
    // Le nom d'aujourd'hui reste : seul le contenu revient.
    const done = await run(async () => {
      const now = await readTemplate(family, id);
      return saveTemplate(now, now.title, version.template);
    }, 'Version reprise');
    if (!done) return;
    onRestored?.();
    onClose();
  };
  const forget = async () => {
    if (!(await askConfirm({ title: 'Effacer les versions précédentes ?', message: `Les versions précédentes de « ${title} » seront effacées de cet ordinateur, pour de bon. Le modèle d’aujourd’hui ne change pas.`, confirmLabel: 'Effacer les versions', cancelLabel: 'Garder' }))) return;
    if (await run(() => call('template.forgetVersions', { family, id }), 'Versions effacées')) onClose();
  };
  return (
    <Modal
      title={`Versions précédentes de « ${title} »`}
      onClose={onClose}
      wide
      footer={
        <>
          {shown && <Button variant="ghost" disabled={busy} onClick={() => void forget()}>Tout effacer…</Button>}
          <Button onClick={onClose}>Fermer</Button>
          {!readOnly && shown && <Button variant="primary" disabled={busy || !version} onClick={() => void restore()}>Reprendre cette version</Button>}
        </>
      }
    >
      <ErrorBanner error={error ?? list.error ?? read.error} />
      {!list.data && !list.error && <Spinner />}
      {list.data?.length === 0 && <EmptyState title="Aucune version précédente">Chaque changement enregistré gardera ici le contenu d’avant.</EmptyState>}
      {shown && (
        <div className="template-versions" data-testid="template-versions">
          <ul>
            {list.data!.map((v) => (
              <li key={v.id}>
                <button type="button" aria-pressed={v.id === shown.id} onClick={() => setChosen(v.id)}>
                  <strong>{formatDateTime(v.savedAt)}</strong>
                  <span className="small muted">{v.savedBy}{v.title !== title && ` · « ${v.title} »`}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="template-versions-content" tabIndex={0} role="region" aria-label="Contenu de cette version">
            {version ? <p className="template-outline">{version.outline}</p> : !read.error && <Spinner />}
          </div>
        </div>
      )}
      {shown && <p className="small muted">Ces versions restent sur cet ordinateur, vingt au plus. La version d’aujourd’hui sera gardée ici si vous en reprenez une autre.</p>}
    </Modal>
  );
}
