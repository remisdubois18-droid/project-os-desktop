/**
 * Colonne « Traitement » de l'onglet RAID (mandat D-288, tranche X-Q ; CH-RA, S22) : pour un risque, ses actions et ses
 * problèmes reliés (lien `relates`), et les gestes « Créer une action de traitement » et « Le risque s’est réalisé » ; pour une
 * action ou un problème, le risque relié. Calcul : `computeTreatments` (noyau pur). Gestes : `LinkedCreate` (geste commun,
 * `components/linked-create.tsx`), montrés seulement si le projet se modifie.
 *
 * Choix de la session, à confirmer : « Le risque s’est réalisé » crée un problème relié sans changer l'état du risque (Q22) ;
 * aucune notification n'est envoyée au sponsor (Q7) ; l'action n'a ni personne ni échéance préremplies.
 */
import type { ReactNode } from 'react';
import type { Item, Project } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import type { RaidSectionKey } from '../../../core/raid/overview';
import { actionDraft, ASSUMPTION_RISK_NOTE, assumptionCanBecomeRisk, problemDraft, REALIZED_NOTE, riskFromAssumptionDraft, type RaidTreatments, type TreatmentRef } from '../../../core/raid/treatments';
import type { RaidConfigState } from '../../../core/raid/config';
import { hasItemRight, itemRightNote } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { LinkedCreate, type LinkedCall } from '../../components/linked-create';
import type { ProjectContext } from '../types';

export const TREATMENT_HEAD = 'Traitement';
export const TREATMENT_NO_LINKS = 'Les liens de ce projet n’ont pas pu être lus : les traitements des risques ne sont pas affichés.';

const writeCall: LinkedCall = (m, p) => call(m, p as never) as never;

function Refs({ ctx, refs }: { ctx: Pick<ProjectContext, 'openItem'>; refs: TreatmentRef[] }) {
  return (
    <>
      {refs.map((r, i) => (
        <span key={r.id}>
          {i > 0 && ', '}
          <button type="button" className="link-button" onClick={() => ctx.openItem(r.id)}>
            {r.ref} {r.title}
          </button>
        </span>
      ))}
    </>
  );
}

type TeamInput = Pick<Project, 'teamRights'>;

export interface ChainTypes {
  actions: ObjectTypeDef[];
  problems: ObjectTypeDef[];
  risks: ObjectTypeDef[];
}

/** Ce que la cellule d'un risque lit du projet : l'onglet « RAID » et la fiche du risque (ERG-12) le fournissent. */
export type RiskCellContext = Pick<ProjectContext, 'openItem'> & { project: { id: string } & TeamInput; method: Pick<ProjectContext['method'], 'definition'> };

/** Créer relie aussi à l'élément d'origine, que l'appelant a déjà vérifié ; « Annuler » met à la corbeille. */
const linkedRights = (project: TeamInput, def: MethodDefinition, typeKey: string) => ({ offered: hasItemRight(project, def, typeKey), undoNote: itemRightNote(project, def, typeKey, 'delete') });

