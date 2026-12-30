/**
 * Fenêtre du nom de session (F2, UC-37) : deux usages. « Confirmer » : au premier geste de partage, le nom du poste est montré et gardé
 * tel quel (aucune saisie : la confirmation n'en a pas). « Changer » : la seule modification permise, avec l'avertissement « ce sera la
 * seule fois » ; c'est elle seule qui envoie `acknowledged: true`. `Modal` rend le focus au bouton qui l'a ouverte ; Échap annule le geste
 * en cours : rien n'est écrit, rien n'est confirmé.
 */
import { useId, useState, type FormEvent } from 'react';
import { Button, FormField, Modal } from '../../components/ui';

export type NameDialogMode = { kind: 'confirm'; name: string } | { kind: 'change'; name: string };

export function NameDialog({ mode, busy, error, sharedName = null, onCancel, onConfirm }: { mode: NameDialogMode; busy: boolean; error: string | null; /** Nom qu'un autre membre porte déjà, déjà dit à la personne. */ sharedName?: string | null; onCancel: () => void; onConfirm: (newName: string | null) => void }) {
  const fieldId = useId();
  const [value, setValue] = useState(mode.name);
  if (mode.kind === 'confirm') {
    return (
      <Modal
        title="Votre nom sera dans l’historique"
        onClose={onCancel}
        footer={
          <>
            <Button onClick={onCancel} disabled={busy}>
              Annuler
            </Button>
            <Button variant="primary" onClick={() => onConfirm(null)} disabled={busy} data-autofocus>
              Garder ce nom
            </Button>
          </>
        }
      >
        <p>
          Les actions que vous faites sur un projet partagé portent votre nom : <strong>« {mode.name} »</strong>. Pour que l’on sache qui a fait quoi, ce nom est confirmé ici.
        </p>
        <p>Ensuite, vous ne pourrez le changer qu’une seule fois.</p>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </Modal>
    );
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim()) onConfirm(value.trim());
  };
  return (
    <Modal
      title="Changer mon nom (une seule fois)"
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={`${fieldId}-form`} disabled={busy || !value.trim() || value.trim() === mode.name}>
            {sharedName !== null && sharedName === value.trim() ? 'Garder ce nom quand même' : 'Changer mon nom'}
          </Button>
        </>
      }
    >
      <form id={`${fieldId}-form`} onSubmit={submit}>
        <p role="note">
          <strong>Ce sera la seule fois.</strong> Ensuite, votre nom ne pourra plus être changé. Les actions déjà faites gardent leur ancien nom dans l’historique.
        </p>
        <FormField label="Nouveau nom" htmlFor={fieldId}>
          <input id={fieldId} value={value} onChange={(e) => setValue(e.target.value)} maxLength={120} data-autofocus />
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
