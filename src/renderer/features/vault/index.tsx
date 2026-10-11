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

/** Accès au panneau du coffre depuis l'accueil sans espace ouvert (déclarer un coffre reçu, acceptation tracée…). */
function VaultWelcomeAction() {
  const [open, setOpen] = useState(false);
  return (
    <div className="vault-welcome">
      <p>Coffre des secrets du poste : chiffré (système ou applicatif à mot de passe), ou risque « sans coffre » accepté et tracé.</p>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Coffre des secrets…
      </Button>
      {open && (
        <Modal title="Coffre des secrets" onClose={() => setOpen(false)} wide>
          <VaultPanel onDone={() => setOpen(false)} />
        </Modal>
      )}
    </div>
  );
}

export const vaultFeature: FeatureModule = {
  id: 'vault',
  sections: [{ key: 'vault', label: 'Coffre des secrets', order: 91, render: () => <VaultPanel /> }],
  welcomeActions: [{ key: 'vault', order: 20, render: () => <VaultWelcomeAction /> }],
};
