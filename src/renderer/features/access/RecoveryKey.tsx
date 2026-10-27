/**
 * Écrans de la clé de récupération d'un compte administrateur (UC-36, D-52 O5) : affichage **unique** de la clé (valeur en
 * grand à chasse fixe, jamais dans un champ modifiable, avertissement du §3.6 tel qu'écrit, case de rangement, saisie de
 * contrôle du 2ᵉ et du 4ᵉ groupe), reprise d'un compte avec la clé, révocation, bandeaux. La valeur n'est jamais journalisée ;
 * copiée par le processus principal (presse-papiers effacé après 60 s ou à la fermeture). Aucune porte d'impression n'est
 * joignable depuis le moteur de rendu : l'écran le dit au lieu d'offrir un faux bouton.
 */
import { useId, useRef, useState, useSyncExternalStore } from 'react';
import type { AccessStatus, GeneratedRecoveryKey } from '../../../core/contracts/api/access';
import { ApiError, call, toApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { StatusIcon } from '../../components/icons';
import { useToast } from '../../components/toast';
import { retryMessage } from './code-defaut';
import {
  CREATE_KEY_BUTTON,
  NO_PRINT_NOTE,
  RECOVERY_ACK,
  RECOVERY_CONFIRM_BUTTON,
  RECOVERY_CONFIRM_HINT,
  RECOVERY_CONFIRM_LABEL,
  RECOVERY_LATER,
  RECOVERY_MISMATCH,
  RECOVERY_TITLE,
  RECOVERY_WARNING,
  REVOKE_BODY,
  REVOKE_TITLE,
  USE_KEY_HELP,
  USE_KEY_NONE,
  USE_KEY_TITLE,
  confirmationLooksWrong,
  confirmationMatches,
  formatRecoveryInput,
  recoverProblem,
  recoverReady,
  recoveryNotices,
  recoveryStatusText,
  type RecoverInput,
} from './code-cle';
import './access.css';

const retryAfterOf = (e: unknown): number => {
  const d = (e instanceof ApiError ? e : toApiError(e)).details as { retryAfterMs?: unknown } | undefined;
  return typeof d?.retryAfterMs === 'number' ? d.retryAfterMs : 0;
};

/* ------------------------------------------------------------------ Valeur affichée une seule fois */

export interface RecoveryKeyViewProps {
  recoveryKey: string;
  acknowledged: boolean;
  typed: string;
  copied: boolean;
  busy: boolean;
  error: ApiError | null;
  note: string | null;
  onAcknowledge: (v: boolean) => void;
  onTyped: (v: string) => void;
  onCopy: () => void;
  onConfirm: () => void;
  onLater: () => void;
}

/**
 * Dialogue d'affichage unique. Échap et la croix valent « Plus tard » (la clé affichée n'a alors rien activé : aucune
 * empreinte). « Confirmer » demande la case et la saisie juste ; une saisie fausse est signalée **sans** appeler le noyau, qui
 * n'accepte qu'un seul appel de confirmation par génération.
 */
export function RecoveryKeyView(p: RecoveryKeyViewProps) {
  const id = useId();
  const wrong = confirmationLooksWrong(p.recoveryKey, p.typed);
  return (
    <Modal
      title={RECOVERY_TITLE}
      onClose={p.onLater}
      footer={
        <>
          <Button onClick={p.onLater}>{RECOVERY_LATER}</Button>
          <Button variant="primary" disabled={p.busy || !p.acknowledged || !confirmationMatches(p.recoveryKey, p.typed)} onClick={p.onConfirm}>
            {RECOVERY_CONFIRM_BUTTON}
          </Button>
        </>
      }
    >
      <ErrorBanner error={p.error} />
      <p>{RECOVERY_WARNING}</p>
      <p className="invitation-value-row">
        <code className="invitation-value" data-testid="recovery-key-value">
          {p.recoveryKey}
        </code>
        <Button size="sm" onClick={p.onCopy}>
          {p.copied ? 'Copié' : 'Copier'}
        </Button>
      </p>
      <p className="small muted">{NO_PRINT_NOTE}</p>
      {p.note && (
        <p className="small muted" role="status">
          {p.note}
        </p>
      )}
      <label className="access-check" htmlFor={`${id}-ack`}>
        <input id={`${id}-ack`} type="checkbox" checked={p.acknowledged} onChange={(e) => p.onAcknowledge(e.target.checked)} data-autofocus />
        <span>{RECOVERY_ACK}</span>
      </label>
      <FormField label={RECOVERY_CONFIRM_LABEL} htmlFor={`${id}-typed`} required hint={RECOVERY_CONFIRM_HINT} error={wrong ? RECOVERY_MISMATCH : undefined}>
        <input
          id={`${id}-typed`}
          className="invitation-input"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={p.typed}
          onChange={(e) => p.onTyped(e.target.value)}
        />
      </FormField>
    </Modal>
  );
}

/** Copie par le processus principal ; la fermeture efface le presse-papiers si une copie a eu lieu. */
function useSecretCopy(value: string | null) {
  const copiedOnce = useRef(false);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const copy = async () => {
    if (!value) return;
    try {
      const r = await call('shell.copySecret', { secret: value });
      copiedOnce.current = true;
      setCopied(true);
      setNote(`La clé est dans le presse-papiers ; elle en sera effacée dans ${r.clearAfterSeconds} secondes ou à la fermeture.`);
    } catch {
      setCopied(false);
      setNote('Copie impossible dans cet environnement : recopiez la clé à la main, sans la copier. Rien n’est effacé automatiquement.');
    }
  };
  const clear = async () => {
    if (!copiedOnce.current) return;
    copiedOnce.current = false;
    try {
      await call('shell.clearCopiedSecret');
    } catch {
      /* le presse-papiers expire de lui-même ; la fermeture ne dépend pas de son effacement */
    }
  };
  return { copied, note, copy, clear };
}

/**
 * Création ou remplacement de la clé. `initial` : clé déjà générée (passage en équipe, reprise) ; sinon une première étape
 * demande le code de l'administrateur (`needsProof`) puis génère. Fermer sans confirmer n'active rien.
 */
export function RecoveryKeyDialog({
  initial = null,
  needsProof,
  replacing = false,
  onClose,
  onDone,
}: {
  initial?: GeneratedRecoveryKey | null;
  needsProof: boolean;
  replacing?: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const id = useId();
  const toast = useToast();
  const [generated, setGenerated] = useState<GeneratedRecoveryKey | null>(initial);
  const [proof, setProof] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [wait, setWait] = useState<string | null>(null);
  const copy = useSecretCopy(generated?.recoveryKey ?? null);
  const later = async () => {
    await copy.clear();
    onClose();
  };
  if (generated) {
    return (
      <RecoveryKeyView
        recoveryKey={generated.recoveryKey}
        acknowledged={acknowledged}
        typed={typed}
        copied={copy.copied}
        busy={busy}
        error={error}
        note={copy.note}
        onAcknowledge={setAcknowledged}
        onTyped={setTyped}
        onCopy={() => void copy.copy()}
        onLater={() => void later()}
        onConfirm={async () => {
          setBusy(true);
          setError(null);
          try {
            await call('access.confirmRecoveryKey', { confirmSecret: typed });
            await copy.clear();
            toast.success('Clé de récupération activée (inscrite au Journal)');
            onDone();
          } catch (e) {
            setError(toApiError(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    );
  }
  return (
    <Modal
      title={replacing ? 'Remplacer la clé de récupération' : 'Créer une clé de récupération'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            disabled={busy || (needsProof && !proof)}
            onClick={async () => {
              setBusy(true);
              setError(null);
              setWait(null);
              try {
                setGenerated(await call('access.generateRecoveryKey', needsProof ? { secret: proof } : {}));
              } catch (e) {
                setError(toApiError(e));
                setWait(retryMessage(retryAfterOf(e)));
              } finally {
                setProof('');
                setBusy(false);
              }
            }}
          >
            Afficher la clé
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      {wait && <p role="status">{wait}</p>}
      <p>
        La clé de récupération reprend un compte administrateur de cet ordinateur quand plus personne n’en connaît le code. Elle s’affiche une seule fois ; il faudra la ranger hors de
        l’application. {replacing && 'Tant que la nouvelle clé n’est pas confirmée, l’ancienne reste valable.'}
      </p>
      {needsProof && (
        <FormField label="Votre code" htmlFor={`${id}-proof`} required hint="Il prouve que c’est bien vous qui créez la clé.">
          <input id={`${id}-proof`} type="password" autoComplete="off" value={proof} onChange={(e) => setProof(e.target.value)} data-autofocus />
        </FormField>
      )}
    </Modal>
  );
}

/**
 * Clé à présenter, tenue **hors des écrans qui l'ont fait naître** : le passage en équipe et la reprise changent le compte ou le
 * mode, ce qui remonte l'écran des membres (clé par compte) et emporterait un dialogue d'affichage unique avec lui. La clé n'est
 * gardée qu'ici, en mémoire du moteur de rendu, le temps de l'affichage ; l'hôte, monté une fois dans le cadre de l'espace, ouvre
 * le dialogue et l'oublie à sa fermeture.
 */
let presented: GeneratedRecoveryKey | null = null;
const presentedListeners = new Set<() => void>();
const notifyPresented = (): void => presentedListeners.forEach((l) => l());

export function presentRecoveryKey(generated: GeneratedRecoveryKey): void {
  presented = generated;
  notifyPresented();
}

const dismissPresented = (): void => {
  presented = null;
  notifyPresented();
};

const subscribePresented = (l: () => void): (() => void) => {
  presentedListeners.add(l);
  return () => void presentedListeners.delete(l);
};
const presentedNow = (): GeneratedRecoveryKey | null => presented;

/** Hôte du dialogue d'affichage unique d'une clé déjà générée (passage en équipe, reprise). */
export function RecoveryKeyHost({ reload }: { reload: () => void }) {
  const generated = useSyncExternalStore(subscribePresented, presentedNow, presentedNow);
  if (!generated) return null;
  const close = () => {
    dismissPresented();
    reload();
  };
  return <RecoveryKeyDialog initial={generated} needsProof={false} onClose={close} onDone={close} />;
}

/* ------------------------------------------------------------------ Révocation */

export function RevokeKeyDialog({ needsProof, onClose, onDone }: { needsProof: boolean; onClose: () => void; onDone: () => void }) {
  const id = useId();
  const [proof, setProof] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  return (
    <Modal
      title={REVOKE_TITLE}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Garder la clé</Button>
          <Button
            variant="danger"
            disabled={busy || (needsProof && !proof)}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await call('access.revokeRecoveryKey', needsProof ? { secret: proof } : {});
                onDone();
              } catch (e) {
                setError(toApiError(e));
                setProof('');
              } finally {
                setBusy(false);
              }
            }}
          >
            Révoquer la clé
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p>{REVOKE_BODY}</p>
      {needsProof && (
        <FormField label="Votre code" htmlFor={`${id}-proof`} required>
          <input id={`${id}-proof`} type="password" autoComplete="off" value={proof} onChange={(e) => setProof(e.target.value)} data-autofocus />
        </FormField>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ Reprise d'un compte avec la clé */

export interface RecoverAdministratorViewProps extends RecoverInput {
  accounts: { id: string; name: string }[];
  accountId: string;
  error: ApiError | null;
  busy: boolean;
  onChange: (patch: Partial<RecoverInput & { accountId: string }>) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function RecoverAdministratorView(p: RecoverAdministratorViewProps) {
  const id = useId();
  const input = { recoveryKey: p.recoveryKey, code: p.code, code2: p.code2 };
  const problem = recoverProblem(input);
  return (
    <Modal
      title={USE_KEY_TITLE}
      onClose={p.onClose}
      footer={
        <>
          <Button onClick={p.onClose}>Annuler</Button>
          <Button variant="primary" disabled={p.busy || !p.accountId || !recoverReady(input)} onClick={p.onSubmit}>
            Reprendre le compte
          </Button>
        </>
      }
    >
      <ErrorBanner error={p.error} />
      <p>{USE_KEY_HELP}</p>
      <FormField label="Compte administrateur à reprendre" htmlFor={`${id}-account`} required>
        <select id={`${id}-account`} value={p.accountId} onChange={(e) => p.onChange({ accountId: e.target.value })}>
          {p.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Clé de récupération" htmlFor={`${id}-key`} required hint="25 signes, en 5 groupes de 5. Majuscules, minuscules et tirets sont acceptés.">
        <input
          id={`${id}-key`}
          className="invitation-input"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={p.recoveryKey}
          onChange={(e) => p.onChange({ recoveryKey: formatRecoveryInput(e.target.value) })}
          data-autofocus
        />
      </FormField>
      <FormField label="Choisissez votre nouveau code" htmlFor={`${id}-code`} required hint="6 caractères au moins." error={problem && p.code.length < 6 ? problem : undefined}>
        <input id={`${id}-code`} type="password" autoComplete="off" value={p.code} onChange={(e) => p.onChange({ code: e.target.value })} />
      </FormField>
      <FormField label="Confirmez votre nouveau code" htmlFor={`${id}-code2`} required error={problem && p.code.length >= 6 ? problem : undefined}>
        <input id={`${id}-code2`} type="password" autoComplete="off" value={p.code2} onChange={(e) => p.onChange({ code2: e.target.value })} />
      </FormField>
    </Modal>
  );
}

/**
 * « Je ne connais plus aucun code d’administrateur » → reprise avec la clé. Après réussite, la **nouvelle** clé est présentée
 * dans la foulée (même dialogue d'affichage unique, par l'hôte) : tant qu'elle n'est pas confirmée, elle ne sert pas encore.
 */
export function RecoverAdministratorDialog({
  accounts,
  hasKey,
  initialAccountId,
  onClose,
  onDone,
}: {
  accounts: { id: string; name: string }[];
  /** `false` : le poste n'a pas de clé confirmée ; l'écran l'explique au lieu d'inviter à saisir. */
  hasKey: boolean;
  initialAccountId?: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({ accountId: initialAccountId ?? accounts[0]?.id ?? '', recoveryKey: '', code: '', code2: '' });
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [until, setUntil] = useState(0);
  if (!hasKey) {
    return (
      <Modal title={USE_KEY_TITLE} onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Fermer</Button>}>
        <p>{USE_KEY_NONE}</p>
      </Modal>
    );
  }
  return (
    <RecoverAdministratorView
      accounts={accounts}
      {...form}
      error={error}
      busy={busy || Date.now() < until}
      onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
      onClose={onClose}
      onSubmit={async () => {
        setBusy(true);
        setError(null);
        try {
          const r = await call('access.recoverAdministrator', { accountId: form.accountId, recoverySecret: form.recoveryKey, secret: form.code });
          // La nouvelle clé s'affiche dans le cadre de l'espace (le compte vient de changer : cet écran sera remonté).
          presentRecoveryKey(r.newRecoveryKey);
          toast.success('Compte repris. Rangez la nouvelle clé de récupération : tant qu’elle n’est pas confirmée, elle ne sert pas encore.');
          onDone();
        } catch (e) {
          setError(toApiError(e));
          const wait = retryAfterOf(e);
          if (wait > 0) setUntil(Date.now() + wait);
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

/* ------------------------------------------------------------------ Bandeaux et ligne de l'écran des membres */

/** Vrai si le compte courant a un code (sa saisie prouve que c'est lui qui crée ou révoque la clé). */
export const currentHasCode = (s: Pick<AccessStatus, 'currentAccount' | 'selectableAccounts'>): boolean => s.selectableAccounts.find((a) => a.id === s.currentAccount?.id)?.hasCode === true;

/** Bandeaux du cadre de l'espace : « Aucune clé de récupération pour ce poste », « Nouvelle clé à ranger », « utilisée ». */
export function RecoveryKeyBanners({ status, reload }: { status: AccessStatus; reload: () => void }) {
  const [creating, setCreating] = useState(false);
  const notices = recoveryNotices(status);
  if (notices.length === 0) return null;
  return (
    <>
      {notices.map((n) => (
        <div key={n.kind} className={`banner ${n.kind === 'used' ? 'banner-info' : 'banner-warning'} code-banner`} role="note" data-testid={`recovery-banner-${n.kind}`}>
          <StatusIcon kind={n.kind === 'used' ? 'info' : 'warning'} /> {n.kind === 'used' ? n.text : <strong>{n.text}</strong>}{' '}
          {n.kind !== 'used' && (
            <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
              {CREATE_KEY_BUTTON}
            </Button>
          )}
        </div>
      ))}
      {creating && <RecoveryKeyDialog needsProof={currentHasCode(status)} replacing={status.recoveryKey.confirmed} onClose={() => setCreating(false)} onDone={() => (setCreating(false), reload())} />}
    </>
  );
}

/** Ligne « Clé de récupération » de l'écran des membres : état, création ou remplacement, révocation. */
export function RecoveryKeyRow({ status, onChanged }: { status: AccessStatus; onChanged: () => void }) {
  const toast = useToast();
  const [dialog, setDialog] = useState<'generate' | 'revoke' | null>(null);
  const k = status.recoveryKey;
  const proof = currentHasCode(status);
  return (
    <div className="access-row" data-testid="recovery-key-row">
      <p style={{ margin: 0 }}>
        <strong>Clé de récupération</strong> : <span data-testid="recovery-key-status">{recoveryStatusText(k)}</span>
      </p>
      {status.canManage && (
        <>
          <Button variant="secondary" size="sm" onClick={() => setDialog('generate')}>
            {k.present ? 'Remplacer la clé…' : CREATE_KEY_BUTTON}
          </Button>
          {k.present && (
            <Button variant="danger" size="sm" onClick={() => setDialog('revoke')}>
              Révoquer la clé…
            </Button>
          )}
        </>
      )}
      {dialog === 'generate' && <RecoveryKeyDialog needsProof={proof} replacing={k.confirmed} onClose={() => setDialog(null)} onDone={() => (setDialog(null), onChanged())} />}
      {dialog === 'revoke' && (
        <RevokeKeyDialog
          needsProof={proof}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            toast.success('Clé de récupération révoquée (inscrite au Journal)');
            onChanged();
          }}
        />
      )}
    </div>
  );
}
