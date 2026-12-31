/**
 * Matrice probabilité × impact de la section « Risques » du RAID (UC-17). Audit US-020 (FUN-10) : l'onglet « Risques » est fusionné dans
 * le RAID, un seul lieu pour les risques. La matrice vient du registre déjà lu (`risks.register`, tous les états, `loadRiskLevels`) et ne
 * garde que les risques affichés par la section : la matrice et la liste portent toujours sur la même sélection. Les niveaux sont colorés
 * ET étiquetés ; chaque case indique son effectif et donne accès à la fiche de chacun de ses risques.
 */
import { useState } from 'react';
import type { RiskMatrix, RiskRegister, RiskRow } from '../../../core/contracts/api/risks';
import { matrixAfter } from '../../../core/risks/register';
import { LevelTag, levelStyle } from '../../components/risk-level';
import { plural } from '../../components/text';
import { FormField } from '../../components/ui';
import type { ProjectContext } from '../types';
import './risk-matrix.css';

const MAX_REFS_IN_CELL = 4;

/** Choix du type de risque, seulement si la méthode en configure plusieurs (chacun a ses échelles). */
export function RiskTypeChoice({ register, onChange }: { register: RiskRegister; onChange: (typeKey: string) => void }) {
  if (register.types.length < 2) return null;
  return (
    <FormField label="Type de risque de la matrice" htmlFor="raid-risk-type">
      <select id="raid-risk-type" value={register.typeKey ?? ''} onChange={(e) => onChange(e.target.value)}>
        {register.types.map((t) => (
          <option key={t.typeKey} value={t.typeKey}>
            {t.label}
          </option>
        ))}
      </select>
    </FormField>
  );
}

function Matrix({ register, matrix, rows, shown, ctx }: { register: RiskRegister; matrix: RiskMatrix; rows: Map<string, RiskRow>; shown: ReadonlySet<string>; ctx: ProjectContext }) {
  const impactsDesc = [...matrix.impacts].reverse();
  const cellOf = (p: string, i: string) => matrix.cells.find((c) => c.probability === p && c.impact === i)!;
  const unrated = matrix.unratedIds.filter((id) => shown.has(id));
  const toRate = (
    <div data-risks="non-cotes">
      {/* UXE-23 : ces risques sont déjà dans le tableau ; le nombre suffit, la liste s'ouvre. */}
      {unrated.length === 0 ? (
        <strong>Non cotés : 0</strong>
      ) : (
        <details>
          <summary>
            <strong>Non cotés : {unrated.length}</strong>
          </summary>
          <ul className="risks-inline-list">
            {unrated.map((id) => {
              const r = rows.get(id)!;
              return (
                <li key={id}>
                  <button type="button" className="link-button" onClick={() => ctx.openItem(id)}>
                    {r.ref} {r.title}
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
  // D-1187 : aucun risque à placer : la matrice vide laisse place à ce qu'il reste à coter.
  if (unrated.length > 0 && !matrix.cells.some((c) => c.itemIds.some((id) => shown.has(id))))
    return (
      <div data-risks="matrice-vide">
        {toRate}
        <p className="small muted">
          Donnez {matrix.probabilityLabel.toLowerCase()} et {matrix.impactLabel.toLowerCase()} à un risque : la matrice paraîtra ici.
        </p>
      </div>
    );
  return (
    <div data-risks="matrice">
      <h3 className="raid-matrix-title">
        Matrice {matrix.probabilityLabel.toLowerCase()} × {matrix.impactLabel.toLowerCase()}
      </h3>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Matrice des risques">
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
                  const refs = c.itemIds.filter((id) => shown.has(id)).map((id) => rows.get(id)!).filter(Boolean);
                  const n = refs.length;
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
                      {/* D-336 (RGAA 7.1) : un `aria-label` sur un simple `div` n'est pas lu ; le nombre et la case sont dits par du texte. */}
                      <div className="risks-cell-count">
                        {n === 0 ? <span aria-hidden="true">—</span> : plural(n, 'risque', 'risques')}
                        <span className="sr-only">{`${n === 0 ? 'aucun risque' : ''} : ${i.label} et ${p.label}`}</span>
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
                          {refs.length > MAX_REFS_IN_CELL && <li className="small muted">+ {refs.length - MAX_REFS_IN_CELL} (voir la liste)</li>}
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
        {toRate}
        <div className="risks-legend" role="group" aria-label="Légende des niveaux">
          <strong>Niveaux :</strong>
          <ul className="risks-inline-list">
            {register.legend.map((l) => (
              <li key={l.key}>
                <LevelTag level={l} /> <span className="small muted">(criticité ≥ {l.min})</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * Matrice, anomalies de cotation et explication du calcul, pour les risques affichés par la section (`shownIds`). Rien si le registre
 * n'a pas de matrice (échelles absentes) : la liste reste seule.
 */
export function RaidRiskMatrix({
  register,
  rows,
  shownIds,
  after,
  ctx,
}: {
  register: RiskRegister;
  rows: Map<string, RiskRow>;
  shownIds: readonly string[];
  /** D-570 : case après traitement, par risque ; le choix « avant / après » n'est montré que si un risque affiché en a une. */
  after?: ReadonlyMap<string, { probability: string; impact: string }>;
  ctx: ProjectContext;
}) {
  // Une opportunité n'est pas une menace : elle est dans la liste, pas dans la matrice.
  const shown = new Set(shownIds.filter((id) => !rows.get(id)?.opportunity));
  const placed = new Map([...(after ?? [])].filter(([id]) => shown.has(id) && rows.get(id)?.typeKey === register.typeKey));
  const [showAfter, setShowAfter] = useState(false);
  const isAfter = showAfter && placed.size > 0;
  return (
    <div className="raid-risk-matrix">
      {register.issues.length > 0 && (
        <div className="banner banner-warning" role="status" data-risks="anomalies">
          <strong>Cotation incomplète : vérifiez la configuration de la méthode.</strong>
          <ul>
            {register.issues.map((i, k) => (
              <li key={k}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}
      {/* Audit de simplicité (S3, « rien de vide ») : pas de matrice sans aucun risque affiché. */}
      {placed.size > 0 && (
        <div className="view-choice" role="group" aria-label="Moment montré par la matrice">
          <button type="button" className="btn btn-secondary btn-sm" aria-pressed={!isAfter} onClick={() => setShowAfter(false)}>
            Avant traitement
          </button>
          <button type="button" className="btn btn-secondary btn-sm" aria-pressed={isAfter} onClick={() => setShowAfter(true)}>
            Après traitement
          </button>
        </div>
      )}
      {register.matrix && shown.size > 0 && <Matrix register={register} matrix={isAfter ? matrixAfter(register.matrix, placed) : register.matrix} rows={rows} shown={shown} ctx={ctx} />}
      <details className="risks-explain" data-risks="explications">
        <summary>Comment la cotation et le niveau sont calculés</summary>
        <ul>
          {/* Les deux premières phrases du registre (cotation, niveau) ; la sélection est celle de la section, dite ici. */}
          {register.explanations.slice(0, 2).map((e, k) => (
            <li key={k}>{e}</li>
          ))}
          <li>La matrice et la liste portent sur les mêmes risques : ceux de la sélection choisie en haut de la page.</li>
        </ul>
      </details>
    </div>
  );
}
