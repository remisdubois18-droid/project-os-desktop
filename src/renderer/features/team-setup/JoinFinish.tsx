/**
 * Étape finale « Choisir mon compte et définir mon code » (UC-42, D-50), affichée par le cadre de l'espace rejoint.
 * Compte avec code : le code est demandé ; compte sans code : première pose puis choix, d'un seul geste. « Plus tard » laisse
 * le choix du compte à « Choisir mon compte » du menu (aucun blocage).
 */
import { useId, useState } from 'react';
import type { AccessStatus } from '../../../core/contracts/api/access';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import { FORGOTTEN_CODE_JOIN, JOIN_FINISH_TITLE, JOIN_MIN_CODE, clearJoinPending, finishMode, finishVisible, formatInvitationTyped, vaultReadyForCode } from './join-finish';
import './team-setup.css';

export interface JoinFinishViewProps {
  accounts: AccessStatus['selectableAccounts'];
  chosen: string;
  code: string;
  code2: string;
  /** Code d'invitation, facultatif : le jeton du point confirmé tient lieu d'invitation (D-G) ; sinon un administrateur en remet un. */
  invitation?: string;
  vaultReady: boolean;
  error: ApiError | null;
  busy: boolean;
  onChange: (patch: Partial<{ chosen: string; code: string; code2: string; invitation: string }>) => void;
  onLater: () => void;
  onSubmit: () => void;
  /** Relit l'état du coffre (après l'avoir créé ou déverrouillé dans la rubrique « Coffre des secrets »). */
  onRecheck: () => void;
}

export function JoinFinishView(p: JoinFinishViewProps) {
  const id = useId();
  const mode = finishMode(p.accounts, p.chosen);
  const tooShort = mode === 'setup' && p.code.length > 0 && p.code.length < JOIN_MIN_CODE;
  const mismatch = mode === 'setup' && p.code && p.code2 && p.code !== p.code2;
  const ready = p.vaultReady && (mode === 'enter' ? p.code.length > 0 : mode === 'setup' ? p.code.length >= JOIN_MIN_CODE && p.code === p.code2 : false);
  return (
    <Modal
      title={JOIN_FINISH_TITLE}
      onClose={p.onLater}
      footer={
        <>
          <Button onClick={p.onLater}>Plus tard</Button>
          <Button variant="primary" disabled={p.busy || !ready} onClick={p.onSubmit}>
            {mode === 'setup' ? 'Définir le code et choisir' : 'Choisir ce compte'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={p.error} />
      <p>Vous avez rejoint l’équipe. Choisissez votre compte sur ce poste : un code le protège ici, il est demandé à chaque choix de ce compte.</p>
      <FormField label="Mon compte" htmlFor={`${id}-account`} required>
        <select id={`${id}-account`} value={p.chosen} onChange={(e) => p.onChange({ chosen: e.target.value, code: '', code2: '' })} data-autofocus>
          <option value="">— choisir —</option>
          {p.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </FormField>
      {!p.vaultReady && mode !== 'none' ? (
        <p role="note" className="banner banner-warning">
          Ce poste ne peut pas conserver de code : le coffre de secrets est absent ou verrouillé. Ouvrez la rubrique « Coffre des secrets » pour le créer ou le déverrouiller, puis revenez ici.{' '}
          <Button size="sm" onClick={p.onRecheck}>
            Vérifier à nouveau
          </Button>
        </p>
      ) : (
        mode !== 'none' && (
          <>
            {mode === 'setup' && (
              <FormField
                label="Code d’invitation (si on vous en a remis un)"
                htmlFor={`${id}-inv`}
                hint="Votre jeton de l’équipe suffit à reprendre votre compte ; sans lui, saisissez le code d’invitation remis par un administrateur."
              >
                <input
                  id={`${id}-inv`}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={p.invitation ?? ''}
                  onChange={(e) => p.onChange({ invitation: formatInvitationTyped(e.target.value) })}
                />
              </FormField>
            )}
            <FormField
              label={mode === 'enter' ? 'Code' : `Nouveau code (${JOIN_MIN_CODE} caractères au moins)`}
              htmlFor={`${id}-code`}
              required
              error={tooShort ? `${JOIN_MIN_CODE} caractères au moins.` : undefined}
            >
              <input id={`${id}-code`} type="password" autoComplete="off" value={p.code} onChange={(e) => p.onChange({ code: e.target.value })} />
            </FormField>
            {mode === 'setup' && (
              <FormField label="Confirmer le code" htmlFor={`${id}-code2`} required error={mismatch ? 'Les deux saisies ne correspondent pas.' : undefined}>
                <input id={`${id}-code2`} type="password" autoComplete="off" value={p.code2} onChange={(e) => p.onChange({ code2: e.target.value })} />
              </FormField>
            )}
            {mode === 'enter' && <p className="small muted">{FORGOTTEN_CODE_JOIN}</p>}
          </>
        )
      )}
    </Modal>
  );
}

/** Rendu dans le cadre de l'espace : seulement après une jonction, tant qu'aucun compte n'est choisi. */
export function JoinFinish({ status, reload, quiet = false }: { status: AccessStatus | undefined; reload: () => void; quiet?: boolean }) {
  const toast = useToast();
  const vault = useQuery(() => call('vault.status'), []);
  const [form, setForm] = useState({ chosen: '', code: '', code2: '', invitation: '' });
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);
  if (status?.currentAccount) clearJoinPending();
  if (!status || closed || quiet || !finishVisible(status)) return null;
  const later = () => {
    clearJoinPending();
    setClosed(true);
  };
  const account = status.selectableAccounts.find((a) => a.id === form.chosen);
  const mode = finishMode(status.selectableAccounts, form.chosen);
  return (
    <JoinFinishView
      accounts={status.selectableAccounts}
      {...form}
      vaultReady={vaultReadyForCode(vault.data ?? null)}
      error={error}
      busy={busy}
      onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
      onLater={later}
      onRecheck={() => (vault.reload(), reload())}
      onSubmit={async () => {
        setBusy(true);
        setError(null);
        try {
          // Compte sans code : on le prend (jeton du point confirmé ou invitation), le code se pose au même geste (C5, D-G).
          if (mode === 'setup') await call('access.claimAccount', { accountId: form.chosen, secret: form.code, ...(form.invitation.trim() ? { invitationSecret: form.invitation } : {}) });
          else await call('access.selectAccount', { accountId: form.chosen, secret: form.code });
          if (mode === 'setup') await call('access.status'); // la prise du compte change le compte courant : le client le relit
          clearJoinPending();
          toast.success(`Compte courant : ${account?.name ?? ''}`);
          setClosed(true);
          reload();
        } catch (e) {
          // Saisie conservée, sauf le code (refusé) ; la temporisation éventuelle est dite par le message du noyau.
          setError(toApiError(e));
          setForm((f) => ({ ...f, code: '', code2: '' }));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
