/**
 * Geste 1 (F2) : « Enregistrer un projet dans le dossier partagé ». Une liste de choix des projets de l'espace, l'avertissement du fichier
 * en clair **avant** le clic (le clic vaut accord), puis le résultat dans une zone `role="status"`. Au premier geste de partage la fenêtre du
 * nom s'ouvre (`confirmName`) : si la personne l'annule, rien n'est écrit. Les refus sont dits par la table du noyau ; rien n'est écrit.
 */
import { MoreHelp } from '../../components/MoreHelp';
import { useId, useState } from 'react';
import type { NameStatus } from '../../../core/contracts/api/core';
import type { ProjectFileDeposited } from '../../../core/contracts/api/projectfile';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { call, toApiError } from '../../api/client';
import { Button, Spinner } from '../../components/ui';
import { ProjectPicker } from './ProjectPicker';
import { FOCUS_IDS, PLAIN_MORE, PLAIN_WARNING, depositResultView, focusTarget, refusalMessage } from './sharing-messages';
import { focusId } from './use-sharing';

export function SaveProjectPanel({
  projects,
  folderSet,
  name,
  confirmName,
  onDeposited,
}: {
  projects: ProjectSummary[] | undefined;
  folderSet: boolean;
  name: NameStatus | undefined;
  confirmName: () => Promise<boolean>;
  onDeposited: () => void;
}) {
  const fieldId = useId();
  const [projectId, setProjectId] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ result: ProjectFileDeposited; projectName: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chosen = projects?.find((p) => p.id === projectId);

  const save = async () => {
    if (!chosen || busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      // Premier geste de partage : le nom est confirmé d'abord ; annulé, rien n'est écrit.
      if (name && !name.confirmed && !(await confirmName())) return;
      const result = await call('projectfile.deposit', { projectId: chosen.id, plain: true });
      setDone({ result, projectName: chosen.name });
      onDeposited();
      focusId(focusTarget({ kind: 'deposit-done' }));
    } catch (e) {
      setError(refusalMessage(toApiError(e)));
      focusId(focusTarget({ kind: 'deposit-refused' }));
    } finally {
      setBusy(false);
    }
  };

  const view = done ? depositResultView(done.result, done.projectName) : null;
  return (
    <section aria-labelledby="sharing-save-title" className="sharing-block">
      <h2 id="sharing-save-title">Enregistrer un projet dans le dossier partagé</h2>
      <MoreHelp lead="Une autre personne pourra l’ouvrir depuis son poste.">
        <p>Les documents restent dans le dossier partagé, ils ne sont pas copiés. Pour passer un projet à une personne avec une date de retour, utilisez « Donner un projet », plus bas.</p>
      </MoreHelp>
      {!folderSet && <p className="banner banner-warning">Aucun dossier partagé n’est choisi sur ce poste : choisissez-le d’abord, ci-dessus.</p>}
      <ProjectPicker id={fieldId} label="Projet à enregistrer" projects={projects} value={projectId} onChange={setProjectId} disabled={busy || !folderSet} />
      <p className="sharing-plain" role="note">
        <strong>{PLAIN_WARNING}</strong> {PLAIN_MORE}
      </p>
      <p>
        {/* S2 (audit de simplicité) : tant que le dossier partagé n'est pas choisi, le bouton bleu est « Choisir le dossier partagé ». */}
        <Button variant={folderSet ? 'primary' : 'secondary'} onClick={() => void save()} disabled={busy || !chosen || !folderSet} aria-busy={busy}>
          Enregistrer le projet
        </Button>
      </p>
      {busy && <Spinner label="Enregistrement en cours…" />}
      <div role="status" aria-live="polite">
        {view && (
          <div id={FOCUS_IDS.depositResult} tabIndex={-1} className="sharing-result">
            <p>{view.headline}</p>
            <ul>
              {view.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {error && (
        <div id={FOCUS_IDS.depositError} tabIndex={-1} className="banner banner-error" role="alert">
          {error}
        </div>
      )}
    </section>
  );
}
