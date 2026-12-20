/**
 * Panneau « Coffre à mots de passe » (CH-87, SEC-01, décision propriétaire) : état du coffre du poste et
 * ses choix — trousseau du système quand il existe, coffre applicatif `.posvault` chiffré par mot de
 * passe (créé à l'emplacement choisi, ou déclaré/incorporé depuis un fichier existant). Aucun mode
 * « sans coffre » (D-325) : les secrets ne sont jamais gardés en clair. Aucune valeur de secret ne transite ici ;
 * le mot de passe n'est envoyé qu'au backend, une fois par demande.
 */
import { useState, type FormEvent } from 'react';
import type { VaultStatus, VaultStatusInfo } from '../../../core/contracts/api/vault';
import { call, toApiError } from '../../api/client';
import { Badge, Button, FormField } from '../../components/ui';
import { useToast } from '../../components/toast';
import { useVaultStatus, vaultMutate } from './vault-state';
import { PasswordStrength } from '../../components/password-strength';
import { WORKSPACE_PASSWORD_MIN, newPasswordProblem } from '../../../core/domain/workspace-password';

const STATUS_LABEL: Record<VaultStatus, string> = {
  'os-keyring': 'Trousseau du système',
  'app-vault-unlocked': 'Coffre applicatif — déverrouillé',
  'app-vault-locked': 'Coffre applicatif — verrouillé',
  none: 'Aucun coffre',
};

const STATUS_TONE: Record<VaultStatus, string> = {
  'os-keyring': 'ok',
  'app-vault-unlocked': 'ok',
  'app-vault-locked': 'warn',
  none: 'warn',
};

const VAULT_FILTERS = [{ name: 'Coffre Project OS', extensions: ['posvault'] }];

function describe(s: VaultStatusInfo): string {
  switch (s.status) {
    case 'os-keyring':
      return 'Les secrets du poste (clés des fournisseurs, clés des sauvegardes automatiques) sont chiffrés par le trousseau du système.';
    case 'app-vault-unlocked':
      return `Les secrets du poste sont chiffrés par le coffre à mots de passe${s.vaultPath ? ` « ${s.vaultPath} »` : ''}.`;
    case 'app-vault-locked':
      return `Le coffre à mots de passe${s.vaultPath ? ` « ${s.vaultPath} »` : ''} est verrouillé : les opérations sur les secrets demanderont son mot de passe.`;
    case 'none':
      return s.osKeyring
        ? 'Aucun coffre ne garde les secrets en ce moment alors que le trousseau du système est disponible.'
        : 'Aucun coffre chiffré n’est en service : créez un coffre protégé par mot de passe ou rouvrez un fichier « .posvault » existant. Sans coffre, les mots de passe des connexions ne peuvent pas être enregistrés.';
  }
}

