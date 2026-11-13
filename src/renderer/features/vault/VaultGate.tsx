/**
 * Porte du coffre (CH-87) : montée au niveau de l'application, visible à l'accueil comme dans
 * l'espace. Deux rôles :
 * - bannière persistante quand le coffre demande attention (applicatif verrouillé, aucun coffre,
 *   risque « sans coffre » accepté) — jamais masquée silencieusement : le risque accepté reste visible ;
 * - bannière des anomalies des réglages de sécurité relevées au lancement (`storageWarnings` : droits NTFS du dossier
 *   des réglages non durcis, CH-102 et revue du 2026-10-14 zone 1 M-3 ; déclaration du coffre illisible, m-7) :
 *   masquable par l'utilisateur jusqu'au lancement suivant seulement ;
 * - déverrouillage paresseux : une opération de secret rendant `details.vaultLocked` ouvre la modale
 *   de mot de passe (`onVaultUnlockRequest` dans `api/client.ts`), puis l'appel est rejoué.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { call, onAppEvent, onVaultUnlockRequest, toApiError } from '../../api/client';
import { Button, FormField, Modal } from '../../components/ui';
import { chainUnlock, refreshVaultStatus, useVaultStatus, vaultMutate, type PendingUnlock } from './vault-state';
import { VaultPanel } from './VaultPanel';


export function VaultGate() {
  const { status, loading } = useVaultStatus();
  const [pending, setPending] = useState<PendingUnlock | null>(null);
  const [password, setPassword] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [storageDismissed, setStorageDismissed] = useState(false);
  const pendingRef = useRef<PendingUnlock | null>(null);
  pendingRef.current = pending;

  // État initial, puis relecture aux changements d'espace (ouverture, fermeture) : un `vaultRequired`
  // de la sauvegarde automatique ou un repli en clair accepté entre-temps s'y reflète.
  useEffect(() => {
    void refreshVaultStatus();
    return onAppEvent('workspace.changed', () => void refreshVaultStatus());
  }, []);

  // Déverrouillage paresseux (CH-87) : le client rejoue l'appel quand on rend vrai.
  useEffect(() => {
    onVaultUnlockRequest(
      () =>
        new Promise<boolean>((resolve) => {
          // Une fenêtre déjà ouverte est rejointe (les deux appels attendent le même mot de passe), jamais remplacée.
          if (pendingRef.current === null) {
            setFailure(null);
            setPassword('');
          }
          const next = chainUnlock(pendingRef.current, resolve);
          pendingRef.current = next;
          setPending(next);
        }),
    );
    return () => {
      onVaultUnlockRequest(null);
      pendingRef.current?.resolve(false);
    };
  }, []);

  const finishUnlock = (ok: boolean) => {
    pendingRef.current = null;
    setPending((p) => {
      p?.resolve(ok);
      return null;
    });
    setPassword('');
    setFailure(null);
  };

  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      await vaultMutate(() => call('vault.unlock', { password }));
      finishUnlock(true);
    } catch (err) {
      // Mot de passe faux : l'invite reste ouverte (même erreur normalisée qu'une falsification, pas d'oracle).
      setFailure(toApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const s = status?.status;
  const storageWarnings = !loading && !storageDismissed ? (status?.storageWarnings ?? []) : [];
  const showBanner = !loading && status !== null && (s === 'app-vault-locked' || s === 'none' || s === 'risk-accepted' || (s !== 'os-keyring' && status.vaultPath !== null && !status.vaultExists));

  return (
    <>
      {showBanner && (
        <div className="banner banner-warning vault-banner" role="note" data-vault={s}>
          {s === 'app-vault-locked' && (
            <>
              <strong>Coffre applicatif verrouillé.</strong> Les secrets du poste sont gardés dans « {status.vaultPath} » : les
              opérations qui en ont besoin demanderont son mot de passe.{' '}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setFailure(null);
                  setPassword('');
                  setPending({ resolve: () => undefined });
                }}
              >
                Déverrouiller…
              </Button>
            </>
          )}
          {s === 'none' && (
            <>
              <strong>Aucun coffre n’est prêt sur ce poste.</strong> Le coffre est l’endroit chiffré où ce logiciel range vos mots de
              passe et vos accès aux services ; sans lui, il ne peut pas les garder. Vous pouvez créer un coffre protégé par un mot de
              passe, rouvrir un coffre déjà créé (fichier dont le nom se termine par « .posvault »), ou continuer sans coffre : vos mots
              de passe seront alors gardés sans chiffrement, et ce choix est noté dans le journal.{' '}
              <Button size="sm" variant="secondary" onClick={() => setPanelOpen(true)}>
                Coffre des secrets…
              </Button>
            </>
          )}
          {s === 'risk-accepted' && (
            <>
              <strong>Risque « sans coffre chiffré » accepté</strong>
              {status.riskAcceptedAt ? ` le ${new Date(status.riskAcceptedAt).toLocaleString()}` : ''} : secrets gardés non chiffrés au
              repos et sauvegardes automatiques en clair.{' '}
              <Button size="sm" variant="secondary" onClick={() => setPanelOpen(true)}>
                Gérer le coffre…
              </Button>
            </>
          )}
          {s === 'app-vault-unlocked' && status.vaultPath !== null && !status.vaultExists && (
            <>
              <strong>Fichier du coffre introuvable.</strong> « {status.vaultPath} » n’existe plus.{' '}
              <Button size="sm" variant="secondary" onClick={() => setPanelOpen(true)}>
                Coffre des secrets…
              </Button>
            </>
          )}
        </div>
      )}

      {storageWarnings.length > 0 && (
        <div className="banner banner-warning storage-acl-banner" role="note">
          <strong>Réglages de sécurité du poste à vérifier.</strong>
          <ul>
            {storageWarnings.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <Button size="sm" variant="ghost" onClick={() => setStorageDismissed(true)}>
            Masquer jusqu’au prochain lancement
          </Button>
        </div>
      )}

      {pending && (
        <Modal title="Déverrouiller le coffre" onClose={() => finishUnlock(false)}>
          <form onSubmit={unlock}>
            <p className="muted">
              Le coffre applicatif{status?.vaultPath ? ` « ${status.vaultPath} »` : ''} est verrouillé : l’opération demandée en a
              besoin. Saisissez son mot de passe ; l’opération sera ensuite rejouée.
            </p>
            {failure && (
              <div className="banner banner-error" role="alert">
                {failure}
              </div>
            )}
            <FormField label="Mot de passe du coffre" htmlFor="vault-gate-password" required>
              <input id="vault-gate-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required data-autofocus />
            </FormField>
            <div className="actions">
              <Button type="submit" variant="primary" disabled={busy || password === ''}>
                Déverrouiller et réessayer
              </Button>
              <Button variant="ghost" onClick={() => finishUnlock(false)}>
                Annuler
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {panelOpen && (
        <Modal title="Coffre des secrets" onClose={() => setPanelOpen(false)} wide>
          <VaultPanel onDone={() => setPanelOpen(false)} />
        </Modal>
      )}
    </>
  );
}
