/**
 * Créer ou refaire la clé de secours à imprimer (D-485, question 4), en trois temps : le mot de passe, la feuille (montrée une seule
 * fois), puis trois mots à recopier depuis la feuille. Rien n'est enregistré avant la fin.
 *
 * Trois mots recopiés plutôt qu'une case « j'ai imprimé » : une impression peut échouer sans le dire (imprimante arrêtée, mauvais
 * fichier), et la personne ne le verrait que le jour où elle en a besoin.
 *
 * Les mots ne vivent que dans l'état de cette fenêtre : effacés à sa fermeture et dès que l'espace se verrouille (`useLockGuard`), jamais
 * copiés au presse-papiers, imprimés par la boîte d'impression du système (aucun fichier posé par l'application).
 */
import { useId, useState, type FormEvent } from 'react';
import type { ApiResult } from '../../../core/contracts/api';
import { foldRecoveryWord } from '../../../core/domain/recovery-key';
import { call, toApiError } from '../../api/client';
import { useLockGuard } from '../leave-guard';
import { printZone } from '../print/PrintButton';
import { useToast } from '../toast';
import { Button, FormField, Modal } from '../ui';
import { ProjectKeysNotice } from './ProjectKeys';
import { OLD_SHEET_TRUTH, RECOVERY_PDF_WARNING, RECOVERY_UNDERSTAND, sheetDay } from './texts';
import './recovery.css';

type Sheet = ApiResult<'workspace.recoveryPrepare'>;
const PRINT_ROOT = 'cle-de-secours';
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

