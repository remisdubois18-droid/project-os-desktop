/**
 * Emplacement du module RAID dans le brouillon de méthode du Studio (`studioInserts`, onglet « Types d'objets ») :
 * réglage du bloc `modules.raid` (types de problème) et ajout, sur demande, de l'exemple « Problème » (à valider).
 * Le brouillon complet modifié est transmis à `apply` : rien n'est enregistré avant « Enregistrer ».
 */
import { useState } from 'react';
import { setProblemType, raidBlockOf, validateRaidConfig, withProblemExample } from '../../../core/raid';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

export function RaidStudioInsert({ draft, apply }: StudioDraftContext) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const [done, setDone] = useState<string[] | null>(null);
  const block = raidBlockOf(draft);
  const present = draft.modules?.raid !== undefined;
  const issues = present ? validateRaidConfig(draft.modules!.raid, draft).issues : [];
  const problemKeys = new Set((block.problems ?? []).map((p) => p.typeKey));
  const candidates = draft.objectTypes.filter((t) => !t.traits.includes('risk') && !t.traits.includes('decision'));

  const addExample = () => {
    const r = withProblemExample(draft);
    setRefusal(r.refusal);
    setDone(r.definition ? r.additions : null);
    if (r.definition) apply(r.definition);
  };

  return (
    <section className="raid-studio" aria-labelledby="raid-studio-title" data-raid="studio">
      <h3 id="raid-studio-title">Module RAID : risques, actions, problèmes, décisions</h3>
      <p className="small muted">
        Réglages du bloc « modules.raid ». Sans bloc, l’onglet « RAID » d’un projet montre les risques, les décisions et les actions, sans section
        « Problèmes ».
      </p>
      <fieldset className="raid-studio-problems">
        <legend>Types de problème</legend>
        {candidates.length === 0 ? (
          <p className="small muted">Aucun type ne peut être un problème (un type de risque ou de décision ne le peut pas).</p>
        ) : (
          candidates.map((t) => (
            <label key={t.key} className="raid-check">
              <input type="checkbox" checked={problemKeys.has(t.key)} onChange={(e) => apply(setProblemType(draft, t.key, e.target.checked))} /> {t.label}
            </label>
          ))
        )}
      </fieldset>
      <div className="raid-studio-example">
        <Button onClick={addExample}>Ajouter un registre des problèmes (exemple à valider)</Button>
        {refusal && (
          <p className="banner banner-error" role="alert">
            {refusal}
          </p>
        )}
        {done && (
          <p className="small" role="status">
            Ajouté au brouillon : {done.join(', ')}. Rien n’est enregistré avant « Enregistrer ».
          </p>
        )}
      </div>
      {issues.length > 0 && (
        <div className="banner banner-warning" role="status" data-raid="studio-anomalies">
          <strong>Bloc « modules.raid » à corriger avant la publication :</strong>
          <ul>
            {issues.map((i, k) => (
              <li key={k}>
                <code>{i.path}</code> : {i.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
