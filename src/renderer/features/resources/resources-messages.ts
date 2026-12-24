/**
 * Textes et petites règles d'écran de l'onglet « Ressources » et de la fiche ressource (BAO-5, UC-18). Fonctions pures : essayées sans
 * écran. Vocabulaire : une ressource est une personne de la liste des personnes ; on parle de taux, de part, de charge et de coût
 * prévus — jamais d'évaluation, de classement ni de comparaison entre personnes.
 */
import type { AssignmentPart, LeftoverWork, PersonRate, ProjectResources } from '../../../core/contracts/api/resources';
import { plural } from '../../../core/domain/text';
import { formatAmount, formatMoney } from '../../../core/finance/format';
import { rateText, REMOVED_PERSON_LABEL } from '../../../core/resources';

export const RESOURCES_TAB_LABEL = 'Ressources';

export const RESOURCES_INTRO =
  'Cet onglet sert à prévoir une charge et un coût : qui porte quelle part de la charge d’un élément, et ce que cette charge coûte au taux de chaque personne. Il ne note ni ne classe personne.';

export const RESOURCES_STATION_NOTE =
  'Les taux restent toujours sur cet ordinateur. Les affectations suivent un projet partagé avec votre équipe, mais elles ne sont pas dans le fichier d’un projet : passé à quelqu’un par fichier, il arrive sans elles.';

/** D-278 : ce qui attend une reprise, dit sans jugement sur la personne. */
export function leftoverText(w: LeftoverWork): string {
  const parts = [w.items > 0 ? plural(w.items, 'élément ouvert', 'éléments ouverts') : '', w.assignments > 0 ? plural(w.assignments, 'affectation', 'affectations') : ''].filter(Boolean);
  return `${w.name} n’a pas accès à ce projet et y garde du travail prévu : ${parts.join(' et ')}.`;
}

export const NOT_WRITABLE = 'Ce projet ne se modifie plus (clos, archivé, supprimé ou prêté) : les affectations se consultent seulement.';

export const REST_RULE =
  'Le total des parts ne dépasse pas 100 %. Le reste (100 % − total) reste sur la personne du champ « personne » de l’élément, sinon il est « sans ressource ».';

export const RATE_RULE =
  'Un taux vaut pour tous les projets. Il n’est appliqué à un projet que s’il est saisi dans l’unité de charge de sa méthode et dans la devise de son budget ; sinon il n’est ni appliqué ni converti. Il n’a pas de date d’effet : le coût prévu prend le taux actuel.';

/** « Marie Durand 60 %, Paul Petit 40 % » ; aucune part : « — ». */
export function partsText(parts: readonly AssignmentPart[]): string {
  return parts.length === 0 ? '—' : parts.map((p) => `${p.name ?? REMOVED_PERSON_LABEL} ${formatAmount(p.percent)} %`).join(', ');
}

/** « 40 % à Marie Durand », « 40 % sans ressource », ou rien quand tout est affecté. */
export function restText(rest: number, person: string | null, parts: readonly Pick<AssignmentPart, 'percent'>[] = []): string {
  // Deux personnes ont réparti le même élément au même moment, chacune sur son ordinateur : les deux saisies sont gardées.
  const over = Math.round(parts.reduce((n, p) => n + p.percent * 100, 0) - 10_000) / 100;
  if (over > 0) return `${formatAmount(over)} % de trop : revoyez les parts`;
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
  const base = `${formatMoney(cost.cost)} ${currency}`;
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

/** Lignes du tableau « Personnes » : chaque personne qui porte une charge, puis les personnes de la liste qui ont un taux sans charge. */
export interface PersonRow {
  key: string;
  personId: string | null;
  label: string;
  /** Nom écrit sur un élément, hors de la liste des personnes. */
  outside: boolean;
  load: number | null;
  rate: PersonRate | undefined;
  cost: { cost: number; unratedLoad: number } | null;
}

const rowKey = (p: { personId: string | null; name: string | null }): string => p.personId ?? (p.name !== null ? `n:${p.name}` : '-');

/**
 * La charge par personne vient du serveur (`loads`) : elle est recopiée, jamais recalculée ici. Le coût
 * rendu par le serveur est posé sur la même ligne.
 */
export function personRows(r: ProjectResources): PersonRow[] {
  const names = new Map(r.people.map((p) => [p.personId, p.name]));
  const rates = new Map(r.rates.map((x) => [x.personId, x]));
  const costs = new Map((r.cost?.people ?? []).map((p) => [rowKey(p), { cost: p.cost, unratedLoad: p.unratedLoad }]));
  const rows: PersonRow[] = r.loads.map((l) => ({
    key: rowKey(l),
    personId: l.personId,
    label: l.name ?? 'Sans ressource',
    outside: l.personId === null && l.name !== null,
    load: l.load,
    rate: l.personId ? rates.get(l.personId) : undefined,
    cost: costs.get(rowKey(l)) ?? null,
  }));
  for (const [id, rate] of rates) if (!rows.some((x) => x.personId === id)) rows.push({ key: id, personId: id, label: names.get(id) ?? id, outside: false, load: null, rate, cost: null });
  return rows;
}
