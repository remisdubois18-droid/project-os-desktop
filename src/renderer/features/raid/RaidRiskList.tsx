/**
 * Chantier D3 de l'audit du 18/12/2026 (REG-02, TRV-13, PAR-07) : la section « Risques » du RAID s'ouvre sur une liste courte de
 * cinq colonnes (risque, niveau, responsable, échéance, état), les plus graves d'abord. La cotation détaillée (probabilité, impact,
 * calcul, champs de traitement) et la colonne « Traitement » (gestes de chaîne, D-288) passent dans un tableau replié sous la
 * liste ; la matrice aussi. Aucune règle nouvelle : niveaux et scores viennent du registre déjà lu (`risks.register`).
 */
import type { ReactNode } from 'react';
import { formatDateFr } from '../../../core/domain/dates';
import { findWorkflow } from '../../../core/domain/method-model';
import type { RaidRow, RaidSection } from '../../../core/raid';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import type { RiskLevels } from './raid-data';
import { LevelTag } from './RaidRiskMatrix';

/** Colonnes ajoutées au tableau détaillé (cotation du registre, puis « Traitement »). */
export type Extra = { head: string[]; cells: (r: RaidRow) => ReactNode[] };

/**
 * Risques du plus grave au moins grave (score du registre décroissant ; sans score à la fin). Tri stable : à score égal, l'ordre
 * reçu (date, puis référence) est gardé.
 */
export function byLevel(rows: readonly RaidRow[], scores: ReadonlyMap<string, number | null>): RaidRow[] {
  const score = (r: RaidRow) => scores.get(r.id) ?? null;
  return rows
    .map((r, i) => ({ r, i, s: score(r) }))
    .sort((a, b) => {
      if (a.s !== b.s) {
        if (a.s === null) return 1;
        if (b.s === null) return -1;
        return b.s - a.s;
      }
      return a.i - b.i;
    })
    .map((x) => x.r);
}

const none = <span className="muted">—</span>;

/** Liste courte : le titre ouvre la fiche ; « Niveau » seulement si le registre est lu (sinon rien n'est inventé). */
export function RiskList({ section, ctx, levels }: { section: RaidSection; ctx: ProjectContext; levels: RiskLevels | undefined }) {
  if (section.rows.length === 0) return <p className="muted small">Aucun risque dans cette sélection.</p>;
  const ready = levels?.status === 'ready' ? levels : null;
  return (
    <div className="table-wrap">
      <table className="table raid-table raid-risk-list" data-raid="liste-risques">
        <thead>
          <tr>
            <th scope="col">Risque</th>
            {ready && <th scope="col">Niveau</th>}
            <th scope="col">Responsable</th>
            <th scope="col">Échéance</th>
            <th scope="col">État</th>
          </tr>
        </thead>
        <tbody>
          {section.rows.map((r) => (
            <tr key={r.id} data-item-ref={r.ref}>
              <td className="raid-risk-title">
                <button type="button" className="link-button" aria-label={`${r.ref} ${r.title} — ouvrir la fiche`} onClick={() => ctx.openItem(r.id)}>
                  <span className="ref">{r.ref}</span> {r.title}
                </button>
              </td>
              {ready && (
                <td>
                  <LevelTag level={ready.levels.get(r.id)} />
                </td>
              )}
              <td>{r.assignee ?? none}</td>
              <td>{r.date ? formatDateFr(r.date) : none}</td>
              <td>
                <StateBadge workflow={findWorkflow(ctx.method.definition, r.typeKey)} state={r.state} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Tableau détaillé, replié sous la liste : référence, titre, puis cotation et traitement. Les lignes portent `data-risk-detail`
 * (et non `data-item-ref`) : un risque n'est compté qu'une fois dans la page, par la liste.
 */
export function RiskDetail({ section, ctx, extra }: { section: RaidSection; ctx: ProjectContext; extra: Extra }) {
  return (
    <div className="table-wrap">
      <table className="table raid-table" data-raid="detail-risques">
        <thead>
          <tr>
            <th scope="col">Réf.</th>
            <th scope="col">Titre</th>
            {extra.head.map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {section.rows.map((r) => (
            <tr key={r.id} data-risk-detail={r.ref}>
              <td className="ref">
                <button type="button" className="link-button" aria-label={`${r.ref} — ouvrir la fiche`} onClick={() => ctx.openItem(r.id)}>
                  {r.ref}
                </button>
              </td>
              <td>{r.title}</td>
              {extra.cells(r).map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
