/**
 * Marque « En retard » (R1 du chantier U, constat 5 de l'audit) : un élément ouvert dont l'échéance est passée. Le
 * calcul reste celui du noyau (`computeCockpit`, `src/core/domain/cockpit.ts`), jamais une seconde règle : on n'en
 * retient que la liste des éléments en retard. Le mot est toujours écrit, la couleur ne suffit pas.
 */
import type { Item } from '../../core/contracts/entities';
import type { MethodDefinition } from '../../core/contracts/method';
import { computeCockpit } from '../../core/domain/cockpit';
import { toIsoDate } from '../../core/domain/dates';
import { lateBy, lateShort, lateText, type Late } from '../../core/domain/late-days';
import { findState, findWorkflow } from '../../core/domain/method-model';
import { Sign } from './icons';
import { useLateCount } from './late-days';
import './late-note.css';

/** Identifiants des éléments en retard au jour donné (aujourd'hui par défaut), selon la règle du noyau. */
export function overdueIds(def: MethodDefinition, items: Item[], today: string = toIsoDate(new Date())): ReadonlySet<string> {
  return new Set(computeCockpit(def, items, today).overdue.map((e) => e.id));
}

/** Éléments bloqués (indicateur `blocked` du statut, règle du noyau) et le mot de leur statut. Un blocage se montre avant un retard. */
export function blockedWords(def: MethodDefinition, items: Item[], today: string = toIsoDate(new Date())): ReadonlyMap<string, string> {
  const ids = new Set(computeCockpit(def, items, today).blocked.map((e) => e.id));
  return new Map(items.filter((i) => ids.has(i.id)).map((i) => [i.id, findState(findWorkflow(def, i.typeKey), i.state)?.label ?? 'Bloqué']));
}

/** Pastille du blocage : la main et le mot du statut, en rouge. */
export function BlockedTag({ label }: { label: string }) {
  return (
    <span className="badge badge-danger blocked-tag" data-blocked="true">
      <Sign kind="blocked" />
      {label}
    </span>
  );
}

interface LateProps {
  due?: string | undefined;
  /** Personne responsable : ses jours de travail comptent (D-620) ; sans elle, ceux de l'équipe. */
  who?: string | null | undefined;
  /** À donner hors des écrans d'un seul projet. */
  projectId?: string | undefined;
}

/** Pastille « En retard », à placer à côté du statut ou du titre. Avec l'échéance (`due`), l'œil lit « 12 j de retard », jamais la phrase entière : elle prenait la place du titre (D-1509) ; elle est au survol et dite au lecteur d'écran. */
export function OverdueTag({ compact = false, ...late }: LateProps & { compact?: boolean }) {
  return (
    <span className={compact ? 'badge badge-late overdue-tag overdue-tag-compact' : 'badge badge-late overdue-tag'} data-overdue="true">
      <LateWords {...late} short />
    </span>
  );
}

/** Retard écrit sous une date, dans un tableau : « 12 j de retard », en ambre sur tous les écrans (D-1509) ; la phrase entière au survol et à la lecture. */
export function LateNote({ late }: { late: Late }) {
  const { days, word } = lateShort(late);
  return (
    <div className="small late-note" title={lateText(late)}>
      <span aria-hidden="true">{late.days > 0 ? `${days} ${word}` : lateText(late)}</span>
      <span className="sr-only">{lateBy('En retard', late)}</span>
    </div>
  );
}

/** « 12 jours de retard » pour l'œil, « En retard de 12 jours » pour la lecture ; sans échéance passée, « En retard » pour les deux. `short` : « 12 j de retard », la phrase au survol. */
export function LateWords({ due, who, projectId, today = toIsoDate(new Date()), short = false }: LateProps & { today?: string; short?: boolean }) {
  const count = useLateCount();
  const late = due ? count(due, today, who, projectId) : null;
  const days = late?.days ?? 0;
  return (
    <>
      {late && days > 0 && !short && <span aria-hidden="true">{lateText(late)}</span>}
      {late && days > 0 && short && (
        <span aria-hidden="true" className="late-short" title={lateText(late)}>
          <Sign kind="late" />
          {lateShort(late).days} <span className="late-short-word">{lateShort(late).word}</span>
        </span>
      )}
      <span className={days > 0 ? 'sr-only' : undefined}>{late ? lateBy('En retard', late) : 'En retard'}</span>
    </>
  );
}
