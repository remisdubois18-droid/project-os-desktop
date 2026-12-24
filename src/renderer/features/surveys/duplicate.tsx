/**
 * Même nom déjà présent dans un sondage nominatif (chantier SONDAGES, relance 1) : **choix explicite** entre trois gestes —
 * remplacer la réponse, garder les deux, annuler l'envoi. Échap, la croix et le fond **annulent l'envoi** : aucune fermeture
 * de la fenêtre n'enregistre quoi que ce soit (la confirmation commune à deux boutons rendait « non » pour une fermeture, et
 * « non » valait « garder les deux » : un doublon était créé en silence).
 */
import { createRoot } from 'react-dom/client';
import { openQuestion } from '../../components/confirm-dialog';
import { Button, Modal } from '../../components/ui';
import { DUPLICATE_MESSAGE, DUPLICATE_TITLE } from './messages';

export type DuplicateChoice = 'replace' | 'keep';

/** Fenêtre du choix (présentation seule). `onChoice(null)` : Échap, la croix, le fond et « Annuler l'envoi ». `replaceNote` : pourquoi remplacer n'est pas possible. */
export function DuplicateDialog({ onChoice, replaceNote }: { replaceNote?: string | undefined; onChoice: (choice: DuplicateChoice | null) => void }) {
  return (
    <Modal
      title={DUPLICATE_TITLE}
      onClose={() => onChoice(null)}
      footer={
        <>
          <Button onClick={() => onChoice(null)} data-autofocus>
            Annuler l’envoi
          </Button>
          <Button onClick={() => onChoice('keep')}>Garder les deux</Button>
          <Button variant="danger" disabled={replaceNote !== undefined} title={replaceNote} onClick={() => onChoice('replace')}>
            Remplacer la réponse
          </Button>
        </>
      }
    >
      <p data-survey="doublon">{DUPLICATE_MESSAGE}</p>
    </Modal>
  );
}

/** Pose la fenêtre et rend le choix ; `null` : envoi annulé (toute fermeture). Montée à part, comme la confirmation commune. */
export function askDuplicateChoice(replaceNote?: string): Promise<DuplicateChoice | null> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    host.setAttribute('data-confirm-host', '');
    document.body.appendChild(host);
    const root = createRoot(host);
    const done = (choice: DuplicateChoice | null) => {
      release();
      root.unmount();
      host.remove();
      resolve(choice);
    };
    const release = openQuestion(() => done(null));
    root.render(<DuplicateDialog onChoice={done} replaceNote={replaceNote} />);
  });
}

/**
 * Envoie une réponse nominative. Refus « même nom déjà présent » : demande le choix, puis renvoie avec lui. Rend `null`, sans
 * second envoi, quand la personne annule. Tout autre refus remonte tel quel.
 */
export async function sendWithDuplicateChoice<T>(send: (onDuplicate?: DuplicateChoice) => Promise<T>, ask: () => Promise<DuplicateChoice | null> = askDuplicateChoice): Promise<T | null> {
  try {
    return await send();
  } catch (e) {
    // Lecture de forme (code et motif du refus du serveur) : tout autre refus remonte tel quel.
    const refusal = e as { code?: unknown; details?: { reason?: unknown } | null } | null;
    if (refusal?.code !== 'CONFLICT' || refusal.details?.reason !== 'duplicate_respondent') throw e;
  }
  const choice = await ask();
  return choice === null ? null : send(choice);
}
