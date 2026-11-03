/**
 * Onglet « Risques » d'un projet (UC-17) : matrice probabilité × impact et registre, issus d'un seul appel
 * `risks.register` (même sélection, mêmes identifiants). Les niveaux sont colorés ET étiquetés ; chaque case
 * indique son effectif et donne accès à la fiche de chacun de ses risques.
 */
import { useMemo, useState, type CSSProperties } from 'react';
import type { RiskLevelRef, RiskMatrix, RiskRegister, RiskRow, RiskScope } from '../../../core/contracts/api/risks';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { plural } from '../../components/text';
import { projectWritable } from '../../../core/domain/project-writable';

const MAX_REFS_IN_CELL = 4;

function levelStyle(level: RiskLevelRef | null): CSSProperties | undefined {
  return level?.color ? ({ '--risks-level-color': level.color } as CSSProperties) : undefined;
}

/** Niveau : pastille de couleur (décorative) + libellé toujours écrit. */
export function LevelTag({ level }: { level: RiskLevelRef | null }) {
  if (!level) return <span className="muted small">Non classé</span>;
  return (
    <span className="risks-level" data-level={level.key} style={levelStyle(level)}>
      <span className="risks-swatch" aria-hidden="true" />
      {level.label}
    </span>
  );
}

function Matrix({ reg, matrix, rowsById, ctx }: { reg: RiskRegister; matrix: RiskMatrix; rowsById: Map<string, RiskRow>; ctx: ProjectContext }) {
  const impactsDesc = [...matrix.impacts].reverse();
  const cellOf = (p: string, i: string) => matrix.cells.find((c) => c.probability === p && c.impact === i)!;
  return (
    <section className="risks-block" aria-labelledby="risks-matrix-title" data-risks="matrice">
      <h2 id="risks-matrix-title">Matrice {matrix.probabilityLabel.toLowerCase()} × {matrix.impactLabel.toLowerCase()}</h2>
      <div className="table-wrap">
        <table className="risks-matrix">
          <caption className="sr-only">
            Effectif des risques par case : lignes = {matrix.impactLabel}, colonnes = {matrix.probabilityLabel}. Chaque case indique son niveau et
            son nombre de risques.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="risks-corner">
                {matrix.impactLabel} ↓ / {matrix.probabilityLabel} →
              </th>
              {matrix.probabilities.map((p) => (
                <th scope="col" key={p.key}>
                  {p.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {impactsDesc.map((i) => (
              <tr key={i.key}>
                <th scope="row">{i.label}</th>
                {matrix.probabilities.map((p) => {
                  const c = cellOf(p.key, i.key);
                  const n = c.itemIds.length;
                  const refs = c.itemIds.map((id) => rowsById.get(id)!).filter(Boolean);
                  return (
                    <td
                      key={p.key}
                      className={`risks-cell ${c.level?.color ? 'risks-cell-colored' : ''} ${n ? 'risks-cell-filled' : ''}`}
                      style={levelStyle(c.level)}
                      data-probability={p.key}
                      data-impact={i.key}
                      data-count={n}
                      data-level={c.level?.key ?? ''}
                    >
                      <div className="risks-cell-head">
                        <span className="risks-cell-level">{c.level ? c.level.label : 'Non classé'}</span>
                        {c.score !== null && <span className="small muted"> · {c.score}</span>}
                      </div>
                      <div className="risks-cell-count" aria-label={`${plural(n, 'risque', 'risques')} : ${i.label} et ${p.label}`}>
                        {n === 0 ? '—' : plural(n, 'risque', 'risques')}
                      </div>
                      {refs.length > 0 && (
                        <ul className="risks-cell-refs">
                          {refs.slice(0, MAX_REFS_IN_CELL).map((r) => (
                            <li key={r.id}>
                              <button type="button" className="link-button" title={r.title} aria-label={`${r.ref} ${r.title} — ouvrir la fiche`} onClick={() => ctx.openItem(r.id)}>
                                {r.ref}
                              </button>
                            </li>
                          ))}
                          {refs.length > MAX_REFS_IN_CELL && <li className="small muted">+ {refs.length - MAX_REFS_IN_CELL} (voir le registre)</li>}
                        </ul>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="risks-under-matrix">
        <div data-risks="non-cotes">
          <strong>Non cotés : {matrix.unratedIds.length}</strong>
          {matrix.unratedIds.length > 0 && (
            <ul className="risks-inline-list">
              {matrix.unratedIds.map((id) => {
                const r = rowsById.get(id)!;
                return (
                  <li key={id}>
                    <button type="button" className="link-button" onClick={() => ctx.openItem(id)}>
                      {r.ref} {r.title}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="risks-legend" aria-label="Légende des niveaux">
          <strong>Niveaux :</strong>
          <ul className="risks-inline-list">
            {reg.legend.map((l) => (
              <li key={l.key}>
                <LevelTag level={l} /> <span className="small muted">(criticité ≥ {l.min})</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Register({ reg, ctx }: { reg: RiskRegister; ctx: ProjectContext }) {
  const workflow = reg.typeKey ? findWorkflow(ctx.method.definition, reg.typeKey) : undefined;
  const matrix = reg.matrix;
  return (
    <section className="risks-block" aria-labelledby="risks-register-title" data-risks="registre">
      <h2 id="risks-register-title">Registre ({reg.rows.length})</h2>
      {reg.rows.length === 0 ? (
        <p className="muted small">Aucun risque dans cette sélection.</p>
      ) : (
        <div className="table-wrap">
          <table className="table risks-register">
            <thead>
              <tr>
                <th scope="col">Réf.</th>
                <th scope="col">Titre</th>
                <th scope="col">Statut</th>
                <th scope="col">{matrix?.probabilityLabel ?? 'Probabilité'}</th>
                <th scope="col">{matrix?.impactLabel ?? 'Impact'}</th>
                <th scope="col">{reg.scoreLabel}</th>
                <th scope="col">Niveau</th>
                {reg.ownerLabel && <th scope="col">{reg.ownerLabel}</th>}
                {reg.treatmentColumns.map((c) => (
                  <th scope="col" key={c.key}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reg.rows.map((r) => (
                <tr key={r.id} data-item-ref={r.ref}>
                  <td className="ref">{r.ref}</td>
                  <td>
                    <button type="button" className="link-button" onClick={() => ctx.openItem(r.id)}>
                      {r.title}
                    </button>
                  </td>
                  <td>
                    <StateBadge workflow={workflow} state={r.state} />
                  </td>
                  <td>{r.probability?.label ?? <span className="muted">—</span>}</td>
                  <td>{r.impact?.label ?? <span className="muted">—</span>}</td>
                  <td>{r.score ?? <span className="muted">—</span>}</td>
                  <td>
                    <LevelTag level={r.level} />
                  </td>
                  {reg.ownerLabel && <td>{r.owner ?? <span className="muted">—</span>}</td>}
                  {r.treatment.map((t) => (
                    <td key={t.key} className="risks-treatment">
                      {t.value || <span className="muted">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function RisksTab({ ctx }: { ctx: ProjectContext }) {
  const [typeKey, setTypeKey] = useState<string | undefined>(undefined);
  const [scope, setScope] = useState<RiskScope>('open');
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id);
  const q = useQuery(() => call('risks.register', { projectId: ctx.project.id, scope, ...(typeKey ? { typeKey } : {}) }), [ctx.project.id, typeKey, scope], concerns);
  const reg = q.data;
  const rowsById = useMemo(() => new Map((reg?.rows ?? []).map((r) => [r.id, r])), [reg]);

  if (q.error) return <ErrorBanner error={q.error} title="Impossible de calculer le registre des risques." />;
  if (!reg) return <Spinner />;
  if (!reg.configured) {
    return (
      <div data-risks="non-configure">
        <EmptyState title="Le module Risques n’est pas configuré pour cette méthode">
          <p>{reg.explanations[0]}</p>
          {reg.issues.length > 0 && (
            <ul>
              {reg.issues.map((i, k) => (
                <li key={k}>
                  <code>{i.path}</code> : {i.message}
                </li>
              ))}
            </ul>
          )}
          <p className="small">Un bloc « modules.risks » désigne les types de risque, les champs de probabilité, d’impact et de criticité, et les seuils de niveau.</p>
        </EmptyState>
      </div>
    );
  }
  const type = ctx.method.definition.objectTypes.find((t) => t.key === reg.typeKey);
  const writable = projectWritable(ctx.project);

  return (
    <div className="risks">
      <div className="risks-toolbar">
        {reg.types.length > 1 && (
          <FormField label="Type de risque" htmlFor="risks-type">
            <select id="risks-type" value={reg.typeKey ?? ''} onChange={(e) => setTypeKey(e.target.value)}>
              {reg.types.map((t) => (
                <option key={t.typeKey} value={t.typeKey}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField label="Sélection" htmlFor="risks-scope" hint="Le registre et la matrice portent toujours sur la même sélection.">
          <select id="risks-scope" value={scope} onChange={(e) => setScope(e.target.value as RiskScope)}>
            <option value="open">Risques ouverts</option>
            <option value="all">Tous les états (y compris terminés et annulés)</option>
          </select>
        </FormField>
        {type && writable && (
          <Button variant="primary" onClick={() => ctx.createItem(type.key)}>
            Nouvel élément : {type.label}
          </Button>
        )}
      </div>
      {reg.issues.length > 0 && (
        <div className="banner banner-warning" role="status" data-risks="anomalies">
          <strong>Cotation incomplète : vérifiez la configuration de la méthode.</strong>
          <ul>
            {reg.issues.map((i, k) => (
              <li key={k}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}
      {reg.matrix && <Matrix reg={reg} matrix={reg.matrix} rowsById={rowsById} ctx={ctx} />}
      <Register reg={reg} ctx={ctx} />
      <details className="risks-block risks-explain" data-risks="explications">
        <summary>Comment la cotation et le niveau sont calculés</summary>
        <ul>
          {reg.explanations.map((e, k) => (
            <li key={k}>{e}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
