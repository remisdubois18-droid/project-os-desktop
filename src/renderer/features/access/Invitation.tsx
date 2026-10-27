/**
 * Écrans du code d'invitation à usage unique (UC-36 / UC-42, D-52 O2) : émission par un administrateur (durée, preuve de
 * son code, valeur affichée **une seule fois** avec la case « J’ai remis le code »), prise du compte par la personne
 * invitée (valeur d'invitation, code personnel choisi deux fois). La valeur n'est jamais dans un champ modifiable de
 * l'administrateur, jamais journalisée ; copiée par le processus principal (presse-papiers effacé à la fermeture).
 */
import { useId, useRef, useState } from 'react';
import type { IssuedInvitation } from '../../../core/contracts/api/access';
import { ApiError, call, toApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import {
  CLAIM_HELP,
  DEFAULT_VALIDITY_HOURS,
  INVITATION_ACK,
  INVITATION_CANCEL,
  INVITATION_VALIDITY_CHOICES,
  claimProblem,
  claimReady,
  claimTitle,
  formatInvitationInput,
  invitationBody,
  invitationTitle,
} from './code-invitation';
import { retryMessage } from './code-defaut';
import './access.css';

function retryAfterOf(e: unknown): number {
  const d = (e instanceof ApiError ? e : toApiError(e)).details as { retryAfterMs?: unknown } | undefined;
  return typeof d?.retryAfterMs === 'number' ? d.retryAfterMs : 0;
}

/* ------------------------------------------------------------------ Valeur remise à l'administrateur */

export interface InvitationIssuedViewProps {
  accountName: string;
  invitation: string;
  expiresText: string;
  acknowledged: boolean;
  copied: boolean;
  busy: boolean;
  note?: string | null;
  onAcknowledge: (v: boolean) => void;
  onCopy: () => void;
  onClose: () => void;
  onCancelInvitation: () => void;
}

/**
 * Dialogue d'affichage unique. Échap et la croix ne ferment pas tant que la case n'est pas cochée : l'invitation serait
 * perdue sans avoir été remise ; l'issue est « Annuler l’invitation ». Focus initial sur la case (action sans effet).
 */
export function InvitationIssuedView(p: InvitationIssuedViewProps) {
  const id = useId();
  return (
    <Modal
      title={invitationTitle(p.accountName)}
      onClose={() => (p.acknowledged ? p.onClose() : undefined)}
      footer={
        <>
          <Button variant="danger" disabled={p.busy} onClick={p.onCancelInvitation}>
            {INVITATION_CANCEL}
          </Button>
          <Button variant="primary" disabled={!p.acknowledged || p.busy} onClick={p.onClose}>
            Fermer
          </Button>
        </>
      }
    >
      <p>{invitationBody(p.accountName, p.expiresText)}</p>
      <p className="invitation-value-row">
        <code className="invitation-value" data-testid="invitation-value">
          {p.invitation}
        </code>
        <Button size="sm" onClick={p.onCopy}>
          {p.copied ? 'Copié' : 'Copier'}
        </Button>
      </p>
      {p.note && (
        <p className="small muted" role="status">
          {p.note}
        </p>
      )}
      <label className="access-check" htmlFor={`${id}-ack`}>
        <input id={`${id}-ack`} type="checkbox" checked={p.acknowledged} onChange={(e) => p.onAcknowledge(e.target.checked)} data-autofocus />
        <span>{INVITATION_ACK}</span>
      </label>
    </Modal>
  );
}

/** Émission : durée, preuve du code de l'administrateur, puis affichage unique de la valeur. */
export function InviteDialog({
  account,
  needsProof,
  onClose,
  onChanged,
}: {
  account: { id: string; name: string };
  /** Vrai si le compte courant a un code : sa saisie prouve que c'est bien lui qui invite. */
  needsProof: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const id = useId();
  const [hours, setHours] = useState(DEFAULT_VALIDITY_HOURS);
  const [proof, setProof] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [wait, setWait] = useState<string | null>(null);
  const [issued, setIssued] = useState<IssuedInvitation | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Copie par le processus principal (le moteur de rendu n'a pas accès au presse-papiers) ; effacée à la fermeture si elle a eu lieu.
  const copiedOnce = useRef(false);

  const issue = async () => {
    setBusy(true);
    setError(null);
    setWait(null);
    try {
      const r = await call('access.issueInvitation', { accountId: account.id, validityHours: hours, ...(needsProof ? { secret: proof } : {}) });
      setIssued(r);
      onChanged();
    } catch (e) {
      setError(toApiError(e));
      setWait(retryMessage(retryAfterOf(e)));
      setProof('');
    } finally {
      setBusy(false);
    }
  };
  const finish = async () => {
    if (copiedOnce.current) {
      copiedOnce.current = false;
      try {
        await call('shell.clearCopiedSecret');
      } catch {
        /* le presse-papiers expire de lui-même ; la fermeture ne dépend pas de son effacement */
      }
    }
    onChanged();
    onClose();
  };
  const cancelInvitation = async () => {
    setBusy(true);
    try {
      await call('access.revokeInvitation', { accountId: account.id });
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
    await finish();
  };

  if (issued) {
    return (
      <InvitationIssuedView
        accountName={issued.accountName}
        invitation={issued.invitation}
        expiresText={formatDateTime(issued.expiresAt)}
        acknowledged={acknowledged}
        copied={copied}
        busy={busy}
        note={note}
        onAcknowledge={setAcknowledged}
        onCopy={async () => {
          try {
            const r = await call('shell.copySecret', { secret: issued.invitation });
            copiedOnce.current = true;
            setCopied(true);
            setNote(`Le code est dans le presse-papiers ; il en sera effacé dans ${r.clearAfterSeconds} secondes ou à la fermeture.`);
          } catch {
            setCopied(false);
            setNote('Copie impossible dans cet environnement : recopiez le code à la main.');
          }
        }}
        onClose={finish}
        onCancelInvitation={cancelInvitation}
      />
    );
  }
  return (
    <Modal
      title={`Inviter ${account.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || (needsProof && !proof)} onClick={issue}>
            Émettre l’invitation
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      {wait && <p role="status">{wait}</p>}
      <p>
        {account.name} n’a pas de code sur cet ordinateur. L’invitation est un code à usage unique : la personne le saisit pour prendre son compte, puis choisit elle-même son
        code personnel. Elle ne vaut que sur cet ordinateur.
      </p>
      <FormField label="Durée de validité" htmlFor={`${id}-hours`}>
        <select id={`${id}-hours`} value={hours} onChange={(e) => setHours(Number(e.target.value))} data-autofocus>
          {INVITATION_VALIDITY_CHOICES.map((c) => (
            <option key={c.hours} value={c.hours}>
              {c.label}
            </option>
          ))}
        </select>
      </FormField>
      {needsProof && (
        <FormField label="Votre code" htmlFor={`${id}-proof`} required hint="Il prouve que c’est bien vous qui invitez.">
          <input id={`${id}-proof`} type="password" autoComplete="off" value={proof} onChange={(e) => setProof(e.target.value)} />
        </FormField>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ Prise du compte par la personne invitée */

export interface ClaimAccountViewProps {
  accountName: string;
  invitation: string;
  code: string;
  code2: string;
  needInvitation: boolean;
  error: ApiError | null;
  fieldError: string | null;
  busy: boolean;
  onChange: (patch: Partial<{ invitation: string; code: string; code2: string }>) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function ClaimAccountView(p: ClaimAccountViewProps) {
  const id = useId();
  const input = { invitation: p.invitation, code: p.code, code2: p.code2, needInvitation: p.needInvitation };
  const problem = claimProblem(input);
  return (
    <Modal
      title={claimTitle(p.accountName)}
      onClose={p.onClose}
      footer={
        <>
          <Button onClick={p.onClose}>Annuler</Button>
          <Button variant="primary" disabled={p.busy || !claimReady(input)} onClick={p.onSubmit}>
            Prendre le compte
          </Button>
        </>
      }
    >
      <ErrorBanner error={p.error} />
      <p>{CLAIM_HELP}</p>
      {p.needInvitation && (
        <FormField label="Code d’invitation" htmlFor={`${id}-inv`} required error={p.fieldError ?? undefined}>
          <input
            id={`${id}-inv`}
            className="invitation-input"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={p.invitation}
            onChange={(e) => p.onChange({ invitation: formatInvitationInput(e.target.value) })}
            data-autofocus
          />
        </FormField>
      )}
      <FormField label="Choisissez votre code" htmlFor={`${id}-code`} required hint="6 caractères au moins." error={problem && p.code.length < 6 ? problem : undefined}>
        <input id={`${id}-code`} type="password" autoComplete="off" value={p.code} onChange={(e) => p.onChange({ code: e.target.value })} data-autofocus={p.needInvitation ? undefined : true} />
      </FormField>
      <FormField label="Confirmez votre code" htmlFor={`${id}-code2`} required error={problem && p.code.length >= 6 ? problem : undefined}>
        <input id={`${id}-code2`} type="password" autoComplete="off" value={p.code2} onChange={(e) => p.onChange({ code2: e.target.value })} />
      </FormField>
    </Modal>
  );
}

/** Prise d'un compte sans code (appelant sans compte) : « J’ai une invitation ». */
export function ClaimAccountDialog({ account, needInvitation = true, onClose, onDone }: { account: { id: string; name: string }; needInvitation?: boolean; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ invitation: '', code: '', code2: '' });
  const [error, setError] = useState<ApiError | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [until, setUntil] = useState(0);
  return (
    <ClaimAccountView
      accountName={account.name}
      {...form}
      needInvitation={needInvitation}
      error={error}
      fieldError={fieldError}
      busy={busy || Date.now() < until}
      onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
      onClose={onClose}
      onSubmit={async () => {
        setBusy(true);
        setError(null);
        setFieldError(null);
        try {
          await call('access.claimAccount', { accountId: account.id, ...(needInvitation ? { invitationSecret: form.invitation } : {}), secret: form.code });
          // Le client n'apprend le compte courant que d'une lecture du statut ou d'un choix : la prise du compte le change, on le relit.
          await call('access.status');
          onDone();
        } catch (e) {
          const ae = toApiError(e);
          const kind = (ae.details as { accountCode?: unknown } | undefined)?.accountCode;
          if (kind === 'invitation-invalid') setFieldError(ae.message);
          else setError(ae);
          // Saisie conservée, sauf les codes personnels si l'erreur ne les concerne pas ? Jamais : ils restent pour éviter la perte.
          const wait = retryAfterOf(e);
          if (wait > 0) setUntil(Date.now() + wait);
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
