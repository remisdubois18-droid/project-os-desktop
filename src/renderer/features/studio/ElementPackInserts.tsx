/**
 * « Insérer depuis un pack d'éléments » dans le brouillon de méthode du Studio (emplacements `studioInserts`,
 * contrat `StudioDraftContext`) : le brouillon complet modifié est calculé par `src/core/packs/insert.ts` (aides du
 * Studio en lecture seule, validation par `validateMethodDefinition`) puis transmis à `apply` ; le Studio l'applique
 * comme une modification ordinaire (rien n'est enregistré avant « Enregistrer le brouillon »). Copie librement
 * modifiable ; rien d'existant n'est effacé ni imposé : les écarts sont expliqués avant l'application.
 */
import { useMemo, useState } from 'react';
import type { PackDetail } from '../../../core/contracts/api/packs';
import { CATEGORY_LABELS } from '../../../core/domain/conditions';
import { compareWorkflow, completeWorkflow, insertForm, insertWorkflow, type InsertResult } from '../../../core/packs/insert';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { Button, ErrorBanner } from '../../components/ui';
import type { StudioDraftContext } from '../types';
import { TemplateRefs } from './ElementPacksPage';

function usePacks() {
  return useQuery(() => call('packs.list'), [], exceptProjectContent);
}

function PackPicker({ id, value, onChange, filter }: { id: string; value: string; onChange: (v: string) => void; filter: (p: { counts: PackDetail['counts'] }) => boolean }) {
  const packs = usePacks();
  const list = (packs.data ?? []).filter(filter);
  if (packs.data && list.length === 0) return <p className="muted small">Aucun ensemble d’éléments réutilisables adapté dans la bibliothèque de l’Espace de travail (bouton « Éléments réutilisables » de la page « Méthodes »).</p>;
  return (
    <div className="studio-label">
      <label htmlFor={id}>Ensemble d’éléments réutilisables</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">— choisir —</option>
        {list.map((p) => (
          <option key={`${p.key}@${p.version}`} value={`${p.key}@${p.version}`}>
            {p.name} v{p.version}
          </option>
        ))}
      </select>
    </div>
  );
}

function usePack(value: string) {
  const [key, version] = value ? value.split('@') : ['', ''];
  const detail = useQuery(() => (key ? call('packs.get', { key, version: version! }) : Promise.resolve(null)), [key, version], exceptProjectContent);
  const refs = useQuery(() => (key ? call('packs.resolveTemplates', { key, version: version! }) : Promise.resolve([])), [key, version], exceptProjectContent);
  return { detail: detail.data ?? null, error: detail.error, refs: refs.data, refsFailed: refs.failed };
}

