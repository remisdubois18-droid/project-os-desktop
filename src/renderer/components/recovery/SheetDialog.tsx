/**
 * Feuille de mots à imprimer, en trois temps : le mot de passe s'il en faut un, la feuille (montrée une seule fois), puis trois mots à
 * recopier depuis la feuille. Rien n'est enregistré avant la fin. Commun à la clé de secours (D-485) et à la feuille de secours de l'équipe (D-547).
 *
 * Trois mots recopiés plutôt qu'une case « j'ai imprimé » : une impression peut échouer sans le dire (imprimante arrêtée, mauvais
 * fichier), et la personne ne le verrait que le jour où elle en a besoin.
 *
 * Les mots ne vivent que dans l'état de cette fenêtre : effacés à sa fermeture et dès que l'espace se verrouille (`useLockGuard`), jamais
 * copiés au presse-papiers, imprimés par la boîte d'impression du système (aucun fichier posé par l'application).
 */
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { foldRecoveryWord } from '../../../core/domain/recovery-key';
import { toApiError } from '../../api/client';
import { useLockGuard } from '../leave-guard';
import { printZone } from '../print/PrintButton';
import { useToast } from '../toast';
import { Button, FormField, Modal } from '../ui';
import './recovery.css';

const ASKED = 3;

/** Trois places différentes de la feuille, dans l'ordre de lecture : celles qui tirent les plus petits nombres au hasard. */
function drawPlaces(count: number): number[] {
  const drawn = [...crypto.getRandomValues(new Uint32Array(count))].map((value, place) => ({ value, place }));
  return drawn
    .sort((a, b) => a.value - b.value)
    .slice(0, ASKED)
    .map((d) => d.place)
    .sort((a, b) => a - b);
}

export interface SheetDialogProps<S extends { words: string[] }> {
  title: string;
  /** Ce que la personne doit avoir compris avant de voir la feuille. */
  understand: readonly string[];
  /** Faux : l'Espace de travail n'a pas de mot de passe, rien n'est demandé. */
  asksPassword: boolean;
  /** Le mot de passe sert encore à la fin (`confirm`) ; sinon il est oublié dès que la feuille est là. */
  keepsPassword?: boolean;
  /** Sous le mot de passe. */
  choices?: ReactNode;
  prepare: (password: string) => Promise<S>;
  pdfWarning: string;
  /** Zone imprimée (`data-print-root`). */
  printRoot: string;
  sheetTitle: string;
  /** Lignes en tête de la feuille, puis mode d'emploi sous les mots. */
  facts: (sheet: S) => readonly (readonly [label: string, value: ReactNode])[];
  howTo: ReactNode;
  checkNote: string;
  confirmLabel: string;
  /** Enregistre la feuille ; un refus se lit dans la fenêtre, qui reste ouverte. */
  confirm: (sheet: S, password: string) => Promise<void>;
  /** Dit quand la fenêtre se ferme alors que la feuille a été montrée. */
  abandoned: string;
  onClose: () => void;
}

