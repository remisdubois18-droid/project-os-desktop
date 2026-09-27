import { useEffect, useState } from 'react';
import type { WorkspaceInfo, WorkspaceOpening } from '../core/contracts/entities';
import type { PosErrorData } from '../core/contracts/errors';
import { call, hasBridge, onAppEvent } from './api/client';
import { Spinner } from './components/ui';
import { ToastProvider } from './components/toast';
import { OpeningOverlay } from './shell/OpeningOverlay';
import { Welcome } from './shell/Welcome';
import { WorkspaceLayout } from './shell/WorkspaceLayout';

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null | undefined>(undefined);
  const [startupError, setStartupError] = useState<PosErrorData | null>(null);
  const [startupDirectory, setStartupDirectory] = useState<string | null>(null);
  /** Ouverture en cours qui met l'espace à jour (EC-25) : progression affichée par-dessus l'écran courant. */
  const [opening, setOpening] = useState<WorkspaceOpening | null>(null);

  useEffect(() => {
    if (!hasBridge()) return;
    let active = true;
    // Un événement d'ouverture reçu avant la réponse initiale la rend périmée.
    let openingEventSeen = false;
    Promise.all([call('workspace.current'), call('app.startup')]).then(([current, startup]) => {
      if (!active) return;
      setWorkspace(current);
      setStartupError(current ? null : startup.reopenError);
      setStartupDirectory(startup.lastWorkspace);
      if (!openingEventSeen) setOpening(startup.opening);
    });
    const off = onAppEvent('workspace.changed', (info) => {
      setWorkspace(info);
      if (info) setStartupError(null);
    });
    const offOpening = onAppEvent('workspace.opening', (status) => {
      openingEventSeen = true;
      setOpening(status);
      if (status) return;
      // Fin d'une ouverture : l'échec éventuel de la réouverture du démarrage est affiché sur l'accueil.
      void Promise.all([call('workspace.current'), call('app.startup')]).then(([current, startup]) => {
        if (active && !current) setStartupError(startup.reopenError);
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
        {workspace === undefined ? (
          <main className="center-page">
            <Spinner label="Ouverture…" />
          </main>
        ) : workspace ? (
          <WorkspaceLayout key={`${workspace.id}:${workspace.directory}`} workspace={workspace} />
        ) : (
          <Welcome startupError={startupError} startupDirectory={startupDirectory} />
        )}
      </div>
      {opening && <OpeningOverlay key={`${opening.directory}:${opening.startedAt}`} opening={opening} />}
    </ToastProvider>
  );
}
