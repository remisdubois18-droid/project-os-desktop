/**
 * Consultation lisible d'une version de méthode (types, champs, workflows, vues, phases) et de sa simulation.
 *
 * Page courte (audit du 21/12/2026, DSA-20 et NOV-14) : `MethodOverview` résume la version sous le titre ; chaque grande
 * partie de `MethodDefinitionView` est un bloc replié dont le titre dit le nombre ; aucun nom interne (nom court de la
 * méthode, des types, des champs) n'est montré d'emblée : ils sont rangés dans « Détails techniques », replié.
 */
import { WorkflowDrawing } from './WorkflowDrawing';
import { flowText, methodFlows } from '../../../core/domain/method-flows';
import { reservationWords } from '../../../core/domain/passage-who';
import { rollupDetails, stateAdvice, viewStartWords } from '../../../core/studio/method-words';
import type { MethodVersionRecord } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { describeCondition, describeConditions } from '../../../core/studio/condition-builder';
import { simulateMethod } from '../../../core/studio/simulation';
import { describeCheck } from '../../../core/studio/milestone-editing';
import { describeEffect, fieldDetails } from '../../../core/studio/method-words';
import { matchesLibrary } from '../../../core/studio/library';
import { formSections, TRAIT_LABELS } from '../../../core/domain/method-model';
import { interpretMethod } from '../../../core/domain/method-reader';
import { moduleColumns } from '../../../core/domain/view-columns';
import type { ReactNode } from 'react';
import { ShortText } from '../../components/short-text';
import { Badge, formatDateTime } from '../../components/ui';
import { useExtensionOrigins } from '../projects/extension-origins';
import { FindingsList } from './SimulationPanel';
import { DeliverableGaps } from './DeliverableGaps';
import { DEFAULT_VIEW_CARD_LIMIT, dashboardCardLabel, defaultDashboard } from '../../../core/domain/dashboard';
import { BUILTIN_COLUMNS, CATEGORY_LABELS, FIELD_TYPE_LABELS, ORIGIN_LABELS, ROLE_LABELS, STATUS_LABELS, STATUS_TONES, VIEW_KIND_LABELS } from './labels';
import { MOTS, statutsSansPrefixe } from './mots-methodes';
import { plural } from '../../components/text';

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
              <td>{f.label}</td>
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

/** Bloc replié d'une grande partie de la page : le titre (niveau 2, dans le résumé du repli) dit le nombre d'entrées. */
function Part({ id, title, count, children }: { id: string; title: string; count: number; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <details className="studio-lecture-pli">
        <summary>
          <h2 id={id}>
            {title} ({count})
          </h2>
        </summary>
        {children}
      </details>
    </section>
  );
}