function ResultView({ result, onApply, label }: { result: InsertResult | null; onApply: () => void; label: string }) {
  if (!result) return null;
  return (
    <div className="packs-result" role="status" aria-live="polite">
      {result.notes.length > 0 && (
        <ul className="small" aria-label="Ce que fera l’insertion">
          {result.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
      {result.definition ? (
        <Button variant="primary" onClick={onApply}>
          {label}
        </Button>
      ) : (
        <div className="banner banner-error" role="alert">
          <strong>Insertion impossible : le brouillon deviendrait invalide.</strong>
          <ul>
            {result.issues.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Onglet « Types d'objets » : insérer un formulaire du pack dans un type existant. */
export function FormInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [formKey, setFormKey] = useState('');
  const [typeKey, setTypeKey] = useState('');
  const { detail, error, refs, refsFailed } = usePack(open ? value : '');
  const element = detail?.content.forms.find((f) => f.key === formKey) ?? detail?.content.forms[0];
  const target = typeKey || draft.objectTypes[0]?.key || '';
  const result = useMemo(() => (element && target ? insertForm(draft, element, target) : null), [draft, element, target]);
  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Insérer un formulaire depuis un ensemble d’éléments réutilisables</summary>
      {open && (
        <div className="studio-panel">
          <ErrorBanner error={error} />
          <div className="studio-grid">
            <PackPicker id="packs-insert-form-pack" value={value} onChange={(v) => { setValue(v); setFormKey(''); }} filter={(p) => p.counts.forms > 0} />
            {detail && (
              <div className="studio-label">
                <label htmlFor="packs-insert-form">Formulaire de l’ensemble</label>
                <select id="packs-insert-form" value={element?.key ?? ''} onChange={(e) => setFormKey(e.target.value)}>
                  {detail.content.forms.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {detail && (
              <div className="studio-label">
                <label htmlFor="packs-insert-form-type">Type d’élément qui le reçoit</label>
                <select id="packs-insert-form-type" value={target} onChange={(e) => setTypeKey(e.target.value)}>
                  {draft.objectTypes.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {detail && draft.objectTypes.length === 0 && <p className="muted">Ajoutez d’abord un type d’élément.</p>}
          {detail && detail.content.templates.length > 0 && (
            <>
              <div className="studio-subtitle">Modèles documentaires référencés par l’ensemble</div>
              <TemplateRefs resolutions={refs} failed={refsFailed} />
            </>
          )}
          <ResultView result={result} label="Insérer le formulaire dans le brouillon" onApply={() => result?.definition && (apply(result.definition), setOpen(false))} />
        </div>
      )}
    </details>
  );
}

/** Onglet « Workflows » : insérer un workflow comme nouveau, ou compléter un workflow existant (ajouts choisis). */
export function WorkflowInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [wfKey, setWfKey] = useState('');
  const [mode, setMode] = useState<'new' | 'complete'>('new');
  const [label, setLabel] = useState('');
  const [typeKey, setTypeKey] = useState('');
  const [targetWf, setTargetWf] = useState('');
  const [states, setStates] = useState<string[]>([]);
  const [transitions, setTransitions] = useState<string[]>([]);
  const { detail, error, refs, refsFailed } = usePack(open ? value : '');
  const element = detail?.content.workflows.find((w) => w.workflow.key === wfKey) ?? detail?.content.workflows[0];
  const freeTypes = draft.objectTypes.filter((t) => !t.workflow);
  const targetKey = targetWf || draft.workflows[0]?.key || '';
  const target = draft.workflows.find((w) => w.key === targetKey);
  const cmp = useMemo(() => (element && target ? compareWorkflow(target, element) : null), [element, target]);
  const result = useMemo((): InsertResult | null => {
    if (!element) return null;
    if (mode === 'new') return insertWorkflow(draft, element, { label: label.trim() || element.workflow.label, typeKey: typeKey || undefined });
    return target ? completeWorkflow(draft, target.key, element, { states, transitions }) : null;
  }, [draft, element, mode, label, typeKey, target, states, transitions]);
  const toggle = (list: string[], set: (v: string[]) => void, k: string) => set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  const reset = () => {
    setStates([]);
    setTransitions([]);
  };
  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Insérer des statuts depuis un ensemble d’éléments réutilisables</summary>
      {open && (
        <div className="studio-panel">
          <ErrorBanner error={error} />
          <div className="studio-grid">
            <PackPicker id="packs-insert-wf-pack" value={value} onChange={(v) => { setValue(v); setWfKey(''); reset(); }} filter={(p) => p.counts.workflows > 0} />
            {detail && (
              <div className="studio-label">
                <label htmlFor="packs-insert-wf">Statuts de l’ensemble</label>
                <select id="packs-insert-wf" value={element?.workflow.key ?? ''} onChange={(e) => { setWfKey(e.target.value); reset(); }}>
                  {detail.content.workflows.map((w) => (
                    <option key={w.workflow.key} value={w.workflow.key}>
                      {w.workflow.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {element && (
            <>
              <fieldset className="studio-radios">
                <legend>Utilisation</legend>
                <label className="checkbox">
                  <input type="radio" name="packs-insert-wf-mode" checked={mode === 'new'} onChange={() => setMode('new')} />
                  Nouveaux statuts (copie)
                </label>
                <label className="checkbox">
                  <input type="radio" name="packs-insert-wf-mode" disabled={draft.workflows.length === 0} checked={mode === 'complete'} onChange={() => setMode('complete')} />
                  Compléter des statuts existants (ajouts choisis, rien n’est retiré ni modifié)
                </label>
              </fieldset>
              {mode === 'new' ? (
                <div className="studio-grid">
                  <div className="studio-label">
                    <label htmlFor="packs-insert-wf-label">Libellé des nouveaux statuts</label>
                    <input id="packs-insert-wf-label" value={label} placeholder={element.workflow.label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
                  </div>
                  <div className="studio-label">
                    <label htmlFor="packs-insert-wf-type">Attribuer au type (sans statuts)</label>
                    <select id="packs-insert-wf-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
                      <option value="">Aucun pour l’instant</option>
                      {freeTypes.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <>
                  <div className="studio-label">
                    <label htmlFor="packs-insert-wf-target">Statuts à compléter</label>
                    <select id="packs-insert-wf-target" value={targetKey} onChange={(e) => { setTargetWf(e.target.value); reset(); }}>
                      {draft.workflows.map((w) => (
                        <option key={w.key} value={w.key}>
                          {w.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {cmp && (
                    <div className="packs-compare-box" aria-label="Comparaison avec les statuts du brouillon">
                      {cmp.missingStates.length + cmp.missingTransitions.length === 0 && <p className="muted small">Aucun statut ni transition à ajouter.</p>}
                      {cmp.missingStates.map((s) => (
                        <label key={s.key} className="checkbox">
                          <input type="checkbox" checked={states.includes(s.key)} onChange={() => toggle(states, setStates, s.key)} />
                          Ajouter le statut {s.label}
                        </label>
                      ))}
                      {cmp.missingTransitions.map((t) => (
                        <label key={t.id} className="checkbox">
                          <input type="checkbox" checked={transitions.includes(t.id)} onChange={() => toggle(transitions, setTransitions, t.id)} />
                          Ajouter la transition {t.description}
                        </label>
                      ))}
                      {cmp.differingStates.map((d) => (
                        <p key={d.key} className="small muted">
                          Statut « {d.target.label} » : dans l’ensemble « {d.pack.label} » ({CATEGORY_LABELS[d.pack.category]}) — conservé tel quel dans le brouillon.
                        </p>
                      ))}
                      {cmp.targetIsFree && <p className="small muted">Ces statuts sont libres : des transitions déclarées les restreindraient, elles ne sont pas proposées.</p>}
                    </div>
                  )}
                </>
              )}
            </>
          )}
          {detail && detail.content.templates.length > 0 && (
            <>
              <div className="studio-subtitle">Modèles documentaires référencés par l’ensemble</div>
              <TemplateRefs resolutions={refs} failed={refsFailed} />
            </>
          )}
          <ResultView
            result={result}
            label={mode === 'new' ? 'Insérer les statuts dans le brouillon' : 'Appliquer les ajouts choisis'}
            onApply={() => {
              if (result?.definition) {
                apply(result.definition);
                reset();
                setOpen(false);
              }
            }}
          />
        </div>
      )}
    </details>
  );
}