export function RecoverySheetDialog({ replacing, onClose, onRenewed }: { replacing: boolean; onClose: () => void; onRenewed?: () => void }) {
  const id = useId();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [renew, setRenew] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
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
    if (sheet) toast.info(replacing ? 'Feuille non enregistrée : l’ancienne reste valable. Si vous avez imprimé la nouvelle, jetez-la.' : 'Clé de secours non créée. Si vous avez imprimé la feuille, jetez-la.');
    onClose();
  };

  const prepare = (e: FormEvent) => {
    e.preventDefault();
    setFailure(null);
    setBusy(true);
    call('workspace.recoveryPrepare', { password })
      .then((s) => {
        setSheet(s);
        if (!renew) setPassword('');
      })
      .catch((err: unknown) => setFailure(toApiError(err).message))
      .finally(() => setBusy(false));
  };

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!sheet || !places) return;
    const bad = places.filter((p) => foldRecoveryWord(copied[p] ?? '') !== foldRecoveryWord(sheet.words[p]!));
    setWrong(bad);
    if (bad.length > 0) return document.getElementById(`${id}-${bad[0]}`)?.focus();
    setFailure(null);
    setBusy(true);
    try {
      await call('workspace.recoveryConfirm', { mark: sheet.mark });
    } catch (err) {
      setFailure(toApiError(err).message);
      setBusy(false);
      return;
    }
    toast.success(`Clé de secours ${replacing ? 'refaite' : 'créée'} : feuille ${sheet.mark}. Rangez-la en lieu sûr.`);
    if (replacing && renew) {
      try {
        await call('workspace.setPassword', { current: password, password, renewKey: true });
        toast.success('Clé des données renouvelée.');
        onRenewed?.();
      } catch (err) {
        toast.error('La nouvelle feuille est valable, mais la clé des données n’a pas été renouvelée', [toApiError(err).message]);
      }
    }
    onClose();
  };

  if (!sheet) {
    return (
      <Modal
        title={replacing ? 'Refaire la clé de secours' : 'Créer une clé de secours à imprimer'}
        onClose={abandon}
        footer={
          <>
            <Button onClick={abandon} disabled={busy}>
              Annuler
            </Button>
            <Button variant="primary" type="submit" form={`${id}-password-form`} disabled={busy || !password}>
              Montrer la feuille
            </Button>
          </>
        }
      >
        <ul data-recovery-understand>
          {RECOVERY_UNDERSTAND.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <form id={`${id}-password-form`} onSubmit={prepare} data-typing-ignored>
          <FormField label="Mot de passe de l’Espace de travail" htmlFor={`${id}-password`} required error={failure ?? undefined}>
            <input id={`${id}-password`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </FormField>
          {replacing && <RenewChoice id={`${id}-renew`} checked={renew} onChange={setRenew} />}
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
                printZone(PRINT_ROOT);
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
          {RECOVERY_PDF_WARNING}
        </p>
        <section className="recovery-sheet" aria-labelledby={`${id}-sheet`} data-print-root={PRINT_ROOT} data-recovery-sheet onCopy={(e) => e.preventDefault()}>
          <h3 id={`${id}-sheet`}>Clé de secours Project OS</h3>
          <dl className="recovery-sheet-facts">
            <div>
              <dt>Espace de travail</dt>
              <dd>{sheet.workspaceName}</dd>
            </div>
            <div>
              <dt>Date</dt>
              <dd>{sheetDay(sheet.createdAt)}</dd>
            </div>
            <div>
              <dt>Repère</dt>
              <dd>{sheet.mark}</dd>
            </div>
          </dl>
          <ol className="recovery-words">
            {sheet.words.map((w, i) => (
              <li key={i}>
                <span aria-hidden="true">{i + 1}.</span> <strong lang="fr">{w}</strong>
              </li>
            ))}
          </ol>
          <p>
            Mot de passe oublié : ouvrez l’Espace de travail dans Project OS, cliquez « Mot de passe oublié ? », puis « J’ai ma clé de secours ». Recopiez les mots dans
            l’ordre et choisissez un nouveau mot de passe.
          </p>
          <p>
            Ordinateur perdu : dans Project OS, choisissez « Restaurer une sauvegarde », puis « Mot de passe oublié ? ». Cette feuille ouvre les sauvegardes
            faites après sa création.
          </p>
          <p>Cette feuille ouvre tout l’Espace de travail et ses sauvegardes : rangez-la comme la clé d’un coffre, loin d’elles.</p>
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
          <Button variant="primary" type="submit" form={`${id}-check-form`} disabled={busy || places.some((p) => !copied[p]?.trim())}>
            {replacing ? 'Refaire la clé de secours' : 'Créer la clé de secours'}
          </Button>
        </>
      }
    >
      <p>Recopiez ces trois mots depuis la feuille que vous tenez. La clé de secours ne servira qu’une fois cette étape finie.</p>
      <form id={`${id}-check-form`} onSubmit={(e) => void confirm(e)} data-typing-ignored>
        {places.map((p, k) => (
          <FormField key={p} label={`Mot ${p + 1}`} htmlFor={`${id}-${p}`} required error={wrong.includes(p) ? 'Ce n’est pas ce mot-là sur la feuille : relisez-le.' : undefined}>
            <input
              id={`${id}-${p}`}
              value={copied[p] ?? ''}
              autoFocus={k === 0}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={40}
              required
              onChange={(e) => {
                setCopied((c) => ({ ...c, [p]: e.target.value }));
                setWrong((w) => w.filter((x) => x !== p));
              }}
            />
          </FormField>
        ))}
        {failure && (
          <p className="banner banner-error" role="alert">
            {failure}
          </p>
        )}
      </form>
    </Modal>
  );
}

/** Case « Renouveler aussi la clé des données », avec la vérité sur l'ancienne feuille. */
export function RenewChoice({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div data-recovery-renew>
      <p id={`${id}-why`}>{OLD_SHEET_TRUTH}</p>
      <label className="checkbox" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} aria-describedby={`${id}-why`} onChange={(e) => onChange(e.target.checked)} /> Renouveler aussi la clé des données (plus long), si l’ancienne feuille a pu
        être vue ou perdue
      </label>
      {checked && <ProjectKeysNotice />}
    </div>
  );
}
