/** Consultation lisible d'une version de méthode (types, champs, workflows, vues, phases) et de sa simulation. */
import type { MethodVersionRecord } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { displayValue } from '../../../core/domain/fields';
import { describeCondition, describeConditions, describeExpression } from '../../../core/studio/condition-builder';
import { simulateMethod } from '../../../core/studio/simulation';
import { describeCheck } from '../../../core/studio/milestone-editing';
import { matchesLibrary } from '../../../core/studio/library';
import { formSections, TRAIT_LABELS } from '../../../core/domain/method-model';
import { interpretMethod } from '../../../core/domain/method-reader';
import { moduleColumns } from '../../../core/domain/view-columns';
import { Badge, formatDateTime } from '../../components/ui';
import { useExtensionOrigins } from '../projects/extension-origins';
import { FindingsList } from './SimulationPanel';
import { DeliverableGaps } from './DeliverableGaps';
import { DEFAULT_VIEW_CARD_LIMIT, dashboardCardLabel, defaultDashboard } from '../../../core/domain/dashboard';
import { BUILTIN_COLUMNS, CATEGORY_LABELS, FIELD_TYPE_LABELS, ORIGIN_LABELS, ROLE_LABELS, STATUS_LABELS, STATUS_TONES, VIEW_KIND_LABELS } from './labels';
import { MOTS, statutsSansPrefixe } from './mots-methodes';
import { plural } from '../../components/text';

function fieldDetails(f: FieldDef, def: MethodDefinition, siblings: FieldDef[]): string {
  const parts: string[] = [];
  if (f.formula) parts.push(`calculé : ${describeExpression(f.formula, { fields: siblings })}`);
  if (f.options) parts.push(`options : ${f.options.map((o) => o.label).join(', ')}`);
  if (f.min !== undefined) parts.push(`minimum ${f.min}`);
  if (f.max !== undefined) parts.push(`maximum ${f.max}`);
  if (f.refType) parts.push(`référence vers ${def.objectTypes.find((t) => t.key === f.refType)?.label ?? f.refType}`);
  if (f.defaultValue !== undefined && f.defaultValue !== null) parts.push(`par défaut : ${displayValue(f, f.defaultValue as never)}`);
  if (f.description) parts.push(f.description);
  return parts.join(' ; ');
}

