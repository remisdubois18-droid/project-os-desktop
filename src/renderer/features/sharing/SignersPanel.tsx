/**
 * Bloc « Personnes reconnues » de la rubrique « Partage de projets » (F1B). Il n'apparaît que s'il a quelque chose à dire (une personne
 * reconnue, un fichier non reconnu dans la liste, un repère déjà créé) : une personne seule qui ne partage rien ne voit rien (UC-02).
 * Une ligne par personne (« Paul, reconnu le 12/09 »), « Ne plus reconnaître » avec une confirmation qui nomme la personne, et
 * « Le repère de mon ordinateur » (un geste de partage : il crée le repère s'il n'existe pas). Le focus ne se perd jamais : après un
 * retrait il va à la ligne suivante ou au bouton du repère ; chaque fenêtre rend le focus à son déclencheur.
 */
import { useRef, useState } from 'react';
import type { ProjectSignerSelf, ProjectSignerView } from '../../../core/contracts/api/projectfile';
import { call, toApiError } from '../../api/client';
import { Badge, Button, Modal } from '../../components/ui';
import { refusalMessage } from './sharing-messages';
import { MY_COMPUTER_BUTTON, MY_COMPUTER_TITLE, SIGNATURE_MEANS, SIGNERS_HINT, SIGNERS_TITLE, SIGNER_FOCUS_IDS, focusAfterRetire, myComputerView, retireConfirm, retiredWord, signerRowLabel } from './signature-messages';
import { focusId } from './use-sharing';

export function SignersPanel({ signers, self, reload }: { signers: ProjectSignerView[] | undefined; self: ProjectSignerSelf | null | undefined; reload: () => void }) {
  const [retiring, setRetiring] = useState<ProjectSignerView | null>(null);
  const [mine, setMine] = useState(false);
  const [mineSelf, setMineSelf] = useState<ProjectSignerSelf | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copied = useRef<HTMLParagraphElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const rows = signers ?? [];

  const confirmRetire = async () => {
    if (!retiring || busy) return;
    setBusy(true);
    setError(null);
    try {
      await call('projectfile.retire', { fingerprint: retiring.fingerprint });
      const target = focusAfterRetire(rows.map((r) => r.id), retiring.id);
      setRetiring(null);
      reload();
      focusId(target);
    } catch (e) {
      setError(refusalMessage(toApiError(e)));
    } finally {
      setBusy(false);
    }
  };

  /** « Le repère de mon ordinateur » : geste de partage, crée le repère s'il n'existe pas puis l'affiche. */
  const openMine = async () => {
    setBusy(true);
    setError(null);
    try {
      setMineSelf(await call('projectfile.createSigner', {}));
      setMine(true);
      reload();
    } catch (e) {
      setError(refusalMessage(toApiError(e)));
    } finally {
      setBusy(false);
    }
  };

  /** Fermer « Le repère de mon ordinateur » : le bouton était désactivé pendant l'ouverture, `Modal` n'a donc pas de focus à rendre ; il est repris ici. */
  const closeMine = () => {
    setMine(false);
    setNote(null);
    focusId(SIGNER_FOCUS_IDS.mine);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNote('Repère copié.');
    } catch {
      setNote('La copie n’a pas fonctionné : recopiez le repère à la main.');
    }
  };

  const view = myComputerView(mineSelf ?? self ?? null);
  return (
    <section aria-labelledby={SIGNER_FOCUS_IDS.title} className="sharing-block sharing-signers">
      <h2 id={SIGNER_FOCUS_IDS.title}>{SIGNERS_TITLE}</h2>
      <p className="muted">{SIGNERS_HINT}</p>
      {rows.length > 0 ? (
        <ul className="sharing-entries" aria-label="Personnes reconnues par cet ordinateur">
          {rows.map((r) => (
            <li key={r.id} id={SIGNER_FOCUS_IDS.row(r.id)} tabIndex={-1} className="sharing-entry" aria-label={signerRowLabel(r)}>
              <div className="sharing-entry-title">
                <strong>{r.label}</strong> {r.retiredAt !== null && <Badge tone="warning">{retiredWord}</Badge>}
              </div>
              <div className="muted">
                Repère de son ordinateur : <span className="sharing-short">{r.short}</span> · {signerRowLabel(r)}
              </div>
              {r.retiredAt === null && (
                <Button size="sm" aria-label={`Ne plus reconnaître ${r.label}`} onClick={() => setRetiring(r)}>
                  Ne plus reconnaître
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>Vous n’avez encore reconnu personne. Ouvrez un fichier d’une autre personne dans « Ouvrir un projet du dossier partagé » pour la reconnaître.</p>
      )}
      <p>
        <Button id={SIGNER_FOCUS_IDS.mine} onClick={() => void openMine()} disabled={busy} aria-busy={busy}>
          {MY_COMPUTER_BUTTON}
        </Button>
      </p>
      <p className="muted">{SIGNATURE_MEANS}</p>
      {error && !retiring && !mine && (
        <p className="banner banner-error" role="alert">
          {error}
        </p>
      )}
      {retiring && (
        <Modal
          title={retireConfirm(retiring.label).title}
          onClose={() => {
            setRetiring(null);
            setError(null);
          }}
          footer={
            <>
              <Button onClick={() => setRetiring(null)} disabled={busy}>
                Annuler
              </Button>
              <Button variant="primary" onClick={() => void confirmRetire()} disabled={busy} aria-busy={busy} data-autofocus>
                {retireConfirm(retiring.label).confirm}
              </Button>
            </>
          }
        >
          {retireConfirm(retiring.label).body.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </Modal>
      )}
      {mine && (
        <Modal
          title={MY_COMPUTER_TITLE}
          onClose={closeMine}
          footer={
            <>
              {view.short && <Button onClick={() => void copy(view.short!)}>Copier le repère</Button>}
              <Button variant="primary" onClick={closeMine} data-autofocus>
                Fermer
              </Button>
            </>
          }
        >
          {view.short && (
            <p>
              Repère de cet ordinateur : <strong className="sharing-short">{view.short}</strong>
            </p>
          )}
          {view.lines.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
          <p ref={copied} role="status" aria-live="polite">
            {note}
          </p>
        </Modal>
      )}
    </section>
  );
}
