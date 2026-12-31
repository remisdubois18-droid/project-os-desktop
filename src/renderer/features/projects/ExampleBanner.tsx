/** Bandeau du projet d'exemple (D-1102) : dit que c'en est un, et l'efface pour de bon après une confirmation. */
import { useState } from 'react';
import type { Project } from '../../../core/contracts/entities';
import { isBeside } from '../../../core/domain/project-writable';
import { START_SCOPE } from '../../../core/ui/layout';
import { toApiError, type ApiError } from '../../api/client';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { usePrefs } from '../../shell/menu/usePreferences';
import { useNavigation } from '../../shell/navigation';
import { eraseExample, withExample } from './example-project';
import { useSharedProject } from './SharedProjectWarning';
import { TimerNotice } from './time/StopTimer';

export function ExampleBanner({ project }: { project: Project }) {
  const prefs = usePrefs();
  const [asking, setAsking] = useState(false);
  if (prefs?.start.example !== project.id || isBeside(project)) return null;
  return (
    <div className="banner banner-info example-banner" role="note" data-testid="example-banner">
      <span>
        <strong>Projet d’exemple.</strong> Essayez tout ce que vous voulez : rien ici n’est un vrai travail.
      </span>
      <Button size="sm" onClick={() => setAsking(true)}>
        Effacer l’exemple…
      </Button>
      {asking && <EraseExampleDialog project={project} onClose={() => setAsking(false)} />}
    </div>
  );
}

function EraseExampleDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const prefs = usePrefs();
  const toast = useToast();
  const { navigate } = useNavigation();
  // Un exemple partagé avec une équipe n'est plus un simple essai : il s'efface par le chemin ordinaire, qui nomme les personnes.
  const shared = useSharedProject(project);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // Un projet clôturé ne s'efface pas : l'exemple irait à la corbeille sans pouvoir en sortir pour de bon.
  const active = project.status === 'active';
  const erase = async () => {
    setBusy(true);
    setError(null);
    try {
      await eraseExample(project);
      navigate({ kind: 'my-work' });
      toast.success('Projet d’exemple effacé.');
      // Le projet est effacé : un réglage non enregistré ne laisse qu'un identifiant sans effet.
      if (prefs) await prefs.save(START_SCOPE, withExample(prefs.start, null)).catch(() => undefined);
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Effacer le projet d’exemple ?"
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button data-autofocus onClick={onClose} disabled={busy}>
            Garder l’exemple
          </Button>
          <Button variant="danger" disabled={busy || !active || !shared.known || shared.reach !== null} onClick={() => void erase()}>
            {busy ? 'Effacement…' : 'Effacer définitivement'}
          </Button>
        </>
      }
    >
      <p>« {project.name} » et tout ce qu’il contient, y compris ce que vous y avez ajouté, sera effacé sans retour possible.</p>
      {!shared.known && !shared.error && <Spinner />}
      {!active && <p>Ce projet est clôturé ou archivé : rouvrez-le depuis sa « Fiche projet » avant de l’effacer.</p>}
      {shared.reach && <p>Ce projet est partagé avec une équipe : supprimez-le depuis sa « Fiche projet », qui dit qui est concerné.</p>}
      <TimerNotice scope={{ projectId: project.id }} />
      <ErrorBanner error={error ?? shared.error} />
    </Modal>
  );
}
