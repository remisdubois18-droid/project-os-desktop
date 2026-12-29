/**
 * Configuration des modules dans le Studio (demande E-3) : éditeurs guidés des blocs `modules.risks`,
 * `modules.finance` et `modules.meetings`, sans JSON. La validation vient des modules eux-mêmes
 * (`risks.validateConfig`, `finance.validateConfig`, `meetings.validateConfig`) et s'affiche avec des chemins
 * cliquables. Absence de bloc = module non configuré ; « Partir de l'exemple recommandé » reprend les exemples
 * fournis par les modules (à valider par un humain). Un bloc de forme inattendue est conservé tel quel.
 */
import { WordHelp } from '../../components/word-help';
import { useState, type FormEvent, type ReactNode } from 'react';
import { WORKLOAD_PERIODS, type BudgetConfig, type BudgetTransferConfig, type BudgetTypeConfig, type FinanceConfig, type WorkloadTypeConfig } from '../../../core/contracts/api/finance';
import { MINUTES_SECTION_KINDS, type MeetingsConfig, type MeetingTypeConfig, type MinutesSectionConfig, type MinutesSectionKind } from '../../../core/contracts/api/meetings';
import type { RiskLevelConfig, RisksConfig, RiskTypeConfig } from '../../../core/contracts/api/risks';
import type { Issue } from '../../../core/contracts/errors';
import { STARTER_MODULE_ID, type FieldDef, type FieldType, type MethodDefinition } from '../../../core/contracts/method';
import { canonicalJson } from '../../../core/domain/canonical';
import { MINUTES_KIND_LABELS } from '../../../core/meetings/config';
import { move } from '../../../core/studio/editing';
import { linkChoices } from '../../../core/studio/link-choices';
import {
  fieldsOfType,
  MODULE_LABELS,
  moduleBlock,
  newBudgetPart,
  newBudgetTypeConfig,
  newMeetingType,
  newMinutesSection,
  newRiskLevel,
  newRisksBlock,
  newRiskTypeConfig,
  newWorkloadPart,
  newWorkloadTypeConfig,
  recommendedAdditions,
  setModuleBlock,
  startFromRecommended,
  withOptional,
  type EditableModule,
} from '../../../core/studio/module-blocks';
import { useRowSort } from '../../components/sort/use-sort-drag';
import { plural } from '../../components/text';
import { Badge, Button } from '../../components/ui';
import { Fold } from './Fold';
import { fid } from './paths';
import { StarterItemsEditor } from './StarterItemsEditor';
import { askConfirm } from '../../components/confirm-dialog';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const PERIOD_LABELS: Record<(typeof WORKLOAD_PERIODS)[number], string> = { week: 'Semaine', month: 'Mois' };

