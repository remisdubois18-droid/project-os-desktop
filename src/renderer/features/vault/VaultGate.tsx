/**
 * Porte du coffre (CH-87) : montée au niveau de l'application, visible à l'accueil comme dans
 * l'espace. Rôles :
 * - bannière persistante quand le coffre demande attention (applicatif verrouillé, fichier du coffre introuvable) —
 *   jamais masquée silencieusement. « Aucun coffre » n'a plus de bannière (US-045, D-340) : le coffre est proposé au
 *   moment où un secret doit être gardé (création paresseuse ci-dessous) ;
 * - création paresseuse : une opération de secret rendant `details.vaultMissing` ouvre « Créer le coffre à mots de
 *   passe » (`onVaultSetupRequest`), puis l'appel est rejoué si un coffre est prêt ;
 * - bannière des anomalies des réglages de sécurité relevées au lancement (`storageWarnings` : droits NTFS du dossier
 *   des réglages non durcis, CH-102 et revue du 2026-10-14 zone 1 M-3 ; déclaration du coffre illisible, m-7) :
 *   masquable par l'utilisateur jusqu'au lancement suivant seulement ;
 * - déverrouillage paresseux : une opération de secret rendant `details.vaultLocked` ouvre la modale
 *   de mot de passe (`onVaultUnlockRequest` dans `api/client.ts`), puis l'appel est rejoué.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { call, onAppEvent, onVaultSetupRequest, onVaultUnlockRequest, toApiError } from '../../api/client';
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
  // Création paresseuse (US-045) : une seule fenêtre à la fois ; les demandes suivantes attendent la même réponse.
  const [setup, setSetup] = useState<PendingUnlock | null>(null);
  const setupRef = useRef<PendingUnlock | null>(null);
  setupRef.current = setup;
  const pendingRef = useRef<PendingUnlock | null>(null);
  pendingRef.current = pending;

  // État initial, puis relecture aux changements d'espace (ouverture, fermeture).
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

  useEffect(() => {
    onVaultSetupRequest(
      () =>
        new Promise<boolean>((resolve) => {
          const next = chainUnlock(setupRef.current, resolve);
          setupRef.current = next;
          setSetup(next);
        }),
    );
    return () => {
      onVaultSetupRequest(null);
      setupRef.current?.resolve(false);
    };
  }, []);

  // La demande reprend d'elle-même dès qu'un coffre est créé ou déclaré dans la fenêtre (sans clic sur « Fermer »).
  const setupOpen = setup !== null;
  const setupStatus = status?.status;
  useEffect(() => {
    if (setupOpen && setupStatus !== undefined && setupStatus !== 'none') void finishSetup();
  }, [setupOpen, setupStatus]);

  const finishSetup = async () => {
    const after = await refreshVaultStatus();
    // Coffre déclaré verrouillé : prêt aussi, le rejeu passera par le déverrouillage paresseux.
    const ready = after !== null && after.status !== 'none';
    const p = setupRef.current;
    setupRef.current = null;
    setSetup(null);
    p?.resolve(ready);
  };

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
  const showBanner = !loading && status !== null && (s === 'app-vault-locked' || (s !== 'os-keyring' && s !== 'none' && status.vaultPath !== null && !status.vaultExists));

  return (
    <>
      {showBanner && (
        <div className="banner banner-warning vault-banner" role="note" data-vault={s}>
          {s === 'app-vault-locked' && (
            <>
              <strong>Coffre verrouillé.</strong> Les mots de passe des connexions sont gardés dans « {status.vaultPath} » : les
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
          {s === 'app-vault-unlocked' && status.vaultPath !== null && !status.vaultExists && (
            <>
              <strong>Fichier du coffre introuvable.</strong> « {status.vaultPath} » n’existe plus.{' '}
              <Button size="sm" variant="secondary" onClick={() => setPanelOpen(true)}>
                Coffre à mots de passe…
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
              Le coffre à mots de passe{status?.vaultPath ? ` « ${status.vaultPath} »` : ''} est verrouillé : l’opération demandée en a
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

      {setup && (
        <Modal title="Créer le coffre à mots de passe" onClose={() => void finishSetup()} wide>
          <p data-testid="vault-setup-intro">
            Pour garder ce mot de passe ou cette clé, Project OS a besoin d’un coffre protégé sur cet ordinateur. Choisissez le mot de passe du
            coffre : il vous sera demandé pour l’ouvrir. Ensuite, votre demande reprend d’elle-même.
          </p>
          <VaultPanel onDone={() => void finishSetup()} />
        </Modal>
      )}

      {panelOpen && (
        <Modal title="Coffre à mots de passe" onClose={() => setPanelOpen(false)} wide>
          <VaultPanel onDone={() => setPanelOpen(false)} />
        </Modal>
      )}
    </>
  );
}
