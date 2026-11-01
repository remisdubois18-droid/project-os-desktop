/**
 * Fenêtre « Reconnaître cette personne » (F1B, D-88) : aucun code à recopier. Elle montre le nom écrit dans le fichier (modifiable : le
 * nom confirmé est celui que vous choisissez) et le repère de l'ordinateur signataire, à comparer avec celui que la personne vous
 * donne. Un seul clic engage : « C'est bien cette personne ». `Modal` piège le focus, Échap annule (rien n'est reconnu) et rend le focus
 * au bouton d'origine ; la réussite est traitée par l'appelant (focus sur « Reprendre »). Aucune case.
 */
import { useId, useState, type FormEvent } from 'react';
import type { ProjectFileSignature } from '../../../core/contracts/project-signature';
import { Button, FormField, Modal } from '../../components/ui';
import { recognizeView } from './signature-messages';

export function RecognizeDialog({ signature, busy, error, onCancel, onConfirm }: { signature: ProjectFileSignature; busy: boolean; error: string | null; onCancel: () => void; onConfirm: (name: string) => void }) {
  const view = recognizeView(signature);
  const fieldId = useId();
  const [name, setName] = useState(signature.name);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && !busy) onConfirm(name.trim());
  };
  return (
    <Modal
      title={view.title}
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={`${fieldId}-form`} disabled={busy || !name.trim()} aria-busy={busy}>
            {view.confirm}
          </Button>
        </>
      }
    >
      <form id={`${fieldId}-form`} onSubmit={submit}>
        {view.lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
        <p>
          Repère de son ordinateur : <strong className="sharing-short">{view.short}</strong>
        </p>
        <FormField label={view.nameLabel} htmlFor={fieldId}>
          <input id={fieldId} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} data-autofocus />
        </FormField>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
