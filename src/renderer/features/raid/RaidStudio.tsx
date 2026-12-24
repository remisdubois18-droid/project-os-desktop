/**
 * Emplacement du module RAID dans le brouillon de méthode du Studio (`studioInserts`, onglet « Types d'objets ») :
 * réglage du bloc `modules.raid` (types de problème et d'hypothèse) et ajout, sur demande, des exemples « Problème » et
 * « Hypothèse » (audit US-035).
 * Le brouillon complet modifié est transmis à `apply` : rien n'est enregistré avant « Enregistrer ».
 */
import { useState } from 'react';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { checkedDraft, newRiskReview, raidBlockOf, setAssumptionType, setDecisionField, setDecisionReason, setProblemType, setRiskReview, validateRaidConfig, withAssumptionExample, withProblemExample, type ProblemExampleResult, type RaidRiskReviewConfig } from '../../../core/raid';
import { findWorkflow } from '../../../core/domain/method-model';
import { resolveRisksConfig } from '../../../core/risks/config';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

export function RaidStudioInsert({ draft, apply: applyToStudio }: StudioDraftContext) {
  const [refusal, setRefusal] = useState<string | null>(null);
  // Tout brouillon modifié est vérifié avant d'être transmis : invalide, il est refusé avec la raison et rien n'est appliqué.
  const apply = checkedApply(applyToStudio, setRefusal);
  const [done, setDone] = useState<string[] | null>(null);
  const block = raidBlockOf(draft);
  const present = draft.modules?.raid !== undefined;
  const issues = present ? validateRaidConfig(draft.modules!.raid, draft).issues : [];
  const problemKeys = new Set((block.problems ?? []).map((p) => p.typeKey));
  const assumptions = block.assumptions ?? [];
  const assumptionKeys = new Set(assumptions.map((a) => a.typeKey));
  const candidates = draft.objectTypes.filter((t) => !t.traits.includes('risk') && !t.traits.includes('decision'));
  // Un type est soit problème, soit hypothèse : chaque liste écarte les types déjà cochés dans l'autre.
  const problemCandidates = candidates.filter((t) => !assumptionKeys.has(t.key));
  const assumptionCandidates = candidates.filter((t) => !t.traits.includes('action') && !problemKeys.has(t.key));

  const addExample = (add: (d: MethodDefinition) => ProblemExampleResult) => {
    const r = add(draft);
    setRefusal(r.refusal);
    setDone(r.definition ? r.additions : null);
    if (r.definition) applyToStudio(r.definition); // déjà jugé par `withProblemExample`
  };

  return (
    <section className="raid-studio" aria-labelledby="raid-studio-title" data-raid="studio">
      <h3 id="raid-studio-title">Module RAID : risques, hypothèses, problèmes, dépendances, décisions, actions</h3>
      <p className="small muted">
        Réglages du bloc « modules.raid ». Sans bloc, la rubrique « RAID » d’un projet montre les risques, les dépendances, les décisions et les actions, sans
        sections « Hypothèses » ni « Problèmes ».
      </p>
      <fieldset className="raid-studio-problems">
        <legend>Types de problème</legend>
        {problemCandidates.length === 0 ? (
          <p className="small muted">Aucun type ne peut être un problème (un type de risque, de décision ou d’hypothèse ne le peut pas).</p>
        ) : (
          problemCandidates.map((t) => (
            <label key={t.key} className="raid-check">
              <input type="checkbox" checked={problemKeys.has(t.key)} onChange={(e) => apply(setProblemType(draft, t.key, e.target.checked))} /> {t.label}
            </label>
          ))
        )}
      </fieldset>
      <fieldset className="raid-studio-assumptions">
        <legend>Types d’hypothèse</legend>
        {assumptionCandidates.length === 0 ? (
          <p className="small muted">Aucun type ne peut être une hypothèse (un type de risque, de décision, d’action ou de problème ne le peut pas).</p>
        ) : (
          assumptionCandidates.map((t) => {
            const cfg = assumptions.find((a) => a.typeKey === t.key);
            const states = findWorkflow(draft, t.key)?.states ?? [];
            return (
              <div key={t.key} className="raid-review-type">
                <label className="raid-check">
                  <input type="checkbox" checked={!!cfg} onChange={(e) => apply(setAssumptionType(draft, t.key, e.target.checked, cfg?.invalidState))} /> {t.label}
                </label>
                {cfg && states.length > 0 && (
                  <span className="raid-field">
                    <label htmlFor={`raid-invalid-${t.key}`}>Statut « invalidée » (propose « Transformer en risque »)</label>{' '}
                    <select id={`raid-invalid-${t.key}`} value={cfg.invalidState ?? ''} onChange={(e) => apply(setAssumptionType(draft, t.key, true, e.target.value || undefined))}>
                      <option value="">— tous les statuts —</option>
                      {states.map((st) => (
                        <option key={st.key} value={st.key}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </span>
                )}
              </div>
            );
          })
        )}
      </fieldset>
      <RiskReviewSettings draft={draft} apply={apply} />
      <DecisionSettings draft={draft} apply={apply} />
      <div className="raid-studio-example">
        <Button onClick={() => addExample(withProblemExample)}>Ajouter un registre des problèmes (exemple à valider)</Button>{' '}
        <Button onClick={() => addExample(withAssumptionExample)}>Ajouter un registre des hypothèses (exemple)</Button>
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

function checkedApply(apply: (next: MethodDefinition) => void, refuse: (message: string | null) => void): (next: MethodDefinition) => void {
  return (next) => {
    const c = checkedDraft(next);
    refuse(c.ok ? null : c.message);
    if (c.ok) apply(next);
  };
}

function FieldSelect({ id, label, value, fields, optional, onChange }: { id: string; label: string; value: string | undefined; fields: FieldDef[]; optional: boolean; onChange: (v: string) => void }) {
  return (
    <span className="raid-field">
      <label htmlFor={id}>{label}</label>{' '}
      <select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        {optional && <option value="">— aucun —</option>}
        {!optional && !value && <option value="">— choisir —</option>}
        {fields.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
      </select>
    </span>
  );
}

/** Revue des risques : par type de risque configuré dans `modules.risks`, champs de la revue et du résiduel. */
function RiskReviewSettings({ draft, apply }: { draft: MethodDefinition; apply: (next: MethodDefinition) => void }) {
  const types = (resolveRisksConfig(draft).config?.types ?? []).map((c) => draft.objectTypes.find((t) => t.key === c.typeKey)).filter((t) => !!t);
  const reviews = raidBlockOf(draft).riskReviews ?? [];
  return (
    <fieldset className="raid-studio-reviews">
      <legend>Revue des risques</legend>
      {types.length === 0 ? (
        <p className="small muted">Réglez d’abord le module Risques (bloc « modules.risks » valide) : la revue porte sur ses types de risque.</p>
      ) : (
        types.map((t) => {
          const cfg = reviews.find((r) => r.typeKey === t.key);
          const set = (patch: Partial<RaidRiskReviewConfig>) => apply(setRiskReview(draft, t.key, { ...cfg!, ...patch }));
          const dates = t.fields.filter((f) => f.type === 'date');
          const enums = t.fields.filter((f) => f.type === 'enum');
          return (
            <div key={t.key} className="raid-review-type">
              <label className="raid-check">
                <input type="checkbox" checked={!!cfg} onChange={(e) => apply(setRiskReview(draft, t.key, e.target.checked ? newRiskReview(draft, t.key) : undefined))} /> Revue des
                « {t.pluralLabel} »
              </label>
              {cfg && (
                <div className="raid-review-fields">
                  <FieldSelect id={`raid-next-${t.key}`} label="Prochaine revue" value={cfg.nextReviewField} fields={dates} optional={false} onChange={(v) => set({ nextReviewField: v })} />
                  <FieldSelect id={`raid-last-${t.key}`} label="Dernière revue" value={cfg.lastReviewField} fields={dates} optional onChange={(v) => set({ lastReviewField: v || undefined })} />
                  <FieldSelect id={`raid-rp-${t.key}`} label="Probabilité après traitement" value={cfg.residualProbabilityField} fields={enums} optional onChange={(v) => set({ residualProbabilityField: v || undefined })} />
                  <FieldSelect id={`raid-ri-${t.key}`} label="Impact après traitement" value={cfg.residualImpactField} fields={enums} optional onChange={(v) => set({ residualImpactField: v || undefined })} />
                  <span className="raid-field">
                    <label htmlFor={`raid-every-${t.key}`}>Écart proposé (jours, modifiable à chaque revue)</label>{' '}
                    <input
                      id={`raid-every-${t.key}`}
                      type="number"
                      min={1}
                      max={3650}
                      value={cfg.reviewEveryDays ?? ''}
                      onChange={(e) => set({ reviewEveryDays: e.target.value === '' ? undefined : Number(e.target.value) })}
                    />
                  </span>
                </div>
              )}
            </div>
          );
        })
      )}
    </fieldset>
  );
}

const DECISION_FIELDS = [
  { key: 'dueField', label: 'À décider avant le', date: true },
  { key: 'reviewField', label: 'À relire le', date: true },
  { key: 'optionsField', label: 'Options étudiées', date: false },
  { key: 'consequencesField', label: 'Conséquences', date: false },
] as const;

/** Décisions : champ texte du « pourquoi », puis champs du suivi (D-572), par type de trait `decision`. */
function DecisionSettings({ draft, apply }: { draft: MethodDefinition; apply: (next: MethodDefinition) => void }) {
  const types = draft.objectTypes.filter((t) => t.traits.includes('decision'));
  const decisions = raidBlockOf(draft).decisions ?? [];
  if (types.length === 0) return null;
  return (
    <fieldset className="raid-studio-decisions">
      <legend>Décisions : raison et suivi</legend>
      {types.map((t) => {
        const cfg = decisions.find((d) => d.typeKey === t.key);
        const texts = t.fields.filter((f) => f.type === 'text' || f.type === 'longtext');
        const dates = t.fields.filter((f) => f.type === 'date');
        return (
          <div key={t.key} className="raid-review-fields">
            <FieldSelect id={`raid-reason-${t.key}`} label={`« Pourquoi » des « ${t.pluralLabel} »`} value={cfg?.reasonField} fields={texts} optional onChange={(v) => apply(setDecisionReason(draft, t.key, v))} />
            {DECISION_FIELDS.map((f) => (
              <FieldSelect key={f.key} id={`raid-${f.key}-${t.key}`} label={f.label} value={f.key === 'dueField' ? (t.roles?.due ?? cfg?.dueField) : cfg?.[f.key]} fields={f.date ? dates : texts} optional onChange={(v) => apply(setDecisionField(draft, t.key, f.key, v))} />
            ))}
          </div>
        );
      })}
    </fieldset>
  );
}