/** Panneau complet du coffre : section d'espace, action d'accueil ou modale de la porte (`VaultGate`). */
export function VaultPanel({ onDone }: { onDone?: () => void }) {
  const { status, error, loading, refresh } = useVaultStatus();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [createPath, setCreatePath] = useState('');
  const [confirmForget, setConfirmForget] = useState(false);
  /** Invitation de migration `secrets.json` → coffre masquée pour la session (« Plus tard » = refus, rien n'est touché). */
  const [migrationDismissed, setMigrationDismissed] = useState(false);

  const run = async (fn: () => Promise<VaultStatusInfo>, done: string) => {
    setBusy(true);
    setFailure(null);
    try {
      await vaultMutate(fn);
      toast.success(done);
    } catch (e) {
      setFailure(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    await run(() => call('vault.unlock', { password }), 'Coffre déverrouillé');
    setPassword('');
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    await run(
      () =>
        call('vault.create', {
          password: newPassword,
          ...(createPath.trim() !== '' ? { path: createPath.trim() } : {}),
        }),
      'Coffre applicatif créé et déverrouillé',
    );
    setNewPassword('');
    setCreatePath('');
  };

  const declare = async () => {
    const path = await call('shell.chooseFile', { title: 'Choisir un coffre « .posvault » existant', filters: VAULT_FILTERS }).catch(() => null);
    if (!path) return;
    await run(() => call('vault.declare', { path }), 'Coffre déclaré : déverrouillez-le avec son mot de passe');
  };

  const chooseCreatePath = async () => {
    const path = await call('shell.chooseSaveFile', { title: 'Emplacement du nouveau coffre', filters: VAULT_FILTERS, defaultPath: 'secrets.posvault' }).catch(() => null);
    if (path) setCreatePath(path);
  };

  if (loading) return <p className="muted">Lecture de l’état du coffre…</p>;
  if (error) {
    return (
      <div className="banner banner-error" role="alert">
        <strong>État du coffre illisible.</strong> {error.message}{' '}
        <Button size="sm" onClick={refresh}>
          Réessayer
        </Button>
      </div>
    );
  }
  if (!status) return null;

  const declared = status.vaultPath !== null;
  const locked = status.status === 'app-vault-locked';

  return (
    <div className="vault-panel">
      <p>
        <Badge tone={STATUS_TONE[status.status]}>{STATUS_LABEL[status.status]}</Badge>
      </p>
      <p className="muted">{describe(status)}</p>
      {declared && !status.vaultExists && (
        <div className="banner banner-warning" role="note">
          <strong>Fichier du coffre introuvable.</strong> « {status.vaultPath} » n’existe plus : déclarez son nouvel emplacement après
          « Retirer la déclaration », ou recréez un coffre.
        </div>
      )}
      {failure && (
        <div className="banner banner-error" role="alert">
          {failure}
        </div>
      )}

      {locked && (
        <form onSubmit={unlock} className="vault-block">
          <FormField label="Mot de passe du coffre" htmlFor="vault-unlock-password" required>
            <input id="vault-unlock-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </FormField>
          <Button type="submit" variant="primary" disabled={busy || password === ''}>
            Déverrouiller
          </Button>
        </form>
      )}

      {status.status === 'app-vault-unlocked' && (
        <div className="vault-block actions">
          <Button variant="secondary" disabled={busy} onClick={() => void run(() => call('vault.lock'), 'Coffre verrouillé')}>
            Verrouiller
          </Button>
        </div>
      )}

      {/* Invitation de migration guidée (CH-101) : jamais silencieuse — « Migrer » appelle
          `vault.migrateSecrets`, « Plus tard » laisse `secrets.json` intact (refus). */}
      {status.status === 'app-vault-unlocked' && status.legacyKeys > 0 && !migrationDismissed && (
        <div className="vault-block">
          <h3>Secrets encore dans l’ancien fichier</h3>
          <p className="muted">
            {status.legacyKeys > 1 ? `${status.legacyKeys} secrets sont encore gardés` : '1 secret est encore gardé'} dans « secrets.json », l’ancien magasin du poste : le coffre à mots de passe ne le
            relit pas. Vous pouvez le basculer maintenant — il est copié dans le coffre puis retiré du fichier après vérification ; une
            copie de sécurité « secrets.json.migrated-*.bak » est produite à côté.
          </p>
          <div className="actions">
            <Button variant="primary" disabled={busy} onClick={() => void run(() => call('vault.migrateSecrets'), 'Secrets basculés vers le coffre à mots de passe')}>
              {status.legacyKeys > 1 ? `Migrer les ${status.legacyKeys} secrets vers le coffre` : 'Migrer le secret vers le coffre'}
            </Button>
            <Button variant="ghost" onClick={() => setMigrationDismissed(true)}>
              Plus tard
            </Button>
          </div>
        </div>
      )}

      {declared && (
        <div className="vault-block">
          {confirmForget ? (
            <>
              <p>
                Retirer la déclaration de « {status.vaultPath} » ? Le fichier n’est pas supprimé : il pourra être déclaré à nouveau
                (changement de coffre en cours de session).
              </p>
              <div className="actions">
                <Button variant="danger" disabled={busy} onClick={() => void run(() => call('vault.forget'), 'Déclaration retirée').then(() => setConfirmForget(false))}>
                  Retirer la déclaration
                </Button>
                <Button variant="ghost" onClick={() => setConfirmForget(false)}>
                  Annuler
                </Button>
              </div>
            </>
          ) : (
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmForget(true)}>
              Retirer la déclaration…
            </Button>
          )}
        </div>
      )}

      {!declared && (
        <>
          <form onSubmit={create} className="vault-block">
            <h3>Créer le coffre à mots de passe</h3>
            <p className="muted">Chiffré par votre mot de passe (aucune récupération possible si vous l’oubliez).</p>
            <FormField label="Emplacement du fichier « .posvault »" htmlFor="vault-create-path" hint="Vide : dans les réglages du poste.">
              <div className="actions">
                <input id="vault-create-path" type="text" value={createPath} onChange={(e) => setCreatePath(e.target.value)} placeholder="Emplacement par défaut" />
                <Button size="sm" variant="secondary" onClick={() => void chooseCreatePath()}>
                  Choisir…
                </Button>
              </div>
            </FormField>
            <FormField label={`Mot de passe du coffre (${WORKSPACE_PASSWORD_MIN} caractères au moins)`} htmlFor="vault-create-password" required>
              <input id="vault-create-password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" required minLength={WORKSPACE_PASSWORD_MIN} />
            </FormField>
            <PasswordStrength value={newPassword} subject="vault" />
            <Button type="submit" variant="primary" disabled={busy || newPasswordProblem(newPassword, 'vault') !== null}>
              Créer le coffre
            </Button>
          </form>

          <div className="vault-block">
            <h3>Déclarer un coffre existant</h3>
            <p className="muted">Incorporer un fichier « .posvault » (d’un autre poste ou d’une copie) : il devient le coffre de ce poste.</p>
            <Button variant="secondary" disabled={busy} onClick={() => void declare()}>
              Choisir un fichier « .posvault »…
            </Button>
          </div>
        </>
      )}

      {onDone && (
        <p>
          <Button variant="ghost" onClick={onDone}>
            Fermer le panneau
          </Button>
        </p>
      )}
    </div>
  );
}
