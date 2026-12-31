import { useEffect, useState } from 'react';
import type { WorkspaceInfo, WorkspaceOpening } from '../core/contracts/entities';
import type { PosErrorData } from '../core/contracts/errors';
import { besideBridge } from './api/beside';
import { call, hasBridge, onAppEvent } from './api/client';
import { ReadZoneAround } from './components/read-failures';
import { Spinner } from './components/ui';
import { refuseOpenConfirms } from './components/confirm-dialog';
import { clearToasts, ToastProvider } from './components/toast';
import { OpeningOverlay } from './shell/OpeningOverlay';
import { Welcome } from './shell/Welcome';
import { placeAfterClose } from './shell/menu/last-place';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style. Le cadre
// de l'espace est lu dès le démarrage, en même temps que l'espace rouvert : il n'attend pas la réponse du backend.
const WorkspaceLayout = lazyScreen(() => import('./shell/WorkspaceLayout'), 'WorkspaceLayout');
// D-1393 : la fenêtre « à côté » n'a ni menu de l'application, ni accueil, ni coffre.
const BesideView = lazyScreen(() => import('./shell/beside/BesideView'), 'BesideView');
if (hasBridge()) preloadScreen(besideBridge() ? BesideView : WorkspaceLayout);
import { VaultGate } from './features/vault/VaultGate';
import { lazyScreen, preloadScreen } from './components/lazy-screen';


export function App() {
  const beside = besideBridge();
  return beside ? (
    <ToastProvider>
      <ReadZoneAround>
        <BesideView bridge={beside} />
      </ReadZoneAround>
    </ToastProvider>
  ) : (
    <MainApp />
  );
}

function MainApp() {
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null | undefined>(undefined);
  const [startupError, setStartupError] = useState<PosErrorData | null>(null);
  const [startupDirectory, setStartupDirectory] = useState<string | null>(null);
  /** Ouverture en cours qui met l'espace à jour (EC-25) : progression affichée par-dessus l'écran courant. */
  const [opening, setOpening] = useState<WorkspaceOpening | null>(null);

  useEffect(() => {
    if (!hasBridge()) return;
    let active = true;
    // Un événement reçu avant la réponse initiale la rend périmée : ouverture en cours (EC-25) comme espace ouvert ou
    // fermé (revue NOUVEAU-C-7, l'espace rouvert entre les deux appels initiaux n'est pas écrasé).
    let openingEventSeen = false;
    let workspaceEventSeen = false;
    Promise.all([call('workspace.current'), call('app.startup')]).then(([current, startup]) => {
      if (!active) return;
      // Réouverture du démarrage pas encore terminée (NOUVEAU-C-5) : l'écran de chargement reste jusqu'à sa fin.
      if (!workspaceEventSeen && (current || !startup.reopening)) {
        setWorkspace(current);
        setStartupError(current ? null : startup.reopenError);
      }
      setStartupDirectory(startup.lastWorkspace);
      if (!openingEventSeen) setOpening(startup.opening);
    });
    const off = onAppEvent('workspace.changed', (info) => {
      workspaceEventSeen = true;
      setWorkspace(info);
      if (info) return setStartupError(null);
      // Espace fermé, parfois tout seul (FDP-04) : rien de son contenu ne reste par-dessus l'accueil.
      refuseOpenConfirms();
      clearToasts();
    });
    const offOpening = onAppEvent('workspace.opening', (status) => {
      openingEventSeen = true;
      setOpening(status);
      if (status) return;
      // Fin d'une ouverture (ou de la réouverture du démarrage) : l'échec éventuel de la réouverture du démarrage est
      // affiché sur l'accueil ; un écran encore en chargement le quitte.
      void Promise.all([call('workspace.current'), call('app.startup')]).then(([current, startup]) => {
        if (!active || current) return;
        setWorkspace((w) => (w === undefined ? null : w));
        setStartupError(startup.reopenError);
        placeAfterClose(startup.reopenError);
        // Espace verrouillé (FDP-04) : ouvert après le démarrage, il n'est connu que d'ici.
        setStartupDirectory(startup.lastWorkspace);
      });
    });
    return () => {
      active = false;
      off();
      offOpening();
    };
  }, []);

  if (!hasBridge()) {
    return (
      <main className="center-page">
        <h1>Project OS</h1>
        <p>Cette interface doit être ouverte depuis l’application desktop.</p>
      </main>
    );
  }

  return (
    <ToastProvider>
      {/* Écran courant rendu inerte pendant une ouverture qui met l'espace à jour (EC-25), sans être démonté. */}
      <div className="app-content" inert={!!opening}>
        {/* Coffre du poste (CH-87) : bannière des états qui demandent attention + déverrouillage
            paresseux, à l'accueil comme dans l'espace. */}
        <VaultGate />
        {workspace === undefined ? (
          <main className="center-page">
            <Spinner label="Ouverture…" />
          </main>
        ) : workspace ? (
          // Lectures du cadre (menu, nom, bandeaux) : leur encart est posé par le cadre, en tête de la zone principale.
          <ReadZoneAround key={`${workspace.id}:${workspace.directory}`}>
            <WorkspaceLayout workspace={workspace} />
          </ReadZoneAround>
        ) : (
          <Welcome startupError={startupError} startupDirectory={startupDirectory} />
        )}
      </div>
      {opening && <OpeningOverlay key={`${opening.directory}:${opening.startedAt}`} opening={opening} />}
    </ToastProvider>
  );
}
