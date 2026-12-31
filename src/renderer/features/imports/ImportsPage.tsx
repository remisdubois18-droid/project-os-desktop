/** Section d'espace « Import » (UC-06) : assistant d'import d'un projet déjà commencé. */
import { useState } from 'react';
import { Button } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { BoardImport } from './BoardImport';
import { ImportWizard } from './ImportWizard';

export function ImportsPage() {
  const nav = useNavigation();
  /** Fichier du tableau à reprendre ; vide : à choisir ; `null` : import ordinaire. */
  const [board, setBoard] = useState<string | null>(null);
  return (
    <div className="page imports">
      <header className="page-header">
        <div>
          <h1>Importer un projet déjà commencé</h1>
          <p className="muted">
            Reprenez le suivi tenu dans un tableur ou un autre outil : correspondances proposées puis modifiables, aperçu ligne par ligne, rien n’est
            enregistré avant votre confirmation.
          </p>
        </div>
        {board === null && <Button onClick={() => setBoard('')}>Reprendre un tableau Planner ou Trello…</Button>}
      </header>
      {board === null ? (
        <ImportWizard onOpenProject={(projectId) => nav.navigate({ kind: 'project', projectId })} onBoard={setBoard} />
      ) : (
        <BoardImport initialPath={board} onFinished={() => setBoard(null)} onOpenBoard={(projectId, viewKey) => nav.navigate({ kind: 'project', projectId, ...(viewKey ? { tab: `view:${viewKey}` } : {}) })} />
      )}
    </div>
  );
}