export function RiskCell(p: { ctx: RiskCellContext; risk: Item; t: RaidTreatments; types: ChainTypes; writable: boolean }) {
  const { ctx, risk, t, types } = p;
  const entry = t.byRisk.get(risk.id) ?? { actions: [], problems: [], assumptions: [] };
  const def = ctx.method.definition;
  const writable = p.writable && hasItemRight(ctx.project, def, risk.typeKey);
  const several = (list: ObjectTypeDef[]) => list.length > 1;
  return (
    <div className="raid-treatment" data-raid="traitement">
      {entry.assumptions.length > 0 && (
        <div>
          <span className="small muted">Hypothèse d’origine : </span>
          <Refs ctx={ctx} refs={entry.assumptions} />
        </div>
      )}
      {entry.actions.length === 0 && entry.problems.length === 0 && <span className="muted small">Aucun traitement relié</span>}
      {entry.actions.length > 0 && (
        <div>
          <span className="small muted">Actions : </span>
          <Refs ctx={ctx} refs={entry.actions} />
        </div>
      )}
      {entry.problems.length > 0 && (
        <div>
          <span className="small muted">Risque réalisé : </span>
          <Refs ctx={ctx} refs={entry.problems} />
        </div>
      )}
      {writable && (
        <div className="raid-treatment-actions">
          {types.actions.map((type) => (
            <LinkedCreate
              key={`a-${type.key}`}
              {...linkedRights(ctx.project, def, type.key)}
              label={several(types.actions) ? `Créer une action de traitement (${type.label})` : 'Créer une action de traitement'}
              ariaLabel={several(types.actions) ? `Créer une action de traitement (${type.label}) pour ${risk.ref}` : `Créer une action de traitement pour ${risk.ref}`}
              sourceRef={risk.ref}
              call={writeCall}
              onOpen={ctx.openItem}
              input={() => ({ projectId: ctx.project.id, sourceId: risk.id, draft: actionDraft(def, risk, type.key) })}
            />
          ))}
          {/* Toujours monté (relecture X-Q, S22) : quand le problème posé est relu, seul le bouton initial disparaît ; la
              confirmation, la phrase REALIZED_NOTE, « Ouvrir » et « Annuler » restent. */}
          {types.problems.map((type) => (
            <LinkedCreate
              key={`p-${type.key}`}
              {...linkedRights(ctx.project, def, type.key)}
              label={several(types.problems) ? `Le risque s’est réalisé (${type.label})` : 'Le risque s’est réalisé'}
              ariaLabel={several(types.problems) ? `${risk.ref} : le risque s’est réalisé (${type.label})` : `${risk.ref} : le risque s’est réalisé`}
              sourceRef={risk.ref}
              note={REALIZED_NOTE}
              offered={entry.problems.length === 0 && hasItemRight(ctx.project, def, type.key)}
              call={writeCall}
              onOpen={ctx.openItem}
              input={() => ({ projectId: ctx.project.id, sourceId: risk.id, draft: problemDraft(def, risk, type.key) })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Hypothèse : risques qui en sont issus, et geste « Transformer en risque » (statut « invalidée », projet modifiable). */
function AssumptionCell(p: { ctx: ProjectContext; assumption: Item; t: RaidTreatments; types: ChainTypes; writable: boolean; raid: RaidConfigState }) {
  const { ctx, assumption, t, types, raid } = p;
  const risks = t.risksOf.get(assumption.id) ?? [];
  const def = ctx.method.definition;
  const writable = p.writable && hasItemRight(ctx.project, def, assumption.typeKey);
  const offered = assumptionCanBecomeRisk(raid, assumption);
  return (
    <div className="raid-treatment" data-raid="hypothese-risque">
      {risks.length > 0 ? (
        <div>
          <span className="small muted">Risque issu : </span>
          <Refs ctx={ctx} refs={risks} />
        </div>
      ) : (
        <span className="muted small">Aucun risque relié</span>
      )}
      {writable && (
        <div className="raid-treatment-actions">
          {types.risks.map((type) => (
            <LinkedCreate
              key={`r-${type.key}`}
              {...linkedRights(ctx.project, def, type.key)}
              label={types.risks.length > 1 ? `Transformer en risque (${type.label})` : 'Transformer en risque'}
              ariaLabel={types.risks.length > 1 ? `Transformer ${assumption.ref} en risque (${type.label})` : `Transformer ${assumption.ref} en risque`}
              sourceRef={assumption.ref}
              note={ASSUMPTION_RISK_NOTE}
              offered={offered && risks.length === 0 && hasItemRight(ctx.project, def, type.key)}
              call={writeCall}
              onOpen={ctx.openItem}
              input={() => ({ projectId: ctx.project.id, sourceId: assumption.id, draft: riskFromAssumptionDraft(def, assumption, type.key) })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Colonne « Traitement » d'une section (risques, hypothèses, problèmes, actions) ; `undefined` : pas de colonne (liens non lus, ou section
 * sans chaîne). `writable` : projet modifiable ; sans lui, aucun geste.
 */
export function treatmentColumn(
  ctx: ProjectContext,
  section: RaidSectionKey,
  t: RaidTreatments | null,
  types: ChainTypes,
  writable: boolean,
  raid: RaidConfigState = { config: null, source: 'none', issues: [] },
): { head: string[]; cells: (r: { id: string }) => ReactNode[] } | undefined {
  if (!t || section === 'decisions') return undefined;
  const byId = new Map(ctx.items.map((i) => [i.id, i]));
  if (section === 'risks') {
    return {
      head: [TREATMENT_HEAD],
      cells: (r) => {
        const risk = byId.get(r.id);
        return [risk ? <RiskCell ctx={ctx} risk={risk} t={t} types={types} writable={writable} /> : null];
      },
    };
  }
  if (section === 'assumptions') {
    return {
      head: ['Risque'],
      cells: (r) => {
        const a = byId.get(r.id);
        return [a ? <AssumptionCell ctx={ctx} assumption={a} t={t} types={types} writable={writable} raid={raid} /> : null];
      },
    };
  }
  const label = section === 'actions' ? 'Traite : ' : 'Risque d’origine : ';
  return {
    head: [TREATMENT_HEAD],
    cells: (r) => {
      const risks = t.risksOf.get(r.id) ?? [];
      return [
        risks.length ? (
          <span data-raid="traitement">
            <span className="small muted">{label}</span>
            <Refs ctx={ctx} refs={risks.map((x) => ({ ...x }))} />
          </span>
        ) : (
          <span className="muted">—</span>
        ),
      ];
    },
  };
}

/** Phrase de la section « Risques » quand la lecture des liens a échoué (aucune liste, aucun geste). */
export function TreatmentsNote() {
  return (
    <p className="small muted" data-raid="traitements-non-lus">
      {TREATMENT_NO_LINKS}
    </p>
  );
}