export function SheetDialog<S extends { words: string[] }>(p: SheetDialogProps<S>) {
  const id = useId();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [sheet, setSheet] = useState<S | null>(null);
  const [printed, setPrinted] = useState(false);
  const [places, setPlaces] = useState<number[] | null>(null);
  const [copied, setCopied] = useState<Record<number, string>>({});
  const [wrong, setWrong] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // Verrouillage de l'espace : les mots quittent l'écran avant tout, et rien ne retient le verrouillage.
  useLockGuard(sheet !== null, 'save', () => {
    setSheet(null);
    setPassword('');
    setPrinted(false);
    setPlaces(null);
    setCopied({});
    setWrong([]);
    return Promise.resolve(true);
  });

  const abandon = () => {
    if (busy) return;
    if (sheet) toast.info(p.abandoned);
    p.onClose();
  };

  const prepare = (e: FormEvent) => {
    e.preventDefault();
    setFailure(null);
    setBusy(true);
    p.prepare(password)
      .then((s) => {
        setSheet(s);
        if (!p.keepsPassword) setPassword('');
      })
      .catch((err: unknown) => setFailure(toApiError(err).message))
      .finally(() => setBusy(false));
  };

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!sheet || !places) return;
    const bad = places.filter((place) => foldRecoveryWord(copied[place] ?? '') !== foldRecoveryWord(sheet.words[place]!));
    setWrong(bad);
    if (bad.length > 0) return document.getElementById(`${id}-${bad[0]}`)?.focus();
    setFailure(null);
    setBusy(true);
    try {
      await p.confirm(sheet, password);
    } catch (err) {
      setFailure(toApiError(err).message);
      setBusy(false);
      return;
    }
    p.onClose();
  };

  const refusal = failure && (
    <p className="banner banner-error" role="alert">
      {failure}
    </p>
  );

  if (!sheet) {
    return (
      <Modal
        title={p.title}
        onClose={abandon}
        footer={
          <>
            <Button onClick={abandon} disabled={busy}>
              Annuler
            </Button>
            <Button variant="primary" type="submit" form={`${id}-password-form`} disabled={busy || (p.asksPassword && !password)} data-autofocus={p.asksPassword ? undefined : true}>
              Montrer la feuille
            </Button>
          </>
        }
      >
        <ul data-recovery-understand>
          {p.understand.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <form id={`${id}-password-form`} onSubmit={prepare} data-typing-ignored>
          {p.asksPassword ? (
            <FormField label="Mot de passe de l’Espace de travail" htmlFor={`${id}-password`} required error={failure ?? undefined}>
              <input id={`${id}-password`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </FormField>
          ) : (
            refusal
          )}
          {p.choices}
        </form>
      </Modal>
    );
  }

  if (!places) {
    return (
      <Modal
        title="Imprimez cette feuille"
        onClose={abandon}
        wide
        footer={
          <>
            <Button onClick={abandon}>Abandonner</Button>
            <Button
              variant={printed ? 'secondary' : 'primary'}
              data-autofocus
              onClick={() => {
                printZone(p.printRoot);
                setPrinted(true);
              }}
            >
              Imprimer la feuille…
            </Button>
            <Button variant={printed ? 'primary' : 'secondary'} onClick={() => setPlaces(drawPlaces(sheet.words.length))}>
              J’ai ma feuille
            </Button>
          </>
        }
      >
        <p>Ces mots ne seront plus jamais montrés. Sans imprimante, recopiez-les à la main sur du papier.</p>
        <p className="banner banner-warning" role="note">
          {p.pdfWarning}
        </p>
        <section className="recovery-sheet" aria-labelledby={`${id}-sheet`} data-print-root={p.printRoot} data-recovery-sheet onCopy={(e) => e.preventDefault()}>
          <h3 id={`${id}-sheet`}>{p.sheetTitle}</h3>
          <dl className="recovery-sheet-facts">
            {p.facts(sheet).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <ol className="recovery-words">
            {sheet.words.map((w, i) => (
              <li key={i}>
                <span aria-hidden="true">{i + 1}.</span> <strong lang="fr">{w}</strong>
              </li>
            ))}
          </ol>
          {p.howTo}
        </section>
      </Modal>
    );
  }

  return (
    <Modal
      title="Vérifiez votre feuille"
      onClose={abandon}
      footer={
        <>
          <Button
            disabled={busy}
            onClick={() => {
              setPlaces(null);
              setCopied({});
              setWrong([]);
              setFailure(null);
            }}
          >
            Revoir la feuille
          </Button>
          <Button variant="primary" type="submit" form={`${id}-check-form`} disabled={busy || places.some((place) => !copied[place]?.trim())}>
            {p.confirmLabel}
          </Button>
        </>
      }
    >
      <p>{p.checkNote}</p>
      <form id={`${id}-check-form`} onSubmit={(e) => void confirm(e)} data-typing-ignored>
        {places.map((place, k) => (
          <FormField key={place} label={`Mot ${place + 1}`} htmlFor={`${id}-${place}`} required error={wrong.includes(place) ? 'Ce n’est pas ce mot-là sur la feuille : relisez-le.' : undefined}>
            <input
              id={`${id}-${place}`}
              value={copied[place] ?? ''}
              autoFocus={k === 0}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={40}
              required
              onChange={(e) => {
                setCopied((c) => ({ ...c, [place]: e.target.value }));
                setWrong((w) => w.filter((x) => x !== place));
              }}
            />
          </FormField>
        ))}
        {refusal}
      </form>
    </Modal>
  );
}