export function MethodDefinitionView({ def }: { def: MethodDefinition }) {
  return (
    <div className="studio-viewer">
      <Part id="sv-project" title="Champs du projet" count={def.projectFields.length}>
        <FieldsTable fields={def.projectFields} def={def} caption="Champs du projet" />
      </Part>

      <Part id="sv-types" title={MOTS.elementTypes} count={def.objectTypes.length}>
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
            {t.rollups && t.rollups.length > 0 && (
              <p className="small">Totaux : {t.rollups.map((r) => `${r.label} (${rollupDetails(def, r)})`).join(' ')}</p>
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
      </Part>

      <Part id="sv-workflows" title={MOTS.steps} count={def.workflows.length}>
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
                    {stateAdvice(s, def.projectFields).length > 0 && <div className="small">{stateAdvice(s, def.projectFields).join(' ')}</div>}
                  </li>
                ))}
              </ol>
              <WorkflowDrawing workflow={w} roles={def.projectRoles ?? []} />
              {!w.transitions ? (
                <p className="small">Passages libres : tout passage d’un statut à un autre est permis.</p>
              ) : (
                <ul className="small">
                  {w.transitions.map((t, i) => (
                    <li key={i}>
                      {t.from === '*' ? 'Tout statut' : t.from.map((k) => stateLabels[k] ?? k).join(', ')} → {stateLabels[t.to] ?? t.to}
                      {t.label && <> « {t.label} »</>} : {describeConditions(t.conditions, { fields, stateLabels })}
                      {t.ask && `, demande ${t.ask.map((a) => `${fields.find((f) => f.key === a.field)?.label ?? a.field}${a.required ? ' (obligatoire)' : ''}`).join(', ')}`}
                      {t.set && `, met à jour : ${t.set.map((e) => describeEffect(e, fields)).join(', ')}`}
                      {reservationWords(t, def.projectRoles ?? []).map((w) => `, ${w}`)}
                      {t.commentRequired && ', commentaire obligatoire'}
                      {t.derogable && ', exception justifiée possible'}
                    </li>
                  ))}
                  {w.transitions.length === 0 && <li>Aucun passage prévu.</li>}
                </ul>
              )}
            </article>
          );
        })}
        {def.workflows.length === 0 && <p className="muted">Aucun statut.</p>}
        {methodFlows(def).length > 0 && (
          <article className="studio-card" aria-label="Automatismes proposés aux projets">
            <h3>Automatismes proposés aux projets</h3>
            <ul className="small">
              {methodFlows(def).map((f) => (
                <li key={f.key}>
                  <strong>{f.name}</strong> : {flowText(f.spec, def)}
                </li>
              ))}
            </ul>
          </article>
        )}
      </Part>

      <Part id="sv-views" title="Vues" count={def.views.length}>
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
                {viewStartWords(def, v).length > 0 && <span className="muted small"> À l’ouverture : {viewStartWords(def, v).join(' · ')}</span>}
              </li>
            ))}
          </ul>
        )}
      </Part>

      <Part id="sv-dashboard" title="Tableau de bord" count={(def.dashboard?.cards ?? defaultDashboard(def)).length}>
        {def.dashboard ? (
          <ol data-dashboard="composed">
            {def.dashboard.cards.map((c, i) => (
              <li key={i}>
                {dashboardCardLabel(def, c)}
                {c.kind === 'chart' && <span className="muted small"> — graphique</span>}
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
      </Part>

      <Part id="sv-phases" title="Étapes" count={def.phases.length}>
        {def.phases.length === 0 ? (
          <p className="muted">Aucune étape imposée.</p>
        ) : (
          <ol>
            {def.phases.map((p) => (
              <li key={p.key}>
                {p.label}
                {p.description && <span className="muted small"> — {p.description}</span>}
                {p.suggestedDurationDays && <span className="muted small"> · durée indicative : {p.suggestedDurationDays} jour{p.suggestedDurationDays > 1 ? 's' : ''}{interpretMethod(def).durationUnit === 'work' ? ' de travail' : ''} (date de jalon suggérée, jamais imposée)</span>}
                {p.endField && <span className="muted small"> · fin reprise de la fiche : {def.projectFields.find((f) => f.key === p.endField)?.label ?? p.endField}</span>}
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
      </Part>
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
  if (record.origin === 'imported') return `Ajoutée à cet Espace de travail le ${formatDateTime(record.publishedAt ?? record.createdAt)}`;
  if (record.publishedAt) return `Publiée le ${formatDateTime(record.publishedAt)}${record.publishedBy ? ` par ${record.publishedBy}` : ''}`;
  return `Brouillon créé le ${formatDateTime(record.createdAt)}${record.createdBy ? ` par ${record.createdBy}` : ''}`;
}

const projectsCount = (n: number): string => (n === 0 ? 'aucun projet' : n === 1 ? '1 projet' : `${n} projets`);

/** Lignes « nom affiché → nom court » des « Détails techniques » : le projet, puis chaque type et ses champs. */
function technicalRows(def: MethodDefinition): { scope: string; label: string; key: string }[] {
  return [
    ...def.projectFields.map((f) => ({ scope: 'Champ du projet', label: f.label, key: f.key })),
    ...def.objectTypes.flatMap((t) => [
      { scope: 'Type d’élément', label: t.label, key: t.key },
      ...t.fields.map((f) => ({ scope: `Champ du type ${t.label}`, label: f.label, key: f.key })),
    ]),
  ];
}

/** Noms internes de la version (NOV-14) : jamais montrés d'emblée, rangés ici, replié. */
export function TechnicalDetails({ record }: { record: MethodVersionRecord }) {
  const rows = technicalRows(record.definition);
  return (
    <details className="studio-details studio-lecture-technique" data-method-technical>
      <summary>Détails techniques</summary>
      <dl className="studio-lecture-dl small">
        <dt>Nom court de la méthode</dt>
        <dd>
          <code className="studio-key">{record.key}</code>
        </dd>
        <dt>Version</dt>
        <dd>{record.version}</dd>
      </dl>
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="table small">
            <caption className="sr-only">Noms courts des types et des champs</caption>
            <thead>
              <tr>
                <th scope="col">Où</th>
                <th scope="col">Nom affiché</th>
                <th scope="col">Nom court</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.scope}</td>
                  <td>{r.label}</td>
                  <td>
                    <code className="studio-key">{r.key}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

/**
 * Résumé d'une version, juste sous le titre de sa page (DSA-20) : état, origine, « Publiée le … par … », nombre de projets,
 * « À quels projets », description, note de version et, archivée, le bandeau d'archivage.
 */
export function MethodOverview({ record }: { record: MethodVersionRecord }) {
  const extensionOrigin = useExtensionOrigins().method(record.key, record.version);
  return (
    <div className="studio-lecture-resume" data-method-overview>
      <p className="project-meta">
        <Badge tone={STATUS_TONES[record.status]}>{STATUS_LABELS[record.status]}</Badge>
        {/* Méthode prête à l'emploi : seulement si le contenu est exactement celui de la bibliothèque (stu-T3a). */}
        {record.origin === 'imported' && matchesLibrary(record.definition) ? <span data-origin="pret"><Badge>Prête à l’emploi</Badge></span> : <Badge>{ORIGIN_LABELS[record.origin]}</Badge>}
        {extensionOrigin && <span className="small muted" data-origin="extension">{extensionOrigin}</span>}
        <span className="small muted" data-method-authorship>
          {versionAuthorship(record)} · {projectsCount(record.projectCount)}
        </span>
      </p>
      {record.definition.description && <ShortText text={record.definition.description} testId="method-description" />}
      {record.appliesTo && <p data-applies-to>À quels projets : {record.appliesTo}</p>}
      {record.releaseNote && <p data-release-note>Note de version : {record.releaseNote}</p>}
      {record.deprecation && (
        <div className="banner banner-warning" role="status" data-deprecation>
          Archivée le {formatDateTime(record.deprecation.at)} par {record.deprecation.by} : {record.deprecation.reason}. Elle n’est plus proposée pour les nouveaux projets ni
          comme cible d’un changement de version ; les projets qui l’utilisent continuent de fonctionner.
        </div>
      )}
    </div>
  );
}

/** Contenu de la version, sous son résumé et ses actions : simulation, modèles de documents, parties repliées, détails techniques. */
export function MethodViewer({ record }: { record: MethodVersionRecord }) {
  const report = simulateMethod(record.definition);
  return (
    <>
      <details className="studio-details">
        <summary>Simulation : {report.warnings === 0 ? 'aucune alerte' : plural(report.warnings, 'alerte', 'alertes')}</summary>
        <FindingsList findings={report.findings} />
      </details>
      {/* D-356 : modèles de documents fournis qui attendent une information que la méthode ne fournit pas. */}
      <DeliverableGaps def={record.definition} />
      <MethodDefinitionView def={record.definition} />
      <TechnicalDetails record={record} />
    </>
  );
}
