/**
 * Carte « Ce que l'IA peut recevoir » de la Fiche projet (D-1010 à D-1012 ; UC-41) : projet interdit aux IA en ligne, aperçu à chaque
 * question, mots toujours masqués. Chaque geste est enregistré aussitôt.
 */
import { useEffect, useState } from 'react';
import type { ProjectAiRules } from '../../../core/providers/project-rules';
import { RULE_WORD_CHARS } from '../../../core/providers/project-rules';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, FormField } from '../../components/ui';

export const AI_RULES_TITLE = 'Ce que l’IA peut recevoir';

export function ProjectAiRulesCard({ projectId }: { projectId: string }) {
  const toast = useToast();
  const q = useQuery(() => call('assistantSettings.projectRules', { projectId }), [projectId], (n) => n.some((x) => x.projectId === projectId || x.entityKind === 'provider'));
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  /** Geste en cours d'enregistrement : montré aussitôt, remplacé par l'état relu. */
  const [gesture, setGesture] = useState<Partial<ProjectAiRules> | null>(null);
  useEffect(() => setGesture(null), [q.data]);
  const rules = q.data && { ...q.data, ...gesture };

  const save = async (patch: Partial<ProjectAiRules>, done: string): Promise<boolean> => {
    if (!rules || busy) return false;
    setBusy(true);
    setGesture(patch);
    setError(null);
    try {
      const { onlineForbidden, alwaysPreview, words } = { ...rules, ...patch };
      await call('assistantSettings.setProjectRules', { projectId, onlineForbidden, alwaysPreview, words });
      toast.success(done);
      return true;
    } catch (e) {
      setGesture(null);
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
      q.reload();
    }
  };
  const add = async () => {
    const text = word.trim();
    if (text && rules && (await save({ words: [...rules.words, text] }, 'Mot ajouté'))) setWord('');
  };
  const fixed = busy || !rules || rules.locked !== null;

  return (
    <section className="card project-ai-rules" aria-labelledby="project-ai-rules-title" data-testid="project-ai-rules">
      <h2 id="project-ai-rules-title">{AI_RULES_TITLE}</h2>
      <ErrorBanner error={error ?? q.error} />
      {rules && (
        <>
          {rules.locked !== null && <p className="small muted">{rules.locked}</p>}
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={rules.onlineForbidden}
              disabled={fixed}
              aria-describedby="project-ai-forbidden-hint"
              onChange={(e) => void save({ onlineForbidden: e.target.checked }, e.target.checked ? 'Projet interdit aux IA en ligne' : 'Projet de nouveau permis aux IA en ligne')}
            />
            <span>
              <strong>Interdire ce projet aux IA en ligne</strong>
              <span id="project-ai-forbidden-hint" className="small muted project-ai-rules-hint">
                L’assistant, la transcription en ligne, Claude et ChatGPT n’en reçoivent plus rien. Une IA installée sur ce poste reste possible. Ce qui est déjà parti n’est pas rappelé.
              </span>
            </span>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={rules.alwaysPreview}
              disabled={fixed}
              aria-describedby="project-ai-preview-hint"
              onChange={(e) => void save({ alwaysPreview: e.target.checked }, e.target.checked ? 'Aperçu demandé à chaque question' : 'Aperçu demandé une fois par conversation')}
            />
            <span>
              <strong>Montrer ce qui part à chaque question</strong>
              <span id="project-ai-preview-hint" className="small muted project-ai-rules-hint">
                Sinon, l’aperçu se montre à la première question d’une conversation, puis si ce qui part change.
              </span>
            </span>
          </label>
          <h3 id="project-ai-words-title">Mots toujours masqués</h3>
          <p className="small muted">
            Nom de code, client, lieu… Remplacés par « Masqué 1 » dans tout ce qui part vers une IA en ligne, depuis tous les projets. Les personnes qui ouvrent ce projet voient cette liste. Un son envoyé à la transcription en ligne n’est pas masqué.
          </p>
          {rules.words.length > 0 ? (
            <ul className="project-ai-words" aria-labelledby="project-ai-words-title">
              {rules.words.map((w) => (
                <li key={w}>
                  <span>{w}</span>
                  {rules.locked === null && (
                    <Button size="sm" disabled={fixed} aria-label={`Retirer « ${w} »`} onClick={() => void save({ words: rules.words.filter((x) => x !== w) }, 'Mot retiré')}>
                      Retirer
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted">Aucun mot dans la liste.</p>
          )}
          {rules.locked === null && (
            <form
              className="project-ai-add"
              onSubmit={(e) => {
                e.preventDefault();
                void add();
              }}
            >
              <FormField label="Mot ou expression à masquer" htmlFor="project-ai-word">
                <input id="project-ai-word" value={word} maxLength={RULE_WORD_CHARS} autoComplete="off" onChange={(e) => setWord(e.target.value)} />
              </FormField>
              <Button type="submit" disabled={fixed || !word.trim()}>
                Ajouter
              </Button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
