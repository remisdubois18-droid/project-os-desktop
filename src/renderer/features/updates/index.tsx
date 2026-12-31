/**
 * Module d'interface « updates » — mise à jour de l'application (audit du 2026-12-11, SEC-04, US-006 ; D-338). Réglage du
 * poste : la section d'espace montre l'écran, l'action d'accueil y mène sans espace ouvert, et un bandeau en tête de tout
 * écran annonce une nouvelle version trouvée par la vérification au lancement (une fois par jour au plus).
 */
import { useContext, useEffect, useState } from 'react';
import type { UpdateCheck, UpdateState } from '../../../core/contracts/api/shell';
import { call } from '../../api/client';
import { Button, Modal } from '../../components/ui';
import type { FeatureModule } from '../types';
import { lazyScreen } from '../../components/lazy-screen';
import { requestHelpNews } from '../../shell/menu/help-request';
import { NavigationContext } from '../../shell/navigation';
import { currentUpdateCheck, onUpdateCheck, startupUpdateCheck } from './update-check';

// Écran chargé à la demande (D-327) ; le bandeau, toujours monté, ne dépend que de `update-check.ts`.
const UpdatesPanel = lazyScreen(() => import('./UpdatesPanel'), 'UpdatesPanel');

export const UPDATES_SECTION_KEY = 'updates';

function UpdatesWelcomeAction() {
  const [open, setOpen] = useState(false);
  return (
    <div className="updates-welcome">
      <p>Voir la version installée et régler les mises à jour de Project OS.</p>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Mises à jour…
      </Button>
      {open && (
        <Modal title="Mises à jour" onClose={() => setOpen(false)} wide>
          <UpdatesPanel />
        </Modal>
      )}
    </div>
  );
}

/**
 * Bandeau « nouvelle version disponible » : seulement après un avis signé vérifié, plus récent que la version installée. Un avis
 * plus ancien que celui déjà lu par ce poste y est signalé aussi (SAP-14) ; toute autre lecture manquée reste dans l'écran.
 */
function UpdateBanner() {
  const [check, setCheck] = useState<UpdateCheck | null>(currentUpdateCheck());
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let live = true;
    void startupUpdateCheck().then((c) => {
      if (live) setCheck(c);
    });
    const off = onUpdateCheck((c) => setCheck(c));
    return () => {
      live = false;
      off();
    };
  }, []);
  if (hidden) return null;
  if (check?.outcome === 'failed' && check.alert)
    return (
      <div className="banner banner-warning" role="status" data-update-alert>
        <strong>Mises à jour : avis refusé.</strong> {check.message}{' '}
        <Button variant="ghost" size="sm" onClick={() => setHidden(true)}>
          Masquer
        </Button>
      </div>
    );
  if (check?.outcome !== 'available' || !check.available) return null;
  return (
    <div className="banner banner-info" role="status" data-update-banner>
      <strong>Nouvelle version de Project OS disponible ({check.available.version}).</strong> Ouvrez « Mises à jour » dans le menu pour l’installer.{' '}
      <Button variant="ghost" size="sm" onClick={() => setHidden(true)}>
        Plus tard
      </Button>
    </div>
  );
}

/**
 * Suite de la dernière mise à jour lancée depuis l'application, dite une fois au lancement suivant : elle est faite (D-1427), ou elle n'a pas
 * abouti (D-1306 ; l'écran « Mises à jour » garde alors le message). L'installateur travaille sans fenêtre : personne d'autre ne le dirait.
 */
let lastInstallClosed = false;
function LastInstallBanner() {
  const nav = useContext(NavigationContext);
  const [state, setState] = useState<UpdateState | null>(null);
  useEffect(() => {
    let live = true;
    const read = async () => {
      const s = await call('shell.getUpdateState');
      // L'Espace de travail dit déjà « mis à jour pour la version … » (`UpdateNotice`) : un seul bandeau suffit.
      if (s.justUpdated && (await call('backup.updateNotice').catch(() => null))) return;
      if (live && (s.justUpdated || s.installProblemIsNew)) setState(s);
    };
    if (!lastInstallClosed) void read().catch(() => {}); // Hors application installée : rien à dire.
    return () => {
      live = false;
    };
  }, []);
  if (!state) return null;
  const close = () => {
    lastInstallClosed = true;
    setState(null);
  };
  if (!state.justUpdated)
    return (
      <div className="banner banner-warning" role="status" data-update-problem-banner>
        {state.installProblem}{' '}
        <Button variant="ghost" size="sm" onClick={close}>
          Masquer
        </Button>
      </div>
    );
  return (
    <div className="banner banner-info" role="status" data-update-done-banner>
      <strong>La mise à jour est faite.</strong> Vous êtes en {state.currentVersion}.{' '}
      {nav && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            close();
            requestHelpNews();
            nav.navigate({ kind: 'help' });
          }}
        >
          Voir les nouveautés
        </Button>
      )}{' '}
      <Button variant="ghost" size="sm" onClick={close}>
        Fermer
      </Button>
    </div>
  );
}

export const updatesFeature: FeatureModule = {
  id: 'updates',
  sections: [{ key: UPDATES_SECTION_KEY, label: 'Mises à jour', order: 92, render: () => (
        // D-375 : une page comme les autres rubriques (marges, titre).
        <div className="page updates-page">
          <h1>Mises à jour</h1>
          <UpdatesPanel />
        </div>
      ) }],
  welcomeActions: [{ key: 'updates', order: 25, render: () => <UpdatesWelcomeAction /> }],
  moduleBanners: [
    { key: 'update-last-install', order: 19, render: () => <LastInstallBanner /> },
    { key: 'update-available', order: 20, render: () => <UpdateBanner /> },
  ],
};
