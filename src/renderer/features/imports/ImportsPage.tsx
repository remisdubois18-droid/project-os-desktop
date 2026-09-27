/** Section d'espace « Import » (UC-06) : assistant d'import d'un projet déjà commencé. */
import { useNavigation } from '../../shell/navigation';
import { ImportWizard } from './ImportWizard';

export function ImportsPage() {
  const nav = useNavigation();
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
      </header>
      <ImportWizard onOpenProject={(projectId) => nav.navigate({ kind: 'project', projectId })} />
    </div>
  );
}
