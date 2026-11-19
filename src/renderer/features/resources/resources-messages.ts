/**
 * Textes et petites règles d'écran de l'onglet « Ressources » et de la fiche ressource (BAO-5, UC-18). Fonctions pures : essayées sans
 * écran. Vocabulaire : une ressource est une personne de la liste des personnes ; on parle de taux, de part, de charge et de coût
 * prévus — jamais d'évaluation, de classement ni de comparaison entre personnes.
 */
import type { AssignmentPart, PersonRate, ProjectResources } from '../../../core/contracts/api/resources';
import { formatAmount } from '../../../core/finance/format';
import { rateText, REMOVED_PERSON_LABEL } from '../../../core/resources';

export const RESOURCES_TAB_LABEL = 'Ressources';

export const RESOURCES_INTRO =
  'Cet onglet sert à prévoir une charge et un coût : qui porte quelle part de la charge d’un élément, et ce que cette charge coûte au taux de chaque personne. Il ne note ni ne classe personne.';

export const RESOURCES_STATION_NOTE =
  'Les taux et les affectations sont enregistrés sur ce poste seulement : ils ne sont ni dans le fichier d’un projet ni envoyés aux autres postes. Un projet ouvert sur un autre poste n’a ni taux ni affectations.';

export const NO_RATE_ACCESS =
  'Les taux et les coûts ne sont visibles que de l’Administrateur et du Responsable de projet de l’espace : vous voyez les affectations et la charge, sans taux ni coût.';

export const NO_READ_RIGHT = 'Vous n’avez pas le droit de lire les ressources de ce projet.';
export const NO_ASSIGN_RIGHT = 'Vous pouvez consulter les affectations ; vous n’avez pas le droit de les modifier.';
export const NOT_WRITABLE = 'Ce projet ne se modifie plus (clos, archivé, supprimé ou prêté) : les affectations se consultent seulement.';

export const REST_RULE =
  'Le total des parts ne dépasse pas 100 %. Le reste (100 % − total) reste sur la personne du champ « personne » de l’élément, sinon il est « sans ressource ».';

export const RATE_RULE =
  'Un taux vaut pour tous les projets. Il n’est appliqué à un projet que s’il est saisi dans l’unité de charge de sa méthode et dans la devise de son budget ; sinon il n’est ni appliqué ni converti. Il n’a pas de date d’effet : le coût prévu prend le taux actuel.';

export const CAPACITY_RULE =
  'Capacité appliquée dans la charge d’un projet : la capacité du projet, saisie dans son onglet « Charge ». La capacité partagée, saisie dans le portefeuille, ne s’applique qu’à la charge partagée. Cette fiche les montre seulement ; elles se modifient là où elles sont saisies.';

/** « Marie Durand 60 %, Paul Petit 40 % » ; aucune part : « — ». */
export function partsText(parts: readonly AssignmentPart[]): string {
  return parts.length === 0 ? '—' : parts.map((p) => `${p.name ?? REMOVED_PERSON_LABEL} ${formatAmount(p.percent)} %`).join(', ');
}

/** « 40 % à Marie Durand », « 40 % sans ressource », ou rien quand tout est affecté. */
export function restText(rest: number, person: string | null): string {
  if (rest <= 0) return 'aucun reste';
  return `${formatAmount(rest)} % ${person ? `à ${person} (champ « personne »)` : 'sans ressource'}`;
}

/** Taux d'une personne tel qu'on l'écrit dans un tableau : « 450 € par j », « deux taux, aucun appliqué », « — ». */
export function rateCellText(rate: PersonRate | undefined): string {
  if (!rate || rate.entries.length === 0) return '—';
  if (rate.conflict) return `${rate.entries.length === 2 ? 'deux' : rate.entries.length} taux depuis une fusion, aucun appliqué`;
  return rateText(rate.entries[0]!);
}

/** « 2 700 € » ; avec une charge sans taux : « 2 700 € (sur la charge qui a un taux ; 4 j sans taux) ». */
export function costText(cost: { cost: number; unratedLoad: number }, currency: string, unit: string): string {
  const base = `${formatAmount(cost.cost)} ${currency}`;
  return cost.unratedLoad > 0 ? `${base} (sur la charge qui a un taux ; ${formatAmount(cost.unratedLoad)} ${unit} sans taux)` : base;
}

