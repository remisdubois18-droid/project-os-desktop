/**
 * Module d'interface « vault » — responsable : coordination (CH-87, SEC-01, décision propriétaire).
 * Interface seulement : appelle les méthodes `vault.*` du poste et `shell.chooseFile/chooseSaveFile` ;
 * aucune valeur de secret ne transite. Le coffre est un réglage du poste : la section d'espace montre
 * le panneau, l'action d'accueil y mène sans espace ouvert, et `VaultGate` (montée par l'application,
 * hors registre) porte la bannière persistante et le déverrouillage paresseux.
 */
import { useState } from 'react';
import type { FeatureModule } from '../types';
import { Button, Modal } from '../../components/ui';
import { VaultPanel } from './VaultPanel';
import { ProxyCard } from '../../components/proxy-login';
import { useVaultStatus } from './vault-state';
import { EncryptionPanel } from './EncryptionPanel';

/** Accès au panneau du coffre depuis l'accueil sans espace ouvert (déclarer un coffre reçu, acceptation tracée…). */
function VaultWelcomeAction() {
  const [open, setOpen] = useState(false);
  return (
    <div className="vault-welcome">
      <p>Voir et régler les accès secrets (mots de passe, clés) gardés sur ce poste.</p>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Coffre à mots de passe…
      </Button>
      {open && (
        <Modal title="Coffre à mots de passe" onClose={() => setOpen(false)} wide>
          <VaultPanel onDone={() => setOpen(false)} />
        </Modal>
      )}
    </div>
  );
}

/** Identification auprès du proxy (D-749) : gardée dans ce coffre, donc montrée à côté de lui. */
function StationProxyCard() {
  return <ProxyCard vault={useVaultStatus().status?.status} />;
}

export const vaultFeature: FeatureModule = {
  id: 'vault',
  sections: [
    {
      key: 'vault',
      label: 'Protection et mots de passe',
      order: 91,
      render: () => (
        // D-375 : une page comme les autres rubriques (marges, titre), plus deux cartes collées en haut à gauche.
        <div className="page vault-page">
          <h1>Protection et mots de passe</h1>
          {/* Chiffrement de l'espace ouvert (SEC-01, D-315), au-dessus du coffre du poste. */}
          <EncryptionPanel />
          <section className="card" aria-labelledby="vault-station-title" data-vault-station>
            <h2 id="vault-station-title">Coffre de ce poste</h2>
            <VaultPanel />
          </section>
          <StationProxyCard />
        </div>
      ),
    },
  ],
  welcomeActions: [{ key: 'vault', order: 20, render: () => <VaultWelcomeAction /> }],
};