function FieldSelect({
  id,
  label,
  value,
  fields,
  optional,
  hint,
  onChange,
}: {
  id: string;
  label: string;
  value: string | undefined;
  fields: FieldDef[];
  optional?: string;
  hint?: string;
  onChange: (key: string | undefined) => void;
}) {
  const current = value ?? '';
  return (
    <div className="studio-label">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={current} onChange={(e) => onChange(e.target.value || undefined)} aria-describedby={hint ? `${id}-hint` : undefined}>
        {(optional !== undefined || !current) && <option value="">{optional ?? '— choisir —'}</option>}
        {current && !fields.some((f) => f.key === current) && <option value={current}>{current} (absent ou incompatible)</option>}
        {fields.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
      </select>
      {hint && (
        <span className="hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
    </div>
  );
}

function TypeSelect({ id, label, value, def, trait, onChange }: { id: string; label: string; value: string; def: MethodDefinition; trait?: string; onChange: (key: string) => void }) {
  return (
    <div className="studio-label">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {!def.objectTypes.some((t) => t.key === value) && <option value={value}>{value || '— choisir —'} (inconnu)</option>}
        {def.objectTypes.map((t) => (
          <option key={t.key} value={t.key}>
            {t.label}
            {trait && !t.traits.includes(trait as never) ? ' (usage manquant)' : ''}
          </option>
        ))}
      </select>
    </div>
  );
}

function ModuleIssues({ issues, onNavigate }: { issues: Issue[]; onNavigate: (path: string | undefined) => void }) {
  if (issues.length === 0) return <p className="studio-ok small">Configuration valide.</p>;
  return (
    <div className="banner banner-error" role="alert">
      <strong>{plural(issues.length, 'problème de configuration', 'problèmes de configuration')} :</strong>
      <ul className="studio-issues">
        {issues.map((i, n) => (
          <li key={n}>
            <button type="button" className="link-button" onClick={() => onNavigate(i.path)}>
              {i.message}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cadre commun : état du module, exemple recommandé, retrait de la configuration. */
function ModuleCard({
  id,
  def,
  issues,
  absentText,
  minimal,
  onChange,
  onNavigate,
  children,
}: {
  id: EditableModule;
  def: MethodDefinition;
  issues: Issue[];
  absentText: string;
  minimal?: { label: string; block: unknown } | null;
  onChange: (def: MethodDefinition) => void;
  onNavigate: (path: string | undefined) => void;
  children: ReactNode;
}) {
  const block = moduleBlock(def, id);
  const additions = block === undefined ? recommendedAdditions(def, id) : [];
  // Le bloc est-il encore l'exemple recommandé, tel quel ? Il reste alors à confirmer par un humain.
  const example = moduleBlock(startFromRecommended(setModuleBlock(def, id, undefined), id), id);
  const isExample = block !== undefined && canonicalJson(block) === canonicalJson(example);
  return (
    <section className="studio-card studio-module" id={fid('modules', id)} aria-label={`Module ${MODULE_LABELS[id]}`}>
      <h3>
        {MODULE_LABELS[id]}{' '}
        {block === undefined ? <Badge tone="neutral">Non configuré</Badge> : issues.length > 0 ? <Badge tone="warning">Configuration invalide</Badge> : <Badge tone="success">Configuré</Badge>}
      </h3>
      {block === undefined ? (
        <>
          <p className="muted">{absentText}</p>
          <div className="studio-row">
            <Button onClick={() => onChange(startFromRecommended(def, id))}>Partir de l’exemple recommandé</Button>
            {minimal && <Button onClick={() => onChange(setModuleBlock(def, id, minimal.block))}>{minimal.label}</Button>}
          </div>
          <p className="hint small">
            L’exemple recommandé est générique et modifiable (échelles, seuils et catégories à valider par vos soins).
            {additions.length > 0 ? ` Il ajoutera aussi : ${additions.join(', ')}.` : ' Il s’appuie sur les éléments déjà présents dans la méthode.'}
          </p>
        </>
      ) : (
        <>
          <ModuleIssues issues={issues} onNavigate={onNavigate} />
          {isExample && (
            <p className="banner banner-warning" role="note">
              Valeurs d’exemple non validées : échelles, seuils, catégories, unités et cycles proviennent de l’exemple générique du module. Faites-les
              confirmer ou adapter par un responsable métier avant de publier.
            </p>
          )}
          {/* V-18 : les réglages d'un module configuré se déplient ; ses problèmes et ses valeurs à confirmer restent au-dessus. */}
          <Fold title={`Réglages du module ${MODULE_LABELS[id]}`} alerts={issues.length}>
            {children}
          </Fold>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              void askConfirm({ title: 'Retirer la configuration du module ?', message: `Retirer la configuration du module ${MODULE_LABELS[id]} ? Le module ne sera plus configuré pour cette méthode.`, confirmLabel: 'Retirer la configuration', cancelLabel: 'Garder la configuration' }).then((yes) => {
                if (yes) onChange(setModuleBlock(def, id, undefined));
              });
            }}
          >
            Retirer la configuration
          </Button>
        </>
      )}
    </section>
  );
}

function Unrecognized() {
  return (
    <p className="banner banner-warning">
      Ce réglage ne peut pas être lu ici : il est gardé tel quel. Retirez-le pour repartir de l’exemple.
    </p>
  );
}

/* ---------------------------------------------------------------------------- Risques */

/** D-570 : opportunités, famille, chance chiffrée, coûts et délai d'un type de risque ; repliés, tous facultatifs. */
function RiskMoneyFields({ def, cfg, base, onChange }: { def: MethodDefinition; cfg: RiskTypeConfig; base: readonly (string | number)[]; onChange: (cfg: RiskTypeConfig) => void }) {
  const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
  const options = (key: string | undefined) => type?.fields.find((x) => x.key === key)?.options ?? [];
  const f = (types: FieldType[]) => fieldsOfType(def, cfg.typeKey, types);
  const id = (k: string) => fid(...base, k);
  const known = options(cfg.probabilityField);
  // Une chance réglée pour une option qui n'existe plus reste montrée, pour pouvoir être vidée.
  const probabilities = [...known, ...Object.keys(cfg.probabilityPercents ?? {}).filter((k) => !known.some((o) => o.key === k)).map((key) => ({ key, label: `${key} (option absente)` }))];
  const setPercent = (key: string, raw: string) => {
    const next = { ...(cfg.probabilityPercents ?? {}) };
    const n = Number(raw.replace(',', '.'));
    if (raw.trim() === '' || !Number.isFinite(n)) delete next[key];
    else next[key] = n;
    onChange(withOptional(cfg, 'probabilityPercents', Object.keys(next).length > 0 ? next : undefined));
  };
  const numbers = [
    ['costField', 'Coût s’il arrive'],
    ['delayField', 'Jours de retard s’il arrive'],
    ['treatmentCostField', 'Coût du traitement'],
    ['residualCostField', 'Coût après traitement'],
  ] as const;
  return (
    <details className="studio-more" id={id('money')}>
      <summary>Opportunités, coût probable et réserve</summary>
      <div className="studio-grid">
        <FieldSelect
          id={id('natureField')}
          label="Menace ou opportunité (liste)"
          value={cfg.natureField}
          fields={f(['enum'])}
          optional="(menaces seulement)"
          onChange={(k) => onChange(withOptional(withOptional(cfg, 'natureField', k), 'opportunityOption', k ? options(k).at(-1)?.key : undefined))}
        />
        {cfg.natureField && (
          <div className="studio-label">
            <label htmlFor={id('opportunityOption')}>Option « opportunité »</label>
            <select id={id('opportunityOption')} value={cfg.opportunityOption ?? ''} onChange={(e) => onChange(withOptional(cfg, 'opportunityOption', e.target.value || undefined))}>
              <option value="">— choisir —</option>
              {options(cfg.natureField).map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <FieldSelect id={id('categoryField')} label="Famille (liste)" value={cfg.categoryField} fields={f(['enum'])} optional="(aucune)" onChange={(k) => onChange(withOptional(cfg, 'categoryField', k))} />
        <FieldSelect id={id('proximityField')} label="Date probable" value={cfg.proximityField} fields={f(['date'])} optional="(aucune)" onChange={(k) => onChange(withOptional(cfg, 'proximityField', k))} />
        {numbers.map(([key, label]) => (
          <FieldSelect key={key} id={id(key)} label={label} value={cfg[key]} fields={f(['number'])} optional="(non suivi)" onChange={(k) => onChange(withOptional(cfg, key, k))} />
        ))}
        {probabilities.map((o) => (
          <div key={o.key} className="studio-label">
            <label htmlFor={id(`percent-${o.key}`)}>Chance de « {o.label} » (%)</label>
            <input id={id(`percent-${o.key}`)} type="number" min={0} max={100} value={cfg.probabilityPercents?.[o.key] ?? ''} onChange={(e) => setPercent(o.key, e.target.value)} />
          </div>
        ))}
      </div>
    </details>
  );
}

function RisksEditor({ def, block, onBlock }: { def: MethodDefinition; block: RisksConfig; onBlock: (b: RisksConfig) => void }) {
  const [levelLabel, setLevelLabel] = useState('');
  const base = ['modules', 'risks'] as const;
  const setType = (i: number, cfg: RiskTypeConfig) => onBlock({ ...block, types: block.types.map((t, j) => (j === i ? cfg : t)) });
  const setLevel = (i: number, l: RiskLevelConfig) => onBlock({ ...block, levels: block.levels.map((x, j) => (j === i ? l : x)) });
  const levelSort = useRowSort({ items: block.levels, keyOf: (_l, i) => String(i), labelOf: (l) => l.label, onOrder: (levels) => onBlock({ ...block, levels }) });
  const candidates = def.objectTypes.filter((t) => t.traits.includes('risk') && !block.types.some((c) => c.typeKey === t.key));
  const addLevel = (e: FormEvent) => {
    e.preventDefault();
    if (!levelLabel.trim()) return;
    onBlock({ ...block, levels: [...block.levels, newRiskLevel(block.levels, levelLabel)] });
    setLevelLabel('');
  };
  const f = (typeKey: string, types: FieldType[]) => fieldsOfType(def, typeKey, types);
  return (
    <>
      <div className="studio-subtitle">Types de risque</div>
      {block.types.map((cfg, i) => {
        const tb = [...base, 'types', i] as const;
        const typeFields = def.objectTypes.find((t) => t.key === cfg.typeKey)?.fields ?? [];
        const treatments = cfg.treatmentFields ?? [];
        return (
          <fieldset key={i} className="studio-card" id={fid(...tb)}>
            <legend>Type de risque {def.objectTypes.find((t) => t.key === cfg.typeKey)?.label ?? cfg.typeKey}</legend>
            {block.types.length > 1 && (
              <div className="studio-card-actions">
                <Button size="sm" variant="danger" onClick={() => onBlock({ ...block, types: block.types.filter((_, j) => j !== i) })}>
                  Retirer ce type
                </Button>
              </div>
            )}
            <div className="studio-grid">
              <TypeSelect id={fid(...tb, 'typeKey')} label="Type d’élément" value={cfg.typeKey} def={def} trait="risk" onChange={(k) => setType(i, newRiskTypeConfig(def, k))} />
              <FieldSelect id={fid(...tb, 'probabilityField')} label="Probabilité (liste)" value={cfg.probabilityField} fields={f(cfg.typeKey, ['enum'])} onChange={(k) => setType(i, { ...cfg, probabilityField: k ?? '' })} />
              <FieldSelect id={fid(...tb, 'impactField')} label="Impact (liste)" value={cfg.impactField} fields={f(cfg.typeKey, ['enum'])} onChange={(k) => setType(i, { ...cfg, impactField: k ?? '' })} />
              <FieldSelect
                id={fid(...tb, 'scoreField')}
                label="Criticité (nombre)"
                value={cfg.scoreField}
                fields={f(cfg.typeKey, ['number'])}
                optional="(non affichée)"
                onChange={(k) => setType(i, withOptional(cfg, 'scoreField', k))}
              />
              <FieldSelect
                id={fid(...tb, 'ownerField')}
                label="Propriétaire"
                value={cfg.ownerField}
                fields={f(cfg.typeKey, ['person', 'text'])}
                optional="(aucun)"
                onChange={(k) => setType(i, withOptional(cfg, 'ownerField', k))}
              />
            </div>
            <RiskMoneyFields def={def} cfg={cfg} base={tb} onChange={(c) => setType(i, c)} />
            <fieldset className="studio-radios" id={fid(...tb, 'treatmentFields')}>
              <legend>Champs de traitement affichés au registre</legend>
              <div className="checkbox-group">
                {typeFields.map((x) => (
                  <label key={x.key} className="checkbox">
                    <input
                      type="checkbox"
                      checked={treatments.includes(x.key)}
                      onChange={(e) => {
                        const next = e.target.checked ? [...treatments, x.key] : treatments.filter((k) => k !== x.key);
                        setType(i, withOptional(cfg, 'treatmentFields', next.length > 0 ? next : undefined));
                      }}
                    />
                    {x.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </fieldset>
        );
      })}
      {candidates.length > 0 && (
        <Button size="sm" onClick={() => onBlock({ ...block, types: [...block.types, newRiskTypeConfig(def, candidates[0]!.key)] })}>
          Ajouter le type « {candidates[0]!.label} »
        </Button>
      )}
      <div className="studio-subtitle" id={fid(...base, 'levels')}>
        Niveaux de criticité, du plus bas au plus haut
        <WordHelp word="criticite" />
      </div>
      <table aria-label="Niveaux de criticité" className="table studio-table">
        <thead>
          <tr>
            <th scope="col">Libellé</th>
            <th scope="col">À partir de</th>
            <th scope="col">Couleur</th>
            <th scope="col">Ordre</th>
          </tr>
        </thead>
        <tbody {...levelSort.listProps}>
          {block.levels.map((l, i) => {
            const lb = [...base, 'levels', i] as const;
            return (
              <tr key={i} id={fid(...lb)} {...levelSort.rowProps(i)}>
                <td className="studio-table-grip">
                  {levelSort.grip(i, `Ranger le niveau « ${l.label} »`)}
                  <input id={fid(...lb, 'label')} aria-label={`Libellé du niveau ${i + 1}`} value={l.label} maxLength={120} onChange={(e) => setLevel(i, { ...l, label: e.target.value })} />
                </td>
                <td>
                  <input
                    id={fid(...lb, 'min')}
                    aria-label={`Seuil du niveau ${l.label}`}
                    type="number"
                    step="any"
                    value={Number.isFinite(l.min) ? l.min : ''}
                    onChange={(e) => setLevel(i, { ...l, min: Number(e.target.value.replace(',', '.')) })}
                  />
                </td>
                <td>
                  <input id={fid(...lb, 'color')} aria-label={`Couleur du niveau ${l.label}`} value={l.color ?? ''} placeholder="#b91c1c" maxLength={32} onChange={(e) => setLevel(i, withOptional(l, 'color', e.target.value))} />
                </td>
                <td className="studio-row">
                  <Button size="sm" variant="ghost" aria-label={`Monter le niveau ${l.label}`} atEdge={i === 0} onClick={() => onBlock({ ...block, levels: move(block.levels, i, -1) })}>
                    ↑
                  </Button>
                  <Button size="sm" variant="ghost" aria-label={`Descendre le niveau ${l.label}`} atEdge={i === block.levels.length - 1} onClick={() => onBlock({ ...block, levels: move(block.levels, i, 1) })}>
                    ↓
                  </Button>
                  <Button size="sm" variant="danger" aria-label={`Retirer le niveau ${l.label}`} disabled={block.levels.length <= 1} onClick={() => onBlock({ ...block, levels: block.levels.filter((_, j) => j !== i) })}>
                    Retirer
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {levelSort.layer}
      <form className="studio-add" onSubmit={addLevel} aria-label="Ajouter un niveau de criticité">
        <div className="studio-label">
          <label htmlFor={fid(...base, 'new-level')}>Libellé du nouveau niveau</label>
          <input id={fid(...base, 'new-level')} value={levelLabel} maxLength={120} onChange={(e) => setLevelLabel(e.target.value)} />
        </div>
        <Button type="submit" disabled={!levelLabel.trim()}>
          Ajouter le niveau
        </Button>
      </form>
    </>
  );
}

/* ---------------------------------------------------------------------------- Finance */

/** D-571 : type des virements entre lignes et catégories qui sont une réserve. */
function BudgetTransferSettings({ def, budget, onChange }: { def: MethodDefinition; budget: BudgetConfig; onChange: (b: BudgetConfig) => void }) {
  const base = ['modules', 'finance', 'budget'] as const;
  const t = budget.transfers;
  const lineTypes = new Set(budget.types.map((x) => x.typeKey));
  const usable = def.objectTypes.filter((x) => !lineTypes.has(x.key) && fieldsOfType(def, x.key, ['reference']).length >= 2 && fieldsOfType(def, x.key, ['number']).length > 0);
  const start = (typeKey: string): BudgetTransferConfig => {
    const refs = fieldsOfType(def, typeKey, ['reference']);
    return { typeKey, fromField: refs[0]!.key, toField: refs[1]!.key, amountField: fieldsOfType(def, typeKey, ['number'])[0]!.key };
  };
  const categories = budget.types.flatMap((c) => [...(def.objectTypes.find((x) => x.key === c.typeKey)?.fields.find((x) => x.key === c.categoryField)?.options ?? [])]);
  const reserve = budget.reserveCategories ?? [];
  categories.push(...reserve.filter((k) => !categories.some((o) => o.key === k)).map((key) => ({ key, label: `${key} (option absente)` })));
  if (usable.length === 0 && categories.length === 0) return null;
  return (
    <details className="studio-more" id={fid(...base, 'transfers')}>
      <summary>Virements et réserve</summary>
      {usable.length > 0 && (
        <div className="studio-grid">
          <div className="studio-label">
            <label htmlFor={fid(...base, 'transfers', 'typeKey')}>Type des virements</label>
            <select id={fid(...base, 'transfers', 'typeKey')} value={t?.typeKey ?? ''} onChange={(e) => onChange(withOptional(budget, 'transfers', e.target.value ? start(e.target.value) : undefined))}>
              <option value="">(non suivis)</option>
              {usable.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
            </select>
          </div>
          {t &&
            (
              [
                ['fromField', 'Ligne de départ', 'reference'],
                ['toField', 'Ligne d’arrivée', 'reference'],
                ['amountField', 'Montant du virement', 'number'],
              ] as const
            ).map(([key, label, kind]) => (
              <FieldSelect key={key} id={fid(...base, 'transfers', key)} label={label} value={t[key]} fields={fieldsOfType(def, t.typeKey, [kind])} onChange={(k) => k && onChange({ ...budget, transfers: { ...t, [key]: k } })} />
            ))}
        </div>
      )}
      {categories.length > 0 && (
        <fieldset className="studio-radios" id={fid(...base, 'reserveCategories')}>
          <legend>Catégories qui sont une réserve pour imprévus</legend>
          <div className="checkbox-group">
            {categories.map((o) => (
              <label key={o.key} className="checkbox">
                <input
                  type="checkbox"
                  checked={reserve.includes(o.key)}
                  onChange={(e) => {
                    const next = e.target.checked ? [...reserve, o.key] : reserve.filter((k) => k !== o.key);
                    onChange(withOptional(budget, 'reserveCategories', next.length > 0 ? next : undefined));
                  }}
                />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </details>
  );
}

function FinanceEditor({ def, block, onBlock }: { def: MethodDefinition; block: FinanceConfig; onBlock: (b: FinanceConfig | undefined) => void }) {
  const base = ['modules', 'finance'] as const;
  const f = (typeKey: string, types: FieldType[]) => fieldsOfType(def, typeKey, types);
  const setPart = <K extends keyof FinanceConfig>(key: K, value: FinanceConfig[K] | undefined) => {
    const next = withOptional(block, key, value);
    onBlock(next.budget === undefined && next.workload === undefined ? undefined : next);
  };
  const budget = block.budget;
  const workload = block.workload;
  const budgetPart = newBudgetPart(def);
  const workloadPart = newWorkloadPart(def);
  const setBudgetType = (i: number, cfg: BudgetTypeConfig) => budget && setPart('budget', { ...budget, types: budget.types.map((t, j) => (j === i ? cfg : t)) });
  const setWorkloadType = (i: number, cfg: WorkloadTypeConfig) => workload && setPart('workload', { ...workload, types: workload.types.map((t, j) => (j === i ? cfg : t)) });
  const costTypes = def.objectTypes.filter((t) => t.traits.includes('cost') && !(budget?.types ?? []).some((c) => c.typeKey === t.key));
  const loadTypes = def.objectTypes.filter((t) => !(workload?.types ?? []).some((c) => c.typeKey === t.key));
  return (
    <>
      <fieldset className="studio-card" id={fid(...base, 'budget')}>
        <legend>Budget</legend>
        {!budget ? (
          <div className="studio-row">
            <span className="muted">Budget non suivi.</span>
            <Button size="sm" disabled={!budgetPart} onClick={() => budgetPart && setPart('budget', budgetPart)}>
              Suivre le budget
            </Button>
            {!budgetPart && <span className="hint small">Ajoutez d’abord un type portant l’usage « Ligne budgétaire ».</span>}
          </div>
        ) : (
          <>
            {budget.types.map((cfg, i) => {
              const tb = [...base, 'budget', 'types', i] as const;
              return (
                <div key={i} className="studio-grid studio-module-row" id={fid(...tb)}>
                  <TypeSelect id={fid(...tb, 'typeKey')} label="Type des lignes" value={cfg.typeKey} def={def} trait="cost" onChange={(k) => setBudgetType(i, newBudgetTypeConfig(def, k))} />
                  <FieldSelect id={fid(...tb, 'plannedField')} label="Montant prévu" value={cfg.plannedField} fields={f(cfg.typeKey, ['number'])} optional="(non suivi)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'plannedField', k))} />
                  <FieldSelect id={fid(...tb, 'committedField')} label="Montant commandé" value={cfg.committedField} fields={f(cfg.typeKey, ['number'])} optional="(non suivi)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'committedField', k))} />
                  <FieldSelect id={fid(...tb, 'actualField')} label="Montant payé" value={cfg.actualField} fields={f(cfg.typeKey, ['number'])} optional="(non suivi)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'actualField', k))} />
                  <FieldSelect id={fid(...tb, 'categoryField')} label="Catégorie (liste)" value={cfg.categoryField} fields={f(cfg.typeKey, ['enum'])} optional="(aucune)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'categoryField', k))} />
                  {/* BAO-8 : date de la ligne (année de la prévision) et nature (liste), facultatives. */}
                  <FieldSelect id={fid(...tb, 'dateField')} label="Date de la ligne" value={cfg.dateField} fields={f(cfg.typeKey, ['date'])} optional="(date ou échéance du type)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'dateField', k))} />
                  <FieldSelect id={fid(...tb, 'natureField')} label="Nature (liste)" value={cfg.natureField} fields={f(cfg.typeKey, ['enum'])} optional="(aucune)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'natureField', k))} />
                  {/* BAO-8, étape 4 (CH-177) : montant du devis, coût final estimé saisi, coût et cause du dépassement, facultatifs. */}
                  <FieldSelect id={fid(...tb, 'quoteAmountField')} label="Montant du devis" value={cfg.quoteAmountField} fields={f(cfg.typeKey, ['number'])} optional="(non suivi)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'quoteAmountField', k))} />
                  <FieldSelect id={fid(...tb, 'forecastField')} label="Coût final estimé saisi" value={cfg.forecastField} fields={f(cfg.typeKey, ['number'])} optional="(non suivi)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'forecastField', k))} />
                  {/* BAO-8, sous-étape 4c-1 (CH-177) : fin de la ligne (plusieurs années) et répartition prévue « année : montant », facultatives. */}
                  <FieldSelect id={fid(...tb, 'endDateField')} label="Fin de la ligne" value={cfg.endDateField} fields={f(cfg.typeKey, ['date'])} optional="(une seule année)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'endDateField', k))} />
                  <FieldSelect id={fid(...tb, 'plannedSplitField')} label="Répartition prévue" value={cfg.plannedSplitField} fields={f(cfg.typeKey, ['text'])} optional="(aucune)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'plannedSplitField', k))} />
                  {/* D-571 : prévu calculé et date du paiement prévu. */}
                  <FieldSelect id={fid(...tb, 'quantityField')} label="Quantité" value={cfg.quantityField} fields={f(cfg.typeKey, ['number'])} optional="(non suivie)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'quantityField', k))} />
                  <FieldSelect id={fid(...tb, 'unitPriceField')} label="Prix unitaire" value={cfg.unitPriceField} fields={f(cfg.typeKey, ['number'])} optional="(non suivi)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'unitPriceField', k))} />
                  <FieldSelect id={fid(...tb, 'plannedDateField')} label="Date du paiement prévu" value={cfg.plannedDateField} fields={f(cfg.typeKey, ['date'])} optional="(date de la ligne)" onChange={(k) => setBudgetType(i, withOptional(cfg, 'plannedDateField', k))} />
                  {/* BAO-8, relance 1 de 4a (D-271, CH-216) : la cause et le coût du dépassement s'écrivent dans l'outil (onglet Budget) ;
                      la méthode dit seulement si la cause est obligatoire. Anciens champs désignés montrés, lus en repli, gardés à la réédition. */}
                  <label className="checkbox studio-check">
                    <input type="checkbox" id={fid(...tb, 'overrunCauseRequired')} checked={cfg.overrunCauseRequired === true} onChange={(e) => setBudgetType(i, withOptional(cfg, 'overrunCauseRequired', e.target.checked || undefined))} />
                    Cause du dépassement obligatoire
                  </label>
                  {(['overrunCauseField', 'overrunCostField'] as const).map((key) => {
                    const value = cfg[key];
                    if (!value) return null;
                    const want = key === 'overrunCauseField' ? 'longtext' : 'number';
                    const field = def.objectTypes.find((t) => t.key === cfg.typeKey)?.fields.find((x) => x.key === value);
                    const ignored = !field || field.type !== want || !(cfg.committedField && cfg.actualField);
                    return (
                      <p key={key} className="small muted" id={fid(...tb, key)} data-studio-old={key}>
                        {key === 'overrunCauseField' ? 'Ancien champ de cause' : 'Ancien champ de coût'} : « {field?.label ?? value} » {ignored ? '(ignoré)' : '(lu en repli)'}
                      </p>
                    );
                  })}
                  {budget.types.length > 1 && (
                    <Button size="sm" variant="danger" onClick={() => setPart('budget', { ...budget, types: budget.types.filter((_, j) => j !== i) })}>
                      Retirer ce type
                    </Button>
                  )}
                </div>
              );
            })}
            {costTypes.length > 0 && (
              <Button size="sm" onClick={() => setPart('budget', { ...budget, types: [...budget.types, newBudgetTypeConfig(def, costTypes[0]!.key)] })}>
                Ajouter le type « {costTypes[0]!.label} »
              </Button>
            )}
            <BudgetTransferSettings def={def} budget={budget} onChange={(b) => setPart('budget', b)} />
            <div className="studio-grid">
              <div className="studio-label">
                <label htmlFor={fid(...base, 'budget', 'currency')}>Devise affichée</label>
                <input id={fid(...base, 'budget', 'currency')} value={budget.currency ?? ''} maxLength={8} placeholder="€" onChange={(e) => setPart('budget', withOptional(budget, 'currency', e.target.value))} />
              </div>
              <div className="studio-label">
                <label htmlFor={fid(...base, 'budget', 'warningRatio')}>Seuil d’alerte (% du prévu)</label>
                <input
                  id={fid(...base, 'budget', 'warningRatio')}
                  type="number"
                  step="any"
                  min={0}
                  value={budget.warningRatio === undefined ? '' : Math.round(budget.warningRatio * 10000) / 100}
                  onChange={(e) => {
                    const n = e.target.value.trim() === '' ? undefined : Number(e.target.value.replace(',', '.')) / 100;
                    setPart('budget', withOptional(budget, 'warningRatio', n !== undefined && Number.isFinite(n) ? n : undefined));
                  }}
                />
              </div>
              <FieldSelect
                id={fid(...base, 'budget', 'envelopeField')}
                label="Enveloppe (champ du projet)"
                value={budget.envelopeField}
                fields={def.projectFields.filter((x) => x.type === 'number')}
                optional="(aucune)"
                onChange={(k) => setPart('budget', withOptional(budget, 'envelopeField', k))}
              />
            </div>
            <Button size="sm" variant="danger" onClick={() => setPart('budget', undefined)}>
              Ne plus suivre le budget
            </Button>
          </>
        )}
      </fieldset>
      <fieldset className="studio-card" id={fid(...base, 'workload')}>
        <legend>Charge</legend>
        {!workload ? (
          <div className="studio-row">
            <span className="muted">Charge non suivie.</span>
            <Button size="sm" disabled={!workloadPart} onClick={() => workloadPart && setPart('workload', workloadPart)}>
              Suivre la charge
            </Button>
          </div>
        ) : (
          <>
            {workload.types.map((cfg, i) => {
              const tb = [...base, 'workload', 'types', i] as const;
              const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
              const roleHint = (role: 'assignee' | 'start' | 'due') => {
                const key = type?.roles?.[role];
                return key ? `(par défaut : ${type?.fields.find((x) => x.key === key)?.label ?? key})` : '(par défaut : aucun)';
              };
              return (
                <div key={i} className="studio-grid studio-module-row" id={fid(...tb)}>
                  <TypeSelect id={fid(...tb, 'typeKey')} label="Type portant une charge" value={cfg.typeKey} def={def} onChange={(k) => setWorkloadType(i, newWorkloadTypeConfig(def, k))} />
                  <FieldSelect id={fid(...tb, 'loadField')} label="Charge (nombre)" value={cfg.loadField} fields={f(cfg.typeKey, ['number'])} onChange={(k) => setWorkloadType(i, { ...cfg, loadField: k ?? '' })} />
                  <FieldSelect id={fid(...tb, 'resourceField')} label="Ressource" value={cfg.resourceField} fields={f(cfg.typeKey, ['person', 'text'])} optional={roleHint('assignee')} onChange={(k) => setWorkloadType(i, withOptional(cfg, 'resourceField', k))} />
                  <FieldSelect id={fid(...tb, 'startField')} label="Début" value={cfg.startField} fields={f(cfg.typeKey, ['date'])} optional={roleHint('start')} onChange={(k) => setWorkloadType(i, withOptional(cfg, 'startField', k))} />
                  <FieldSelect id={fid(...tb, 'endField')} label="Fin" value={cfg.endField} fields={f(cfg.typeKey, ['date'])} optional={roleHint('due')} onChange={(k) => setWorkloadType(i, withOptional(cfg, 'endField', k))} />
                  {workload.types.length > 1 && (
                    <Button size="sm" variant="danger" onClick={() => setPart('workload', { ...workload, types: workload.types.filter((_, j) => j !== i) })}>
                      Retirer ce type
                    </Button>
                  )}
                </div>
              );
            })}
            {loadTypes.length > 0 && (
              <Button size="sm" onClick={() => setPart('workload', { ...workload, types: [...workload.types, newWorkloadTypeConfig(def, loadTypes[0]!.key)] })}>
                Ajouter le type « {loadTypes[0]!.label} »
              </Button>
            )}
            <div className="studio-grid">
              <div className="studio-label">
                <label htmlFor={fid(...base, 'workload', 'period')}>Période de répartition</label>
                <select id={fid(...base, 'workload', 'period')} value={workload.period} onChange={(e) => setPart('workload', { ...workload, period: e.target.value as (typeof WORKLOAD_PERIODS)[number] })}>
                  {WORKLOAD_PERIODS.map((p) => (
                    <option key={p} value={p}>
                      {PERIOD_LABELS[p]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="studio-label">
                <label htmlFor={fid(...base, 'workload', 'unit')}>Unité de charge</label>
                <input id={fid(...base, 'workload', 'unit')} value={workload.unit} maxLength={20} onChange={(e) => setPart('workload', { ...workload, unit: e.target.value })} />
              </div>
            </div>
            <Button size="sm" variant="danger" onClick={() => setPart('workload', undefined)}>
              Ne plus suivre la charge
            </Button>
          </>
        )}
      </fieldset>
    </>
  );
}

/* --------------------------------------------------------------------------- Réunions */

/** Section de la nature voulue : les options `items` n'existent que pour la nature « liste d'objets ». */
function withSectionKind(def: MethodDefinition, s: MinutesSectionConfig, kind: MinutesSectionKind): MinutesSectionConfig {
  const { items: previous, ...rest } = s;
  if (kind !== 'items') return { ...rest, kind };
  return { ...rest, kind, items: previous ?? { typeKey: def.objectTypes[0]?.key ?? '' } };
}

function ItemsOptions({ def, section, id, label, onChange }: { def: MethodDefinition; section: MinutesSectionConfig; id: string; label: string; onChange: (s: MinutesSectionConfig) => void }) {
  const opts = section.items;
  if (!opts) return null;
  const type = def.objectTypes.find((t) => t.key === opts.typeKey);
  const states = def.workflows.find((w) => w.key === type?.workflow)?.states ?? [];
  const set = (next: Partial<NonNullable<MinutesSectionConfig['items']>>) => {
    const merged = { ...opts, ...next };
    onChange({ ...section, items: { typeKey: merged.typeKey, ...(merged.states?.length ? { states: merged.states } : {}), ...(merged.linkKind ? { linkKind: merged.linkKind } : {}), ...(merged.fields?.length ? { fields: merged.fields } : {}) } });
  };
  return (
    <div className="studio-grid" id={id}>
      <TypeSelect id={`${id}-type`} label={`Type d’élément listé (${label})`} value={opts.typeKey} def={def} onChange={(k) => set({ typeKey: k, states: undefined, fields: undefined })} />
      <fieldset className="studio-label">
        <legend>Statuts retenus (aucun coché : tous)</legend>
        {states.length === 0 && <span>Ce type n’a pas de statuts : tous les éléments sont listés.</span>}
        {states.map((st) => (
          <label key={st.key}>
            <input type="checkbox" checked={opts.states?.includes(st.key) ?? false} onChange={(e) => set({ states: e.target.checked ? [...(opts.states ?? []), st.key] : (opts.states ?? []).filter((k) => k !== st.key) })} />
            {st.label}
          </label>
        ))}
      </fieldset>
      <fieldset className="studio-label">
        <legend>Champs affichés dans la ligne du compte rendu (avec leur libellé)</legend>
        {(type?.fields ?? []).length === 0 && <span>Ce type n’a pas de champ.</span>}
        {(type?.fields ?? []).map((f) => (
          <label key={f.key}>
            <input type="checkbox" checked={opts.fields?.includes(f.key) ?? false} onChange={(e) => set({ fields: e.target.checked ? [...(opts.fields ?? []), f.key] : (opts.fields ?? []).filter((k) => k !== f.key) })} />
            {f.label}
          </label>
        ))}
      </fieldset>
      <div className="studio-label">
        <label htmlFor={`${id}-link`}>Éléments listés</label>
        <select id={`${id}-link`} value={opts.linkKind ?? ''} onChange={(e) => set({ linkKind: e.target.value })}>
          <option value="">Ceux de l’ordre du jour</option>
          {linkChoices(opts.linkKind).map((k) => (
            <option key={k.kind} value={k.kind}>
              Reliés à la réunion : {k.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function MeetingTypeCard({ def, type, index, count, onChange, onRemove }: { def: MethodDefinition; type: MeetingTypeConfig; index: number; count: number; onChange: (t: MeetingTypeConfig) => void; onRemove: () => void }) {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<MinutesSectionKind>('free');
  const tb = ['modules', 'meetings', 'meetingTypes', index] as const;
  const sort = useRowSort({ items: type.sections, keyOf: (s) => s.key, labelOf: (s) => s.title, onOrder: (sections) => onChange({ ...type, sections }) });
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onChange({ ...type, sections: [...type.sections, withSectionKind(def, newMinutesSection(type.sections, title, 'free'), kind)] });
    setTitle('');
  };
  return (
    <fieldset className="studio-card" id={fid(...tb)}>
      <legend>Type de réunion {type.label || type.key}</legend>
      <div className="studio-card-actions">
        <code className="studio-key">{type.key}</code>
        {count > 1 && (
          <Button size="sm" variant="danger" aria-label={`Retirer le type de réunion ${type.label}`} onClick={onRemove}>
            Retirer
          </Button>
        )}
      </div>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={fid(...tb, 'label')}>Libellé</label>
          <input id={fid(...tb, 'label')} value={type.label} maxLength={120} onChange={(e) => onChange({ ...type, label: e.target.value })} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...tb, 'description')}>Description (facultatif)</label>
          <input id={fid(...tb, 'description')} value={type.description ?? ''} maxLength={2000} onChange={(e) => onChange(withOptional(type, 'description', e.target.value))} />
        </div>
      </div>
      <div className="studio-subtitle" id={fid(...tb, 'sections')}>
        Sections du compte rendu
      </div>
      <ol className="studio-list" {...sort.listProps}>
        {type.sections.map((s, j) => (
          <li key={s.key} className="studio-row" id={fid(...tb, 'sections', j)} {...sort.rowProps(j)}>
            {sort.grip(j, `Ranger la section « ${s.title} »`)}
            <input aria-label={`Titre de la section ${j + 1} (${type.label})`} value={s.title} maxLength={120} onChange={(e) => onChange({ ...type, sections: type.sections.map((x, k) => (k === j ? { ...x, title: e.target.value } : x)) })} />
            <select
              aria-label={`Nature de la section ${j + 1} (${type.label})`}
              value={s.kind}
              onChange={(e) => onChange({ ...type, sections: type.sections.map((x, k) => (k === j ? withSectionKind(def, x, e.target.value as MinutesSectionKind) : x)) })}
            >
              {MINUTES_SECTION_KINDS.map((k) => (
                <option key={k} value={k}>
                  {MINUTES_KIND_LABELS[k]}
                </option>
              ))}
            </select>
            <Button size="sm" variant="ghost" aria-label={`Monter la section ${s.title}`} atEdge={j === 0} onClick={() => onChange({ ...type, sections: move(type.sections, j, -1) })}>
              ↑
            </Button>
            <Button size="sm" variant="ghost" aria-label={`Descendre la section ${s.title}`} atEdge={j === type.sections.length - 1} onClick={() => onChange({ ...type, sections: move(type.sections, j, 1) })}>
              ↓
            </Button>
            <Button size="sm" variant="danger" aria-label={`Retirer la section ${s.title}`} disabled={type.sections.length <= 1} onClick={() => onChange({ ...type, sections: type.sections.filter((_, k) => k !== j) })}>
              Retirer
            </Button>
            {s.kind === 'items' && (
              <ItemsOptions def={def} section={s} id={fid(...tb, 'sections', j, 'items')} label={s.title} onChange={(next) => onChange({ ...type, sections: type.sections.map((x, k) => (k === j ? next : x)) })} />
            )}
          </li>
        ))}
      </ol>
      {sort.layer}
      <form className="studio-add" onSubmit={add} aria-label={`Ajouter une section de compte rendu — ${type.label}`}>
        <div className="studio-label">
          <label htmlFor={fid(...tb, 'new-title')}>Titre de la nouvelle section</label>
          <input id={fid(...tb, 'new-title')} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...tb, 'new-kind')}>Nature</label>
          <select id={fid(...tb, 'new-kind')} value={kind} onChange={(e) => setKind(e.target.value as MinutesSectionKind)}>
            {MINUTES_SECTION_KINDS.map((k) => (
              <option key={k} value={k}>
                {MINUTES_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={!title.trim()}>
          Ajouter la section
        </Button>
      </form>
      <div className="studio-label">
        <label htmlFor={fid(...tb, 'agenda')}>Ordre du jour type (un point par ligne, facultatif)</label>
        <textarea
          id={fid(...tb, 'agenda')}
          rows={3}
          value={(type.agenda ?? []).join('\n')}
          onChange={(e) => {
            const lines = e.target.value.split('\n');
            onChange(withOptional(type, 'agenda', lines.some((l) => l.trim()) ? lines : undefined));
          }}
        />
      </div>
    </fieldset>
  );
}

function MeetingsEditor({ def, block, onBlock }: { def: MethodDefinition; block: MeetingsConfig; onBlock: (b: MeetingsConfig) => void }) {
  const [label, setLabel] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onBlock({ ...block, meetingTypes: [...block.meetingTypes, newMeetingType(block, label)] });
    setLabel('');
  };
  return (
    <>
      {block.meetingTypes.map((t, i) => (
        <MeetingTypeCard
          def={def}
          key={t.key + i}
          type={t}
          index={i}
          count={block.meetingTypes.length}
          onChange={(next) => onBlock({ ...block, meetingTypes: block.meetingTypes.map((x, j) => (j === i ? next : x)) })}
          onRemove={() => onBlock({ ...block, meetingTypes: block.meetingTypes.filter((_, j) => j !== i) })}
        />
      ))}
      <form className="studio-add" onSubmit={add} aria-label="Ajouter un type de réunion">
        <div className="studio-label">
          <label htmlFor="studio-modules-meetings-new-type">Libellé du nouveau type de réunion</label>
          <input id="studio-modules-meetings-new-type" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <Button type="submit" disabled={!label.trim()}>
          Ajouter le type de réunion
        </Button>
      </form>
    </>
  );
}

/* ---------------------------------------------------------------------------- Panneau */

export function ModulesEditor({
  def,
  issues,
  onChange,
  onNavigate,
}: {
  def: MethodDefinition;
  /** Problèmes renvoyés par les validateurs des modules (chemins `modules.<id>…`). */
  issues: Issue[];
  onChange: (def: MethodDefinition) => void;
  onNavigate: (path: string | undefined) => void;
}) {
  const of = (id: EditableModule) => issues.filter((i) => i.path?.startsWith(`modules.${id}`));
  const risks = moduleBlock(def, 'risks');
  const finance = moduleBlock(def, 'finance');
  const meetings = moduleBlock(def, 'meetings');
  const minimalRisks = newRisksBlock(def);
  // `starter` (éléments de départ, stu-C1) a son éditeur (stu-T7) : il n'est plus un « autre bloc conservé tel quel ».
  const otherModules = Object.keys(def.modules ?? {}).filter((k) => !['risks', 'finance', 'meetings', STARTER_MODULE_ID].includes(k));
  return (
    <div className="studio-panel">
      <p className="muted">
        Réglages des modules pour cette méthode. Les configurations d’exemple sont génériques : échelles, seuils,
        catégories et unités sont à valider par un responsable métier.
      </p>
      <ModuleCard
        id="risks"
        def={def}
        issues={of('risks')}
        absentText="Module non configuré pour cette méthode : pas de cotation, de matrice ni de niveaux de criticité."
        minimal={minimalRisks ? { label: 'Configurer le type existant', block: minimalRisks } : null}
        onChange={onChange}
        onNavigate={onNavigate}
      >
        {isRecord(risks) && Array.isArray(risks.types) && Array.isArray(risks.levels) ? (
          <RisksEditor def={def} block={risks as unknown as RisksConfig} onBlock={(b) => onChange(setModuleBlock(def, 'risks', b))} />
        ) : (
          <Unrecognized />
        )}
      </ModuleCard>
      <ModuleCard
        id="finance"
        def={def}
        issues={of('finance')}
        absentText="Module non configuré : ni budget ni charge ne sont suivis pour les projets de cette méthode."
        onChange={onChange}
        onNavigate={onNavigate}
      >
        {isRecord(finance) && (finance.budget === undefined || isRecord(finance.budget)) && (finance.workload === undefined || isRecord(finance.workload)) ? (
          <FinanceEditor def={def} block={finance as FinanceConfig} onBlock={(b) => onChange(setModuleBlock(def, 'finance', b))} />
        ) : (
          <Unrecognized />
        )}
      </ModuleCard>
      <ModuleCard
        id="meetings"
        def={def}
        issues={of('meetings')}
        absentText="Sans configuration, le module Réunions applique un type générique « Réunion » (participants, faits, décisions et actions, propositions, points incertains)."
        onChange={onChange}
        onNavigate={onNavigate}
      >
        {isRecord(meetings) && Array.isArray(meetings.meetingTypes) ? (
          <MeetingsEditor def={def} block={meetings as unknown as MeetingsConfig} onBlock={(b) => onChange(setModuleBlock(def, 'meetings', b))} />
        ) : (
          <Unrecognized />
        )}
      </ModuleCard>
      <StarterItemsEditor def={def} onChange={onChange} onNavigate={onNavigate} />
      {otherModules.length > 0 && (
        <p className="muted small">
          Autres blocs conservés tels quels (modules sans éditeur dans le Studio) : {otherModules.map((k) => <code key={k} className="studio-key">{k}</code>)}.
        </p>
      )}
    </div>
  );
}
