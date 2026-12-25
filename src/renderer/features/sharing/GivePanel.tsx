/**
 * Geste « Donner un projet » (F3, UC-42 partiel) : le projet, la personne (facultative), la date de fin (facultative : sans date, le
 * don est définitif), « Voir ce qui voyage » (aperçu en lecture seule, qui montre les documents seulement sur ce poste et les pièces
 * qui restent), puis « Donner le projet ». Le fichier est en clair : l'avertissement est montré **avant** le clic, qui vaut accord. Au
 * premier geste de partage le nom est confirmé d'abord (annulé, rien n'est écrit). Les refus sont dits par la table du noyau.
 */
import { useContext, useId, useState } from 'react';
import type { NameStatus } from '../../../core/contracts/api/core';
import type { ProjectFileGivePreview, ProjectFileGiven } from '../../../core/contracts/api/projectfile';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { refusalSentence } from '../../../core/domain/sharing-text';
import { call, toApiError } from '../../api/client';
import { Button, FormField, Spinner } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import { ProjectPicker } from './ProjectPicker';
import { DatesDetails } from './DatesDetails';
import { GIVE_INTRO, GIVE_TITLE, RELAY_FOCUS_IDS, giveResultView, givePreviewView, relayFocusTarget } from './relay-messages';
import { PLAIN_MORE, PLAIN_WARNING, refusalMessage } from './sharing-messages';
import { focusId } from './use-sharing';

export function GivePanel({ projects, folderSet, name, confirmName, onGiven }: { projects: ProjectSummary[] | undefined; folderSet: boolean; name: NameStatus | undefined; confirmName: () => Promise<boolean>; onGiven: () => void }) {
  const ids = { project: useId(), to: useId(), until: useId() };
  const [projectId, setProjectId] = useState('');
  const [to, setTo] = useState('');
  const [until, setUntil] = useState('');
  const [preview, setPreview] = useState<ProjectFileGivePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ result: ProjectFileGiven; projectName: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nav = useContext(NavigationContext);
  const chosen = projects?.find((p) => p.id === projectId);
  const withTeam = chosen?.teamRights !== undefined;

  // Tout changement du choix invalide l'aperçu : on ne donne que ce qu'on a vu.
  const reset = (): void => {
    setPreview(null);
    setDone(null);
    setError(null);
  };

  const look = async () => {
    if (!chosen || busy) return;
    setBusy(true);
    reset();
    try {
      setPreview(await call('projectfile.givePreview', { projectId: chosen.id }));
      focusId(relayFocusTarget({ kind: 'give-previewed' }));
    } catch (e) {
      setError(refusalMessage(toApiError(e)));
      focusId(relayFocusTarget({ kind: 'give-refused' }));
    } finally {
      setBusy(false);
    }
  };

  const give = async () => {
    if (!chosen || !preview || busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      if (name && !name.confirmed && !(await confirmName())) return;
      const result = await call('projectfile.give', { projectId: chosen.id, plain: true, to: to.trim() === '' ? null : to.trim(), until: until === '' ? null : until });
      setDone({ result, projectName: chosen.name });
      setPreview(null);
      onGiven();
      focusId(relayFocusTarget({ kind: 'give-done' }));
    } catch (e) {
      setError(refusalMessage(toApiError(e)));
      focusId(relayFocusTarget({ kind: 'give-refused' }));
    } finally {
      setBusy(false);
    }
  };

  // La personne saisie dit ce que la phrase du prêt peut promettre (point (k) : sans destinataire, qui reprend compte avec ses propres jours).
  const view = preview ? givePreviewView(preview, { lend: until !== '', to: to.trim() === '' ? null : to.trim() }) : null;
  const result = done ? giveResultView({ to: done.result.to, until: done.result.until, fileName: done.result.fileName, unchanged: done.result.unchanged, warnings: done.result.warnings, filePending: done.result.filePending }, done.projectName) : null;
  return (
    <section aria-labelledby={RELAY_FOCUS_IDS.giveTitle} className="sharing-block">
      <h2 id={RELAY_FOCUS_IDS.giveTitle} tabIndex={-1}>
        {GIVE_TITLE}
      </h2>
      <p className="muted">{GIVE_INTRO}</p>
      {!folderSet && <p className="banner banner-warning">Aucun dossier partagé n’est choisi sur ce poste : choisissez-le d’abord, juste au-dessus.</p>}
      <ProjectPicker
        id={ids.project}
        label="Projet à donner"
        projects={projects}
        value={projectId}
        onChange={(v) => {
          setProjectId(v);
          reset();
        }}
        disabled={busy || !folderSet}
      />
      {withTeam && (
        <div className="banner banner-info" role="status" data-testid="give-team-project">
          <p>{refusalSentence('team_shared')}</p>
          <Button size="sm" onClick={() => nav?.navigate({ kind: 'section', key: 'team' })}>
            Ouvrir « Équipe »
          </Button>
        </div>
      )}
      <FormField label="À qui ? (facultatif)" htmlFor={ids.to}>
        <input
          id={ids.to}
          value={to}
          maxLength={120}
          onChange={(e) => {
            setTo(e.target.value);
            reset();
          }}
          disabled={busy || !folderSet}
        />
      </FormField>
      <FormField label="Jusqu’au (facultatif : sans date, le don est définitif)" htmlFor={ids.until}>
        <input
          id={ids.until}
          type="date"
          value={until}
          onChange={(e) => {
            setUntil(e.target.value);
            reset();
          }}
          disabled={busy || !folderSet}
        />
      </FormField>
      <p>
        <Button onClick={() => void look()} disabled={busy || !chosen || withTeam || !folderSet} aria-busy={busy}>
          Voir ce qui voyage
        </Button>
      </p>
      {view && (
        <div id={RELAY_FOCUS_IDS.givePreview} tabIndex={-1} className="sharing-result">
          <h3>Ce qui voyage avec « {view.title} »</h3>
          <ul>
            {[...view.lines, ...view.warnings, ...view.notes].map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
          {view.stays.length > 0 && (
            <>
              <h4>Ce qui reste ici</h4>
              <ul>
                {view.stays.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </>
          )}
          {view.dates && <DatesDetails dates={view.dates} />}
          <p className="sharing-plain" role="note">
            <strong>{PLAIN_WARNING}</strong> {PLAIN_MORE}
          </p>
          <p>
            <Button variant="primary" onClick={() => void give()} disabled={busy} aria-busy={busy}>
              Donner le projet
            </Button>
          </p>
        </div>
      )}
      {busy && <Spinner label="En cours…" />}
      <div role="status" aria-live="polite">
        {result && (
          <div id={RELAY_FOCUS_IDS.giveResult} tabIndex={-1} className="sharing-result">
            <p>{result.headline}</p>
            <ul>
              {result.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {error && (
        <div id={RELAY_FOCUS_IDS.giveError} tabIndex={-1} className="banner banner-error" role="alert">
          {error}
        </div>
      )}
    </section>
  );
}
