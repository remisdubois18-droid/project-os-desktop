/**
 * « Garder comme modèle… » (D-688) : le dessin d'un schéma de projet devient un modèle du Studio, sans ses tâches ni ses votes. Depuis un
 * modèle, « Enregistrer une copie… » : elle garde aussi un dessin que le modèle, changé entre-temps, ne peut plus recevoir.
 */
import { useState, type FormEvent } from 'react';
import { DIAGRAM_TEMPLATE_TITLE_MAX, type AnyDiagramModel } from '../../../core/diagrams';
import { call } from '../../api/client';
import { useInTeam } from '../../components/message-templates';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

/** `current` : le dessin à l'écran, saisie en cours comprise ; `null` si elle est refusée. */
export function KeepAsTemplate({ title, isCopy = false, current }: { title: string; isCopy?: boolean; current: () => AnyDiagramModel | null }) {
  const [content, setContent] = useState<AnyDiagramModel | null>(null);
  return (
    <>
      <Button onClick={() => setContent(current())} data-testid="diagram-keep-template">
        {isCopy ? 'Enregistrer une copie…' : 'Garder comme modèle…'}
      </Button>
      {content && <KeepDialog title={isCopy ? `${title} (copie)` : title} isCopy={isCopy} content={content} onClose={() => setContent(null)} />}
    </>
  );
}

function KeepDialog({ title, isCopy, content, onClose }: { title: string; isCopy: boolean; content: AnyDiagramModel; onClose: () => void }) {
  const [name, setName] = useState(title.slice(0, DIAGRAM_TEMPLATE_TITLE_MAX));
  const { run, error, busy } = useRunner({ once: true });
  const inTeam = useInTeam();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('documents.createDiagramTemplate', { title: name.trim(), content }), isCopy ? 'Copie enregistrée' : 'Modèle gardé dans le Studio')) onClose();
  };
  return (
    <Modal
      title={isCopy ? 'Enregistrer une copie' : 'Garder comme modèle'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="diagram-keep" disabled={busy || !name.trim()}>
            {isCopy ? 'Enregistrer la copie' : 'Garder le modèle'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="diagram-keep" onSubmit={submit}>
        <FormField label="Nom du modèle" htmlFor="diagram-keep-name" required>
          <input id="diagram-keep-name" value={name} maxLength={DIAGRAM_TEMPLATE_TITLE_MAX} onChange={(e) => setName(e.target.value)} data-autofocus />
        </FormField>
        <p className="muted small">
          {isCopy ? 'La copie part du dessin tel qu’il est à l’écran. Le modèle d’origine ne change pas.' : 'Le dessin est copié tel qu’il est à l’écran, sans les tâches reliées ni les votes. Relisez-le : il servira dans tous vos projets.'}
          {inTeam && ' Il reste sur cet ordinateur tant que vous ne le proposez pas à l’équipe.'}
        </p>
      </form>
    </Modal>
  );
}
