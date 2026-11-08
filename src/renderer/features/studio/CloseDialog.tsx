/**
 * Dialogue de fermeture de la fenêtre avec un brouillon modifié (SM-10, ARB-R-17) : « Enregistrer », « Quitter sans
 * enregistrer », « Annuler ». Pendant l'enregistrement, les trois boutons sont grisés et Échap, la croix et le fond ne le
 * ferment pas (sinon la fenêtre se fermerait quand même à la fin de l'enregistrement).
 */
import { Button, Modal } from '../../components/ui';

export function CloseDialog({ busy, onCancel, onQuit, onSave }: { busy: boolean; onCancel: () => void; onQuit: () => void; onSave: () => void }) {
  return (
    <Modal
      title="Enregistrer les modifications avant de fermer ?"
      onClose={busy ? () => undefined : onCancel}
      footer={
        <>
          <Button data-autofocus disabled={busy} onClick={onCancel}>
            Annuler
          </Button>
          <Button variant="danger" disabled={busy} onClick={onQuit}>
            Quitter sans enregistrer
          </Button>
          <Button variant="primary" disabled={busy} onClick={onSave}>
            Enregistrer
          </Button>
        </>
      }
    >
      <p>Ce brouillon a des modifications qui ne sont pas enregistrées. Rien n’est enregistré sans votre accord.</p>
    </Modal>
  );
}
