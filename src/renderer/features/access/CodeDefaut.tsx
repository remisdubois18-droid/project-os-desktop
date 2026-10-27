/**
 * Écrans du code exigé par défaut en équipe (UC-36, D-50, D-52) : passage en équipe avec le code du compte, dialogue de
 * retrait de l'exigence « en connaissance de cause », bandeau durable, invite de rattrapage d'un poste déjà en équipe
 * sans code. Le noyau décide (`AccessStatus.codeRequirement`, `needsOwnCode`) ; ces écrans ne lisent plus `requireCode`.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { AccessStatus } from '../../../core/contracts/api/access';
import type { VaultStatusInfo } from '../../../core/contracts/api/vault';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { StatusIcon } from '../../components/icons';
import { useToast } from '../../components/toast';
import { RecoveryKeyBanners, RecoveryKeyHost, presentRecoveryKey } from './RecoveryKey';
import {
  CATCH_UP_DEFINE,
  CATCH_UP_LATER,
  CATCH_UP_TEXT,
  REASON_MAX,
  REMOVAL_ACK,
  REMOVAL_BODY,
  REMOVAL_CODE_LABEL,
  REMOVAL_KEEP,
  REMOVAL_REASON_LABEL,
  REMOVAL_SUBMIT,
  FIRST_CODE_MIN,
  FIRST_CODE_TOO_SHORT,
  REMOVAL_TITLE,
  catchUpState,
  codeStateUnknown,
  enableTeamWithCode,
  newCodeProblem,
  postponeCatchUp,
  removalReady,
  retryMessage,
  teamStartPlan,
  waiverBannerText,
} from './code-defaut';
import './access.css';

/** Temporisation (`retryAfterMs`) portée par une erreur d'épreuve de code du noyau. */
function retryAfterOf(e: unknown): number {
  const d = (e instanceof ApiError ? e : toApiError(e)).details as { retryAfterMs?: unknown } | undefined;
  return typeof d?.retryAfterMs === 'number' ? d.retryAfterMs : 0;
}

/* ------------------------------------------------------------------ Retrait de l'exigence (§2.4) */

export interface RemovalDialogProps {
  needsCode: boolean;
  acknowledged: boolean;
  reason: string;
  code: string;
  error: string | null;
  retryAfterMs: number;
  busy: boolean;
  onChange: (patch: Partial<{ acknowledged: boolean; reason: string; code: string }>) => void;
  onKeep: () => void;
  onSubmit: () => void;
}

/** Dialogue de retrait : texte exact de la conception, « Garder l’exigence » au focus initial, rien d'autre ne le ferme par erreur. */
export function RemovalDialogView(p: RemovalDialogProps) {
  const id = useId();
  const ready = removalReady({ acknowledged: p.acknowledged, reason: p.reason, needsCode: p.needsCode, code: p.code });
  const retry = retryMessage(p.retryAfterMs);
  return (
    <Modal
      title={REMOVAL_TITLE}
      onClose={p.onKeep}
      footer={
        <>
          <Button variant="primary" data-autofocus onClick={p.onKeep}>
            {REMOVAL_KEEP}
          </Button>
          <Button variant="danger" disabled={!ready || p.busy} onClick={p.onSubmit}>
            {REMOVAL_SUBMIT}
          </Button>
        </>
      }
    >
      {p.error && (
        <div className="banner banner-error" role="alert">
          <StatusIcon kind="error" /> <strong>{p.error}</strong>
          {retry && <div>{retry}</div>}
        </div>
      )}
      <p>{REMOVAL_BODY}</p>
      <label className="access-check" htmlFor={`${id}-ack`}>
        <input id={`${id}-ack`} type="checkbox" checked={p.acknowledged} onChange={(e) => p.onChange({ acknowledged: e.target.checked })} /> {REMOVAL_ACK}
      </label>
      <FormField label={REMOVAL_REASON_LABEL} htmlFor={`${id}-reason`} required hint={`Ex. : poste personnel, une seule personne (${REASON_MAX} caractères au plus).`}>
        <input id={`${id}-reason`} value={p.reason} maxLength={REASON_MAX} onChange={(e) => p.onChange({ reason: e.target.value })} />
      </FormField>
      {p.needsCode && (
        <FormField label={REMOVAL_CODE_LABEL} htmlFor={`${id}-code`} required hint="Votre code prouve que c’est bien vous qui retirez l’exigence.">
          <input id={`${id}-code`} type="password" autoComplete="off" value={p.code} onChange={(e) => p.onChange({ code: e.target.value })} />
        </FormField>
      )}
    </Modal>
  );
}

