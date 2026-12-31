/**
 * Aide au choix d'une IA de ce poste (D-1397), dans « IA installée sur ce poste » : conseil replié selon la mémoire du poste, et
 * mesure, à la demande, du temps attendu pour le projet choisi dans la page.
 */
import { useState } from 'react';
import type { AiMeasure, ProviderConfig } from '../../../core/contracts/api/providers';
import { aboutDuration, adviceFor, ADVISED_CONTEXT, MODEL_ADVICE } from '../../../core/providers/measure';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { MoreHelp } from '../../components/MoreHelp';
import { Button, ErrorBanner } from '../../components/ui';
import { useAskTarget } from './conversation-store';

const count = (n: number): string => n.toLocaleString('fr-FR');

/** Où régler le contexte, dans chaque logiciel. */
const CONTEXT_SETTING = {
  ollama: 'Dans Ollama, ouvrez les réglages de l’application et avancez le curseur « Context length ».',
  lmstudio: 'Dans LM Studio, choisissez « Context Length » au moment de charger le modèle.',
} as const;
type Engine = keyof typeof CONTEXT_SETTING;

export function LocalModelAdvice({ engine }: { engine: Engine }) {
  const memory = useQuery(() => call('providers.stationMemory', undefined), []);
  const advice = memory.data ? adviceFor(memory.data.gigabytes) : null;
  return (
    <MoreHelp label="Quel modèle choisir ?" testId="local-model-advice">
      {advice && (
        <p>
          Ce poste a {memory.data!.gigabytes} Go de mémoire : essayez d’abord <strong>{advice.model}</strong> ({advice.sizeGb} Go à télécharger).
        </p>
      )}
      <ul>
        {MODEL_ADVICE.map((a) => (
          <li key={a.model}>
            {a.model} ({a.sizeGb} Go) : {a.use}.
          </li>
        ))}
      </ul>
      <p>
        Ces modèles de Mistral écrivent en français et sont gratuits, y compris au travail (licence Apache 2.0). Noms et tailles relevés le 30 décembre 2026. Un modèle plus gros que la moitié
        de la mémoire du poste le ralentit beaucoup.
      </p>
      <p>
        Réglez aussi le contexte, c’est-à-dire la longueur de texte que l’IA lit d’un coup : {count(ADVISED_CONTEXT)} jetons pour questionner un grand projet. Le réglage de départ est souvent
        bien plus petit. {CONTEXT_SETTING[engine]}
      </p>
      {engine === 'ollama' && <p>Un modèle « cloud » s’exécute sur les serveurs d’Ollama, même sous un autre nom : vos données quittent le poste.</p>}
    </MoreHelp>
  );
}

function MeasureResult({ measure, projectName, engine }: { measure: AiMeasure; projectName: string | null; engine: Engine }) {
  const { project, context, speed } = measure;
  return (
    <div className="providers-test small" data-measure>
      {project && projectName ? (
        <p>
          Une question sur « {projectName} » : premier mot après <strong>{aboutDuration(project.firstSeconds)}</strong>, réponse entière en <strong>{aboutDuration(project.totalSeconds)}</strong>.
        </p>
      ) : (
        <p>Le temps pour un projet n’a pas pu être estimé : aucun projet en cours, ou votre accord ne couvre pas les questions sur un projet.</p>
      )}
      {project?.fits === false && (
        <p className="text-warning" data-measure-context>
          Le contexte réglé ({count(context!)} jetons) est trop petit pour ce projet, qui en demande environ {count(Math.ceil(project.tokens / 1000) * 1000)} : l’IA refusera la question ou en
          oubliera une partie. {CONTEXT_SETTING[engine]}
        </p>
      )}
      <p className="muted">
        Modèle « {measure.model} » : {count(Math.round(speed.readPerSecond))} caractères lus et {count(Math.max(1, Math.round(speed.writePerSecond * 0.75)))} mots écrits par seconde
        {context === null ? '' : `, contexte de ${count(context)} jetons`}.
        {measure.startSeconds >= 3 && ` Après une pause, comptez ${aboutDuration(measure.startSeconds).replace('environ ', '')} de plus : le modèle est rechargé.`}
        {speed.thinks && ' Ce modèle réfléchit avant de répondre : l’attente change beaucoup d’une question à l’autre.'}
      </p>
    </div>
  );
}

/** « Mesurer cette IA » : pour une connexion activée de ce poste. */
export function MeasureAi({ config, engine, disabled }: { config: ProviderConfig; engine: Engine; disabled: boolean }) {
  const projects = useQuery(() => call('projects.list', {}), [], (n) => n.some((x) => x.entityKind === 'project'));
  const [{ projectId }] = useAskTarget();
  const active = (projects.data ?? []).filter((p) => p.status === 'active');
  const project = active.find((p) => p.id === projectId) ?? active[0] ?? null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState<{ measure: AiMeasure; projectName: string | null } | null>(null);
  const measure = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setDone({ measure: await call('providers.measure', { configId: config.id, ...(project ? { projectId: project.id } : {}) }), projectName: project?.name ?? null });
    } catch (e) {
      const failed = toApiError(e);
      if (failed.code !== 'CANCELLED') setError(failed);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-measure-ai>
      <div className="providers-actions">
        <Button size="sm" disabled={busy || disabled || projects.loading} onClick={() => void measure()}>
          {busy ? 'Mesure en cours…' : 'Mesurer cette IA'}
        </Button>
        {busy && (
          <Button size="sm" onClick={() => void call('providers.cancelAsk', { configId: config.id })}>
            Arrêter
          </Button>
        )}
        <span className="small muted">Dit le temps d’attente{project ? ` pour « ${project.name} »` : ''}, avec un texte inventé. Souvent moins d’une minute ; un poste occupé à autre chose fausse le résultat.</span>
      </div>
      <div role="status">{done && <MeasureResult measure={done.measure} projectName={done.projectName} engine={engine} />}</div>
      <ErrorBanner error={error} />
    </div>
  );
}
