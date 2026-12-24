/**
 * Fenêtre d'un geste du relais qui demande une saisie (F3) : le motif de « Reprendre la main » (`MOTIVE_LENGTH`) ou la nouvelle date
 * de « Prolonger ». `Modal` rend le focus au bouton qui l'a ouverte ; Échap annule : rien n'est écrit. La validation (motif, date) est
 * celle du backend : l'écran n'invente pas de règle, il montre le refus. Le formulaire est remonté à chaque changement de `relayId`
 * (clé chez l'appelant) : aucun texte d'un autre prêt ne survit.
 */
import { useId, useState, type FormEvent } from 'react';
import { MOTIVE_LENGTH, RELAY_LIMITS } from '../../../core/contracts/project-relay';
import { Button, FormField, Modal } from '../../components/ui';

export type MotiveDialogMode = { kind: 'motive'; projectName: string } | { kind: 'date'; projectName: string; current: string | null };

export function MotiveDialog({ mode, busy, error, onCancel, onConfirm }: { mode: MotiveDialogMode; busy: boolean; error: string | null; onCancel: () => void; onConfirm: (value: string) => void }) {
  const fieldId = useId();
  const [value, setValue] = useState(mode.kind === 'date' ? (mode.current ?? '') : '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim()) onConfirm(value.trim());
  };
  const motive = mode.kind === 'motive';
  return (
    <Modal
      title={motive ? `Reprendre la main sur le projet ${mode.projectName}` : `Prolonger le prêt du projet ${mode.projectName}`}
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={`${fieldId}-form`} disabled={busy || !value.trim()}>
            {motive ? 'Reprendre la main' : 'Prolonger'}
          </Button>
        </>
      }
    >
      <form id={`${fieldId}-form`} onSubmit={submit}>
        {motive ? (
          <>
            <p role="note">Le fichier donné reste dans le dossier partagé : supprimez-le à la main si vous ne voulez plus qu’on puisse l’ouvrir. Ce motif est écrit dans l’historique de ce poste.</p>
            <FormField label={`Motif (${MOTIVE_LENGTH})`} htmlFor={fieldId}>
              <textarea id={fieldId} value={value} onChange={(e) => setValue(e.target.value)} maxLength={RELAY_LIMITS.motiveMax} rows={3} data-autofocus />
            </FormField>
          </>
        ) : (
          <>
            <p role="note">Seule la date de ce poste change : l’autre personne garde la date qu’elle a lue.</p>
            <FormField label="Nouvelle date de fin" htmlFor={fieldId}>
              <input id={fieldId} type="date" value={value} onChange={(e) => setValue(e.target.value)} data-autofocus />
            </FormField>
          </>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
