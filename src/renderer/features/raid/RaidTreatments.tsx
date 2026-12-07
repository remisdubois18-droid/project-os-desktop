/**
 * Colonne « Traitement » de l'onglet RAID (mandat D-288, tranche X-Q ; CH-RA, S22) : pour un risque, ses actions et ses
 * problèmes reliés (lien `relates`), et les gestes « Créer une action de traitement » et « Le risque s’est réalisé » ; pour une
 * action ou un problème, le risque relié. Calcul : `computeTreatments` (noyau pur). Gestes : `LinkedCreate` (geste commun,
 * `components/linked-create.tsx`), montrés seulement si les droits sont à « oui » ET si le projet se modifie.
 *
 * Choix de la session, à confirmer : « Le risque s’est réalisé » crée un problème relié sans changer l'état du risque (Q22) ;
 * aucune notification n'est envoyée au sponsor (Q7) ; l'action n'a ni personne ni échéance préremplies.
 */
import type { ReactNode } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import type { RaidSectionKey } from '../../../core/raid/overview';
import { actionDraft, problemDraft, REALIZED_NOTE, type RaidTreatments, type TreatmentRef } from '../../../core/raid/treatments';
import { call } from '../../api/client';
import { LinkedCreate, type LinkedCall } from '../../components/linked-create';
import type { ProjectContext } from '../types';
import type { TreatmentData } from './raid-data';

export const TREATMENT_HEAD = 'Traitement';
export const TREATMENT_NO_LINKS = 'Votre compte ne peut pas lire les liens de ce projet : les traitements des risques ne sont pas affichés.';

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

function RiskCell(p: { ctx: ProjectContext; risk: Item; t: RaidTreatments; types: { actions: ObjectTypeDef[]; problems: ObjectTypeDef[] }; gestures: { create: boolean; undo: boolean } }) {
  const { ctx, risk, t, types, gestures } = p;
  const entry = t.byRisk.get(risk.id) ?? { actions: [], problems: [] };
  const def = ctx.method.definition;
  const several = (list: ObjectTypeDef[]) => list.length > 1;
  return (
    <div className="raid-treatment" data-raid="traitement">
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
      {gestures.create && (
        <div className="raid-treatment-actions">
          {types.actions.map((type) => (
            <LinkedCreate
              key={`a-${type.key}`}
              label={several(types.actions) ? `Créer une action de traitement (${type.label})` : 'Créer une action de traitement'}
              ariaLabel={several(types.actions) ? `Créer une action de traitement (${type.label}) pour ${risk.ref}` : `Créer une action de traitement pour ${risk.ref}`}
              sourceRef={risk.ref}
              canUndo={gestures.undo}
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
              label={several(types.problems) ? `Le risque s’est réalisé (${type.label})` : 'Le risque s’est réalisé'}
              ariaLabel={several(types.problems) ? `${risk.ref} : le risque s’est réalisé (${type.label})` : `${risk.ref} : le risque s’est réalisé`}
              sourceRef={risk.ref}
              canUndo={gestures.undo}
              note={REALIZED_NOTE}
              offered={entry.problems.length === 0}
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

/**
 * Colonne « Traitement » d'une section (risques, problèmes, actions) ; `undefined` : pas de colonne (liens non lus, ou section
 * sans chaîne). `writable` : projet modifiable ; sans lui, aucun geste, quelle que soit la donnée reçue.
 */
export function treatmentColumn(
  ctx: ProjectContext,
  section: RaidSectionKey,
  t: RaidTreatments | null,
  data: TreatmentData | undefined | null,
  types: { actions: ObjectTypeDef[]; problems: ObjectTypeDef[] },
  writable: boolean,
): { head: string[]; cells: (r: { id: string }) => ReactNode[] } | undefined {
  if (!t || !data?.links || section === 'decisions') return undefined;
  const byId = new Map(ctx.items.map((i) => [i.id, i]));
  const gestures = { create: writable && data.create, undo: writable && data.create && data.undo };
  if (section === 'risks') {
    return {
      head: [TREATMENT_HEAD],
      cells: (r) => {
        const risk = byId.get(r.id);
        return [risk ? <RiskCell ctx={ctx} risk={risk} t={t} types={types} gestures={gestures} /> : null];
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

/** Phrase de la section « Risques » quand les liens ne sont pas lus (aucune liste, aucun geste). */
export function TreatmentsNote({ data }: { data: TreatmentData | undefined | null }) {
  if (!data || data.links !== null) return null;
  return (
    <p className="small muted" data-raid="traitements-sans-droit">
      {TREATMENT_NO_LINKS}
    </p>
  );
}