function FieldsTable({ fields, def, caption }: { fields: FieldDef[]; def: MethodDefinition; caption: string }) {
  if (fields.length === 0) return <p className="muted">Aucun champ.</p>;
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Champ</th>
            <th scope="col">Type</th>
            <th scope="col">Obligatoire</th>
            <th scope="col">Détails</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((f) => (
            <tr key={f.key}>
              <td>
                {f.label} <code className="studio-key">{f.key}</code>
              </td>
              <td>{FIELD_TYPE_LABELS[f.type]}</td>
              <td>{f.required ? 'Oui' : 'Non'}</td>
              <td className="small">{fieldDetails(f, def, fields)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MethodDefinitionView({ def }: { def: MethodDefinition }) {
  return (
    <div className="studio-viewer">
      <section aria-labelledby="sv-project">
        <h2 id="sv-project">Champs du projet</h2>
        <FieldsTable fields={def.projectFields} def={def} caption="Champs du projet" />
      </section>

      <section aria-labelledby="sv-types">
        <h2 id="sv-types">{MOTS.elementTypes}</h2>
        {def.objectTypes.length === 0 && <p className="muted">Aucun type d’élément.</p>}
        {def.objectTypes.map((t) => (
          <article key={t.key} className="studio-card" aria-label={`Type ${t.label}`}>
            <h3>
              {t.label} <span className="muted">({t.pluralLabel})</span> <Badge>{t.refPrefix}-n</Badge>
            </h3>
            <p className="small">
              Statuts : {statutsSansPrefixe(def.workflows.find((w) => w.key === t.workflow)?.label ?? 'aucun')}
              {t.traits.length > 0 && <> · Usages : {t.traits.map((x) => TRAIT_LABELS[x]).join(', ')}</>}
              {t.roles && Object.keys(t.roles).length > 0 && (
                <>
                  {' '}
                  · Rôles :{' '}
                  {Object.entries(t.roles)
                    .map(([role, key]) => `${ROLE_LABELS[role as keyof typeof ROLE_LABELS]} = ${t.fields.find((f) => f.key === key)?.label ?? key}`)
                    .join(', ')}
                </>
              )}
            </p>
            {t.description && <p className="muted small">{t.description}</p>}
            <FieldsTable fields={t.fields} def={def} caption={`Champs du type ${t.label}`} />
            {t.form && (
              <p className="small" data-form-layout={t.key}>
                Formulaire :{' '}
                {formSections(t)
                  .map((sec) => `${sec.label}${sec.collapsed ? ' (repliée)' : ''} — ${sec.fields.map((f) => f.label).join(', ')}`)
                  .join(' ; ')}
              </p>
            )}
            {t.rules && t.rules.length > 0 && (
              <>
                <h4>Contrôles de cohérence</h4>
                <ul className="small">
                  {t.rules.map((r) => (
                    <li key={r.key}>
                      <Badge tone={r.severity === 'error' ? 'warning' : 'info'}>{r.severity === 'error' ? 'Bloquant' : 'Alerte'}</Badge> {r.message}{' '}
                      <span className="muted">
                        (doit être vrai :{' '}
                        {describeCondition(r.condition, {
                          fields: t.fields,
                          stateLabels: Object.fromEntries((def.workflows.find((w) => w.key === t.workflow)?.states ?? []).map((s) => [s.key, s.label])),
                        })}
                        )
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </article>
        ))}
      </section>

      <section aria-labelledby="sv-workflows">
        <h2 id="sv-workflows">{MOTS.steps}</h2>
        {def.workflows.map((w) => {
          const fields = def.objectTypes.filter((t) => t.workflow === w.key).flatMap((t) => t.fields);
          const stateLabels = Object.fromEntries(w.states.map((s) => [s.key, s.label]));
          return (
            <article key={w.key} className="studio-card" aria-label={`Statuts ${statutsSansPrefixe(w.label)}`}>
              <h3>{w.label}</h3>
              <ol className="studio-states">
                {w.states.map((s) => (
                  <li key={s.key}>
                    {s.label} <span className="muted small">({CATEGORY_LABELS[s.category]}{s.key === w.initial ? ', statut initial' : ''}{s.blocked ? ', signale un blocage' : ''})</span>
                  </li>
                ))}
              </ol>
              {!w.transitions ? (
                <p className="small">Transitions libres : tout passage d’un statut à un autre est permis.</p>
              ) : (
                <ul className="small">
                  {w.transitions.map((t, i) => (
                    <li key={i}>
                      {t.from === '*' ? 'Tout statut' : t.from.map((k) => stateLabels[k] ?? k).join(', ')} → {stateLabels[t.to] ?? t.to}
                      {t.label && <> « {t.label} »</>} : {describeConditions(t.conditions, { fields, stateLabels })}
                      {t.commentRequired && ', commentaire obligatoire'}
                      {t.derogable && ', exception justifiée possible'}
                    </li>
                  ))}
                  {w.transitions.length === 0 && <li>Aucune transition déclarée.</li>}
                </ul>
              )}
            </article>
          );
        })}
        {def.workflows.length === 0 && <p className="muted">Aucun statut.</p>}
      </section>

      <section aria-labelledby="sv-views">
        <h2 id="sv-views">Vues</h2>
        {def.views.length === 0 ? (
          <p className="muted">Aucune vue.</p>
        ) : (
          <ul>
            {def.views.map((v) => (
              <li key={v.key}>
                <strong>{v.label}</strong> — {VIEW_KIND_LABELS[v.kind]} de {v.typeKeys.map((k) => def.objectTypes.find((t) => t.key === k)?.pluralLabel ?? k).join(', ')}
                {v.columns && (
                  <span className="muted small">
                    {' '}
                    (colonnes :{' '}
                    {v.columns
                      .map((c) => BUILTIN_COLUMNS[c] ?? moduleColumns(def).find((m) => m.key === c)?.label ?? def.objectTypes.flatMap((t) => t.fields).find((f) => f.key === c)?.label ?? c)
                      .join(', ')}
                    )
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sv-dashboard">
        <h2 id="sv-dashboard">Tableau de bord</h2>
        {def.dashboard ? (
          <ol data-dashboard="composed">
            {def.dashboard.cards.map((c, i) => (
              <li key={i}>
                {dashboardCardLabel(def, c)}
                {c.kind === 'view' && (
                  <span className="muted small">
                    {' '}
                    — liste de la vue « {def.views.find((v) => v.key === c.view)?.label ?? c.view} »,{' '}
                    {c.categories ? c.categories.map((k) => CATEGORY_LABELS[k].toLowerCase()).join(', ') : 'éléments ouverts'}, {c.limit ?? DEFAULT_VIEW_CARD_LIMIT} au plus
                  </span>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted">Tableau de bord par défaut : {defaultDashboard(def).map((c) => dashboardCardLabel(def, c)).join(', ')}.</p>
        )}
      </section>

      <section aria-labelledby="sv-phases">
        <h2 id="sv-phases">Étapes</h2>
        {def.phases.length === 0 ? (
          <p className="muted">Aucune étape imposée.</p>
        ) : (
          <ol>
            {def.phases.map((p) => (
              <li key={p.key}>
                {p.label}
                {p.description && <span className="muted small"> — {p.description}</span>}
                {p.suggestedDurationDays && <span className="muted small"> · durée indicative : {p.suggestedDurationDays} jour{p.suggestedDurationDays > 1 ? 's' : ''}{interpretMethod(def).durationUnit === 'work' ? ' de travail' : ''} (date de jalon suggérée, jamais imposée)</span>}
                {p.deliverableTypes && p.deliverableTypes.length > 0 && (
                  <div className="small" data-deliverables>
                    Éléments attendus : {p.deliverableTypes.map((k) => def.objectTypes.find((t) => t.key === k)?.pluralLabel ?? k).join(', ')}
                  </div>
                )}
                <MilestoneSummary def={def} milestone={p.exit} inPhase title={`Jalon de sortie${p.exit?.label ? ` « ${p.exit.label} »` : ''}`} />
              </li>
            ))}
          </ol>
        )}
        <h3>Clôture du projet</h3>
        <MilestoneSummary def={def} milestone={def.closure} inPhase={false} title={`Jalon de clôture${def.closure?.label ? ` « ${def.closure.label} »` : ''}`} />
      </section>
    </div>
  );
}

/** Prérequis d'un jalon (UC-09, stu-T1) : contrôlés avant la décision, qui reste humaine. */
function MilestoneSummary({ def, milestone, inPhase, title }: { def: MethodDefinition; milestone: MethodDefinition['closure']; inPhase: boolean; title: string }) {
  const checks = milestone?.checks ?? [];
  return (
    <div className="small" data-milestone>
      {title} : {checks.length === 0 ? 'simple décision, sans prérequis' : `${plural(checks.length, 'prérequis contrôlé', 'prérequis contrôlés')} avant la décision`}
      {milestone?.derogable ? ', exception justifiée permise' : ''}.
      {checks.length > 0 && (
        <ul>
          {checks.map((c, j) => (
            <li key={j}>
              « {c.message} » — <span className="muted">{describeCheck(def, c, inPhase)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** « Publiée le ‹date› par ‹nom› », « Brouillon créé le ‹date› par ‹nom› », « Fournie avec Project OS » (méthode fournie), « Ajoutée à cet espace le ‹date› » (importée : jamais de nom). */
export function versionAuthorship(record: MethodVersionRecord): string {
  if (record.origin === 'builtin') return 'Fournie avec Project OS';
  // Importée ou prête à l'emploi : la personne qui l'a ajoutée n'en est ni l'auteur ni celle qui l'a publiée (constat 11).
  if (record.origin === 'imported') return `Ajoutée à cet espace le ${formatDateTime(record.publishedAt ?? record.createdAt)}`;
  if (record.publishedAt) return `Publiée le ${formatDateTime(record.publishedAt)}${record.publishedBy ? ` par ${record.publishedBy}` : ''}`;
  return `Brouillon créé le ${formatDateTime(record.createdAt)}${record.createdBy ? ` par ${record.createdBy}` : ''}`;
}

const projectsCount = (n: number): string => (n === 0 ? 'aucun projet' : n === 1 ? '1 projet' : `${n} projets`);

export function MethodViewer({ record }: { record: MethodVersionRecord }) {
  const report = simulateMethod(record.definition);
  const extensionOrigin = useExtensionOrigins().method(record.key, record.version);
  return (
    <>
      <p className="project-meta">
        <Badge tone={STATUS_TONES[record.status]}>{STATUS_LABELS[record.status]}</Badge>
        {/* Méthode prête à l'emploi : seulement si le contenu est exactement celui de la bibliothèque (stu-T3a). */}
        {record.origin === 'imported' && matchesLibrary(record.definition) ? <span data-origin="pret"><Badge>Prête à l’emploi</Badge></span> : <Badge>{ORIGIN_LABELS[record.origin]}</Badge>}
        {extensionOrigin && <span className="small muted" data-origin="extension">{extensionOrigin}</span>}
        <code className="studio-key">{record.key}</code>
        <span className="small muted" data-method-authorship>
          {versionAuthorship(record)} · {projectsCount(record.projectCount)}
        </span>
      </p>
      {record.appliesTo && <p data-applies-to>À quels projets : {record.appliesTo}</p>}
      {record.releaseNote && <p data-release-note>Note de version : {record.releaseNote}</p>}
      {record.deprecation && (
        <div className="banner banner-warning" role="status" data-deprecation>
          Archivée le {formatDateTime(record.deprecation.at)} par {record.deprecation.by} : {record.deprecation.reason}. Elle n’est plus proposée pour les nouveaux projets ni
          comme cible d’un changement de version ; les projets qui l’utilisent continuent de fonctionner.
        </div>
      )}
      {record.definition.description && <p>{record.definition.description}</p>}
      <details className="studio-details">
        <summary>Simulation : {report.warnings === 0 ? 'aucune alerte' : plural(report.warnings, 'alerte', 'alertes')}</summary>
        <FindingsList findings={report.findings} />
      </details>
      {/* D-356 : modèles de documents fournis qui attendent une information que la méthode ne fournit pas. */}
      <DeliverableGaps def={record.definition} />
      <MethodDefinitionView def={record.definition} />
    </>
  );
}