/** Saisie d'un nombre à la française (« 450,5 ») ; `null` : vide ; `NaN` : illisible. */
export function parseAmount(text: string): number | null {
  const t = text.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return null;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
}

export interface DraftPart {
  personId: string;
  percent: string;
}

export type DraftCheck = { ok: true; parts: { personId: string; percent: number }[]; total: number } | { ok: false; message: string; total: number | null };

/** Contrôle d'écran des parts saisies (le serveur refait le sien) : lignes vides ignorées, total au plus 100 %. */
export function checkDraft(draft: readonly DraftPart[]): DraftCheck {
  const parts: { personId: string; percent: number }[] = [];
  for (const d of draft) {
    const percent = parseAmount(d.percent);
    if (d.personId === '' && percent === null) continue;
    if (d.personId === '') return { ok: false, message: 'Choisissez la personne de chaque part, ou videz la ligne.', total: null };
    if (percent === null || Number.isNaN(percent) || percent <= 0 || percent > 100) return { ok: false, message: 'Une part est un pourcentage supérieur à 0 et au plus égal à 100.', total: null };
    if (parts.some((p) => p.personId === d.personId)) return { ok: false, message: 'Une même personne est citée deux fois : donnez-lui une seule part.', total: null };
    parts.push({ personId: d.personId, percent });
  }
  const total = Math.round(parts.reduce((acc, p) => acc + p.percent * 100, 0)) / 100;
  if (total > 100) return { ok: false, message: `Le total des parts fait ${formatAmount(total)} % : il ne dépasse pas 100 %.`, total };
  return { ok: true, parts, total };
}

/** Lignes du tableau « Personnes » : chaque personne qui porte une charge ou un coût, puis les personnes de la liste qui ont un taux. */
export interface PersonRow {
  key: string;
  personId: string | null;
  label: string;
  load: number | null;
  rate: PersonRate | undefined;
  cost: { cost: number; unratedLoad: number } | null;
}

/**
 * Sans le droit du taux (`cost: null`), le serveur ne rend aucun coût : les lignes viennent alors des affectations et des champs
 * « personne » des éléments lus, avec la charge seule.
 */
export function personRows(r: ProjectResources): PersonRow[] {
  const names = new Map(r.people.map((p) => [p.personId, p.name]));
  const rates = new Map((r.rates ?? []).map((x) => [x.personId, x]));
  const rows: PersonRow[] = [];
  if (r.cost) {
    for (const p of r.cost.people) {
      rows.push({ key: p.personId ?? `n:${p.name ?? ''}`, personId: p.personId, label: p.name ?? 'Sans ressource', load: p.load, rate: p.personId ? rates.get(p.personId) : undefined, cost: { cost: p.cost, unratedLoad: p.unratedLoad } });
    }
    for (const [id, rate] of rates) if (!rows.some((x) => x.personId === id)) rows.push({ key: id, personId: id, label: names.get(id) ?? id, load: null, rate, cost: null });
    return rows;
  }
  const loads = new Map<string, { personId: string | null; label: string; load: number }>();
  const add = (personId: string | null, label: string, load: number) => {
    const key = personId ?? `n:${label}`;
    const row = loads.get(key);
    if (row) row.load += load;
    else loads.set(key, { personId, label, load });
  };
  const byName = new Map(r.people.map((p) => [p.name, p.personId]));
  for (const it of r.items) {
    if (it.load === null || it.done) continue;
    for (const p of it.parts) add(p.personId, p.name ?? 'Sans ressource', (it.load * p.percent) / 100);
    if (it.rest > 0) add(it.person ? byName.get(it.person) ?? null : null, it.person ?? 'Sans ressource', (it.load * it.rest) / 100);
  }
  return [...loads.entries()].map(([key, v]) => ({ key, personId: v.personId, label: v.label, load: Math.round(v.load * 100) / 100, rate: undefined, cost: null })).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
}
