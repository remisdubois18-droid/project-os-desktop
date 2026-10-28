/**
 * Ligne d'état du moteur de transcription du poste (C2) : une phrase, la marche à suivre quand il n'est pas installé, et
 * un bloc replié « Détails techniques » (seul endroit où les noms du moteur et les fichiers manquants peuvent apparaître).
 */
import { Badge } from '../../components/ui';
import type { EngineView } from './transcription-model';

export function EngineStatusView({ view }: { view: EngineView }) {
  return (
    <div className="transcription-engine" data-engine-action={view.action} role="status">
      <p>
        <Badge tone={view.tone}>{view.title}</Badge>
      </p>
      <p className="small">{view.text}</p>
      {view.steps.length > 0 && (
        <ol className="small transcription-steps">
          {view.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      )}
      {view.technical && (
        <details className="small">
          <summary>Détails techniques</summary>
          <p className="transcription-technical">{view.technical}</p>
        </details>
      )}
    </div>
  );
}
