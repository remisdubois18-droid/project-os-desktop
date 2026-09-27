import { useEffect, useState } from 'react';
import type { WorkspaceInfo } from '../core/contracts/entities';
import type { PosErrorData } from '../core/contracts/errors';
import { call, hasBridge, onAppEvent } from './api/client';
import { Spinner } from './components/ui';
import { ToastProvider } from './components/toast';
import { Welcome } from './shell/Welcome';
import { WorkspaceLayout } from './shell/WorkspaceLayout';

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null | undefined>(undefined);
  const [startupError, setStartupError] = useState<PosErrorData | null>(null);
  const [startupDirectory, setStartupDirectory] = useState<string | null>(null);

  useEffect(() => {
    if (!hasBridge()) return;
    let active = true;
    Promise.all([call('workspace.current'), call('app.startup')]).then(([current, startup]) => {
      if (!active) return;
      setWorkspace(current);
      setStartupError(current ? null : startup.reopenError);
      setStartupDirectory(startup.lastWorkspace);
    });
    const off = onAppEvent('workspace.changed', (info) => {
      setWorkspace(info);
      if (info) setStartupError(null);
    });
    return () => {
      active = false;
      off();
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
      {workspace === undefined ? (
        <main className="center-page">
          <Spinner label="Ouverture…" />
        </main>
      ) : workspace ? (
        <WorkspaceLayout key={`${workspace.id}:${workspace.directory}`} workspace={workspace} />
      ) : (
        <Welcome startupError={startupError} startupDirectory={startupDirectory} />
      )}
    </ToastProvider>
  );
}