export function RemovalDialog({ status, onClose, onDone }: { status: AccessStatus; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ acknowledged: false, reason: '', code: '' });
  const [error, setError] = useState<string | null>(null);
  const [retryAfterMs, setRetryAfterMs] = useState(0);
  const [busy, setBusy] = useState(false);
  // Temporisation après un code refusé : le bouton reste bloqué le temps dit à l'écran (« Réessayez dans N secondes »).
  const [waiting, setWaiting] = useState(false);
  // Le champ « Votre code » est demandé si le compte courant en a un (ou si l'état est indéterminé : coffre verrouillé).
  const needsCode = status.selectableAccounts.find((a) => a.id === status.currentAccount?.id)?.hasCode !== false;
  return (
    <RemovalDialogView
      needsCode={needsCode}
      {...form}
      error={error}
      retryAfterMs={retryAfterMs}
      busy={busy || waiting}
      onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
      onKeep={onClose}
      onSubmit={async () => {
        setBusy(true);
        setError(null);
        setRetryAfterMs(0);
        try {
          await call('access.setStationPolicy', { requireCode: false, acknowledged: true, reason: form.reason.trim(), ...(needsCode && form.code ? { secret: form.code } : {}) });
          onDone();
        } catch (e) {
          // La saisie reste en place (aucune perte sur erreur) ; la temporisation est dite en clair.
          setError(toApiError(e).message);
          const wait = retryAfterOf(e);
          setRetryAfterMs(wait);
          if (wait > 0) {
            setWaiting(true);
            setTimeout(() => setWaiting(false), wait + 50);
          }
          setForm((f) => ({ ...f, code: '' }));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

/** Réglage du poste dans « Membres et rôles » : exigence en vigueur, retrait en connaissance de cause, remise. */
export function CodeRequirementPanel({ status, onChanged, onBeforeChange }: { status: AccessStatus; onChanged: () => void; onBeforeChange: () => void }) {
  const toast = useToast();
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const r = status.codeRequirement;
  const restore = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('access.setStationPolicy', { requireCode: true });
      toast.success('Un code est de nouveau exigé sur ce poste');
      onChanged();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="access-code-requirement" aria-label="Exigence de code sur ce poste" role="group">
      <ErrorBanner error={error} />
      {r.effective ? (
        <>
          <p>
            <strong>Un code est exigé</strong> pour choisir un compte de cet espace d’équipe sur ce poste. Un compte sans code se prend avec une invitation à usage unique, puis la personne choisit son code ; les codes définis restent demandés.
          </p>
          {status.canManage && (
            <Button
              variant="secondary"
              onClick={() => {
                onBeforeChange();
                setRemoving(true);
              }}
            >
              Retirer l’exigence de code…
            </Button>
          )}
        </>
      ) : (
        <>
          <p>
            <strong>L’exigence de code est retirée sur ce poste</strong>
            {r.reason ? <> — raison : « {r.reason} »</> : null}. Un compte sans code peut être choisi sans preuve ; les codes déjà définis restent demandés.
          </p>
          <Button variant="primary" disabled={busy} onClick={() => void restore()}>
            Remettre l’exigence de code
          </Button>
        </>
      )}
      {removing && (
        <RemovalDialog
          status={status}
          onClose={() => setRemoving(false)}
          onDone={() => {
            setRemoving(false);
            toast.success('Exigence de code retirée sur ce poste (inscrite au Journal)');
            onChanged();
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Passage en équipe (§2.2) */

const VAULT_MIN = 8;

export function EnableTeamDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const id = useId();
  const profile = useQuery(() => call('profile.get'), []);
  const vault = useQuery(() => call('vault.status'), []);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [code2, setCode2] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [derogation, setDerogation] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const plan = vault.loading ? 'loading' : teamStartPlan(vault.data ?? null);
  const problem = newCodeProblem(code, code2);
  const run = async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const api = {
    enableTeam: (p: { confirm: true; accountName?: string }) => call('access.enableTeam', p),
    setAccountCode: (p: { accountId: string; secret: string }) => call('access.setAccountCode', p),
    disableTeam: (p: { reason: string }) => call('access.disableTeam', p),
  };
  const submit = async () => {
    if (!(await run(() => enableTeamWithCode(api, { accountName: name, ...(derogation ? { derogation: true } : { code }) })))) return;
    if (derogation) return onDone(); // poste sans code : rien à rattraper, l'étape est sautée
    // Étape « Clé de récupération » (D-E) : proposée une fois l'espace passé en équipe et le code posé, sauf dérogation. Le passage
    // remonte l'écran des membres : le dialogue d'affichage unique vit dans le cadre de l'espace (`RecoveryKeyHost`).
    try {
      presentRecoveryKey(await call('access.generateRecoveryKey', { secret: code }));
      onDone();
    } catch (e) {
      // Le passage en équipe est fait : « Plus tard » reste possible, le bandeau « Aucune clé de récupération » le rappelle.
      toast.error('La clé de récupération n’a pas pu être créée maintenant', [toApiError(e).message]);
      onDone();
    }
  };
  const footerAction =
    plan === 'code' ? (
      <Button variant="primary" disabled={busy || !code || code.length < FIRST_CODE_MIN || code !== code2} onClick={() => void submit()}>
        Passer en équipe
      </Button>
    ) : derogation ? (
      <Button variant="danger" disabled={busy || !acknowledged} onClick={() => void submit()}>
        Passer en équipe sans code
      </Button>
    ) : plan === 'create-vault' ? (
      <Button
        variant="primary"
        disabled={busy || password.length < VAULT_MIN || password !== password2}
        onClick={async () => (await run(() => call('vault.create', { password }))) && (setPassword(''), setPassword2(''), vault.reload())}
      >
        Créer le coffre
      </Button>
    ) : plan === 'unlock-vault' ? (
      <Button variant="primary" disabled={busy || !password} onClick={async () => (await run(() => call('vault.unlock', { password }))) && (setPassword(''), vault.reload())}>
        Déverrouiller le coffre
      </Button>
    ) : (
      <Button variant="secondary" disabled={busy} onClick={() => vault.reload()}>
        Vérifier à nouveau
      </Button>
    );
  return (
    <Modal
      title="Passer en espace d’équipe"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          {plan !== 'loading' && footerAction}
        </>
      }
    >
      <ErrorBanner error={error ?? vault.error} />
      <p>Après ce passage :</p>
      <ul>
        <li>chaque personne choisit son compte sur ce poste et le protège par un code ; l’historique porte le nom du compte ;</li>
        <li>
          <strong>tout accès non accordé est refusé</strong> : les autres comptes n’ont aucun droit tant qu’un rôle ne leur est pas attribué ;
        </li>
        <li>vous devenez le premier compte administrateur (rôle « Administrateur », modifiable) ;</li>
        <li>le retour au mode individuel reste possible, sans perte de l’historique.</li>
      </ul>
      <FormField label="Nom de votre compte" htmlFor={`${id}-name`} hint={`Par défaut : ${profile.data?.name ?? 'le nom de votre profil'}.`}>
        <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} placeholder={profile.data?.name ?? ''} />
      </FormField>
      {plan === 'code' && !derogation && (
        <>
          <FormField
            label="Code de votre compte"
            htmlFor={`${id}-code`}
            required
            hint={`${FIRST_CODE_MIN} caractères au moins. Conservé comme empreinte dans le coffre de ce poste (jamais dans l’espace) ; demandé quand vous choisirez ce compte ici.`}
            error={problem === FIRST_CODE_TOO_SHORT ? problem : undefined}
          >
            <input id={`${id}-code`} type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
          </FormField>
          <FormField label="Confirmer le code" htmlFor={`${id}-code2`} required error={problem === 'Les deux saisies ne correspondent pas.' ? problem : undefined}>
            <input id={`${id}-code2`} type="password" autoComplete="off" value={code2} onChange={(e) => setCode2(e.target.value)} />
          </FormField>
          <p className="small muted">Prévoyez un second administrateur : si tous oublient leur code, l’espace ne pourra plus être administré depuis ce poste.</p>
        </>
      )}
      {plan === 'create-vault' && !derogation && (
        <>
          <p role="note" className="banner banner-warning">
            <StatusIcon kind="warning" /> Ce poste ne peut pas conserver de code : aucun coffre de secrets n’y est créé. Créez le coffre (mot de passe de {VAULT_MIN} caractères au moins, aucune
            récupération possible), puis définissez votre code — ou passez sans code en connaissance de cause.
          </p>
          <FormField label="Mot de passe du coffre" htmlFor={`${id}-vpw`} required>
            <input id={`${id}-vpw`} type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
          </FormField>
          <FormField label="Confirmer le mot de passe du coffre" htmlFor={`${id}-vpw2`} required error={password && password2 && password !== password2 ? 'Les deux saisies ne correspondent pas.' : undefined}>
            <input id={`${id}-vpw2`} type="password" autoComplete="off" value={password2} onChange={(e) => setPassword2(e.target.value)} />
          </FormField>
        </>
      )}
      {plan === 'unlock-vault' && !derogation && (
        <>
          <p role="note" className="banner banner-warning">
            <StatusIcon kind="warning" /> Le coffre de ce poste est verrouillé : le code de votre compte ne peut pas y être rangé. Déverrouillez-le, ou passez sans code en connaissance de cause.
          </p>
          <FormField label="Mot de passe du coffre" htmlFor={`${id}-vpw`} required>
            <input id={`${id}-vpw`} type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
          </FormField>
        </>
      )}
      {plan === 'unknown' && !derogation && (
        <p role="note" className="banner banner-warning">
          <StatusIcon kind="warning" /> L’état du coffre de ce poste est illisible : le code de votre compte ne peut pas être posé pour l’instant.
        </p>
      )}
      {plan !== 'code' && plan !== 'loading' && !derogation && (
        <p>
          <Button size="sm" variant="ghost" onClick={() => setDerogation(true)}>
            Passer sans code, en connaissance de cause…
          </Button>
        </p>
      )}
      {derogation && (
        <>
          <p>{REMOVAL_BODY}</p>
          <label className="access-check" htmlFor={`${id}-ack`}>
            <input id={`${id}-ack`} type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} /> {REMOVAL_ACK}
          </label>
          <p>
            <Button size="sm" variant="ghost" onClick={() => (setDerogation(false), setAcknowledged(false))}>
              Revenir à la définition du code
            </Button>
          </p>
        </>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ Rattrapage et bandeau (§2.3, §2.4) */

/** « Définir mon code » : le compte courant pose son propre code (premier code libre, atomique avec rien d'autre). */
export function OwnCodeDialog({ account, onClose, onDone }: { account: { id: string; name: string }; onClose: () => void; onDone: () => void }) {
  const id = useId();
  const [code, setCode] = useState('');
  const [code2, setCode2] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const problem = newCodeProblem(code, code2);
  return (
    <Modal
      title={`Votre code pour le compte « ${account.name} »`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            disabled={busy || code.length < FIRST_CODE_MIN || code !== code2}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await call('access.setAccountCode', { accountId: account.id, secret: code });
                onDone();
              } catch (e) {
                setError(toApiError(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Définir le code
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p>Il est conservé comme empreinte dans le coffre de ce poste (jamais dans l’espace) et demandé quand vous choisirez ce compte ici.</p>
      <FormField label={`Nouveau code (${FIRST_CODE_MIN} caractères au moins)`} htmlFor={`${id}-code`} required error={problem === FIRST_CODE_TOO_SHORT ? problem : undefined}>
        <input id={`${id}-code`} type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} data-autofocus />
      </FormField>
      <FormField label="Confirmer le code" htmlFor={`${id}-code2`} required error={problem === 'Les deux saisies ne correspondent pas.' ? problem : undefined}>
        <input id={`${id}-code2`} type="password" autoComplete="off" value={code2} onChange={(e) => setCode2(e.target.value)} />
      </FormField>
    </Modal>
  );
}

/**
 * Bandeaux et invite du cadre de l'espace : « Sans code sur ce poste — retiré par X le … » tant que la dérogation existe ;
 * rattrapage d'un poste déjà en équipe dont le compte courant n'a pas de code (bandeau persistant, invite modale reportable
 * pour la session). Jamais de blocage : le compte déjà choisi continue de travailler. `quiet` : un autre dialogue d'ouverture
 * est affiché, l'invite attend.
 */
export function CodeDefautNotices({ status, reload, quiet = false }: { status: AccessStatus | undefined; reload: () => void; quiet?: boolean }) {
  const toast = useToast();
  const [defining, setDefining] = useState(false);
  const [, bump] = useState(0);
  // Coffre verrouillé : l'état du code est indéterminé ; relu tant qu'il l'est (le rattrapage apparaît à l'ouverture du coffre).
  const unknown = !!status && codeStateUnknown(status);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  useEffect(() => {
    if (!unknown) return;
    const timer = setInterval(() => reloadRef.current(), 2000);
    return () => clearInterval(timer);
  }, [unknown]);
  if (!status || !status.team) return <RecoveryKeyHost reload={reload} />;
  const waiver = waiverBannerText(status.codeRequirement);
  const catchUp = catchUpState(status);
  const account = status.currentAccount;
  return (
    <>
      <RecoveryKeyHost reload={reload} />
      {waiver && (
        <div className="banner banner-warning code-banner" role="note" data-testid="code-waiver-banner">
          <StatusIcon kind="warning" /> <strong>{waiver}</strong>
        </div>
      )}
      <RecoveryKeyBanners status={status} reload={reload} />
      {catchUp.banner && account && (
        <div className="banner banner-info code-banner" role="note" data-testid="code-catchup-banner">
          <StatusIcon kind="info" /> {CATCH_UP_TEXT}{' '}
          <Button size="sm" variant="primary" onClick={() => setDefining(true)}>
            {CATCH_UP_DEFINE}
          </Button>
        </div>
      )}
      {catchUp.prompt && account && !defining && !quiet && (
        <Modal
          title="Un code est demandé sur ce poste"
          onClose={() => (postponeCatchUp(account.id), bump((n) => n + 1))}
          footer={
            <>
              <Button onClick={() => (postponeCatchUp(account.id), bump((n) => n + 1))}>{CATCH_UP_LATER}</Button>
              <Button variant="primary" data-autofocus onClick={() => setDefining(true)}>
                {CATCH_UP_DEFINE}
              </Button>
            </>
          }
        >
          <p>{CATCH_UP_TEXT}</p>
          <p className="small muted">Vous continuez à travailler sous le compte « {account.name} » : « {CATCH_UP_LATER} » reporte cette invite jusqu’à la fermeture de l’application.</p>
        </Modal>
      )}
      {defining && account && (
        <OwnCodeDialog
          account={account}
          onClose={() => (setDefining(false), postponeCatchUp(account.id))}
          onDone={() => {
            setDefining(false);
            toast.success('Votre code est défini sur ce poste');
            reload();
          }}
        />
      )}
    </>
  );
}
