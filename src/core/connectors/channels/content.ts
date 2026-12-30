/**
 * Contenus proposés à l'envoi dans un canal (D-588) : point d'avancement, compte rendu publié, un élément, texte libre. Tout
 * vient des données du projet ; les règles sont celles du produit (tableau de bord pour les retards et les blocages, version
 * publiée pour le compte rendu). Fonctions pures.
 */
import { buildCommunicationContext, frenchDate, type ContextInput } from '../../communications/context';
import type { MinutesSection, MinutesVersion } from '../../contracts/api/meetings';
import type { Item } from '../../contracts/entities';
import type { MethodDefinition, RoleKey } from '../../contracts/method';
import { computeCockpit } from '../../domain/cockpit';
import { findState, findType, findWorkflow, roleDate, roleField } from '../../domain/method-model';
import { EMPTY_SECTION } from '../../meetings/minutes';
import { AI_SUMMARY_SECTION_KEY } from '../../meetings/spoken';
import { resolveRaidConfig } from '../../raid/config';
import type { AutoNotice } from './auto';
import { oneLine } from './text';

export interface ChannelSection {
  title: string | null;
  lines: string[];
  /** Une puce devant chaque ligne ; sinon texte suivi. */
  bullets: boolean;
}

export interface ChannelMessage {
  title: string;
  /** Ligne sous le titre (date, projet). */
  subtitle: string | null;
  sections: ChannelSection[];
  /** Vrai : rien ne peut être raccourci (texte de la personne) ; un message trop long est refusé. */
  whole: boolean;
  /** Avis automatique (D-1350) : les mêmes changements, en données, pour un autre outil. */
  changes?: AutoNotice[];
}

const MILESTONES_MAX = 5;
const TITLE_MAX = 140;

/** Fin prévue d'une étape du projet : un jalon aussi, comme au tableau de bord. */
export interface StepEnd {
  label: string;
  milestoneLabel: string;
  plannedEnd: string | null;
  passed: boolean;
}

export function progressMessage(p: { projectName: string; def: MethodDefinition; items: Item[]; today: string; calendarOf?: ContextInput['calendarOf']; steps?: readonly StepEnd[] }): ChannelMessage {
  const cockpit = computeCockpit(p.def, p.items, p.today);
  const c = buildCommunicationContext({ projectName: p.projectName, today: p.today, cockpit, calendarOf: p.calendarOf });
  const lines = (key: 'retards' | 'blocages'): ChannelSection => {
    const v = c[key];
    const items = v?.kind === 'list' ? (v.items ?? []) : [];
    const name = key === 'retards' ? 'En retard' : 'Bloqué';
    return { title: items.length ? `${name} (${items.length})` : name, lines: items.length ? items : [v?.kind === 'list' ? v.empty : ''], bullets: items.length > 0 };
  };
  const dated = p.items
    .filter((i) => {
      const category = findState(findWorkflow(p.def, i.typeKey), i.state)?.category ?? null;
      return !i.deletedAt && findType(p.def, i.typeKey)?.traits.includes('milestone') && category !== 'done' && category !== 'cancelled';
    })
    .map((i) => ({ item: i, date: roleDate(findType(p.def, i.typeKey), i.fields, 'date', 'due', 'start') }))
    .filter((x): x is { item: Item; date: string } => x.date !== null && x.date >= p.today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.item.ref.localeCompare(b.item.ref, 'fr', { numeric: true }))
    .map((x) => ({ date: x.date, line: `${x.item.ref} — ${oneLine(x.item.title)} (le ${frenchDate(x.date)})` }));
  // Une étape non franchie à temps n'est comptée dans aucun retard : elle reste ici, avec sa date dépassée.
  const steps = (p.steps ?? []).flatMap((x) => {
    if (x.passed || !x.plannedEnd) return [];
    const named = x.milestoneLabel.includes(x.label) ? '' : `, fin de l’étape « ${oneLine(x.label)} »`;
    return [{ date: x.plannedEnd, line: `${oneLine(x.milestoneLabel)}${named} (le ${frenchDate(x.plannedEnd)}${x.plannedEnd < p.today ? ', date dépassée' : ''})` }];
  });
  const milestones = [...steps, ...dated]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, MILESTONES_MAX)
    .map((x) => x.line);
  return {
    title: oneLine(`Point d’avancement — ${p.projectName}`, TITLE_MAX),
    subtitle: `Au ${frenchDate(p.today)}`,
    sections: [
      lines('blocages'),
      lines('retards'),
      { title: 'Prochains jalons', lines: milestones.length ? milestones : ['Aucun jalon à venir.'], bullets: milestones.length > 0 },
    ],
    whole: false,
  };
}

/**
 * Rubriques d'un compte rendu qui partent : décisions et actions validées, éléments suivis, résumé (celui de l'assistant, ou une
 * rubrique libre intitulée « Résumé », « Synthèse » ou « Conclusion »). Jamais les présences, les notes de séance, le texte parlé,
 * les propositions en attente ou rejetées, ni les points incertains : ils restent dans le compte rendu.
 */
const isSummary = (s: MinutesSection) => s.key === AI_SUMMARY_SECTION_KEY || (s.kind === 'free' && /r[ée]sum[ée]|synth[èe]se|conclusion/i.test(s.title));

export function minutesMessage(p: { projectName: string; meetingTitle: string; meetingDate: string | null; version: Pick<MinutesVersion, 'version' | 'sections'> }): ChannelMessage {
  const sections: ChannelSection[] = [];
  const kept = p.version.sections.filter((s) => s.kind === 'validated' || s.kind === 'items' || isSummary(s));
  const rank = (s: MinutesSection) => (isSummary(s) ? 0 : s.kind === 'validated' ? 1 : 2);
  for (const s of [...kept].sort((a, b) => rank(a) - rank(b))) {
    const lines = s.body
      .split('\n')
      .map((l) => oneLine(l.replace(/^\s*[-•*]\s+/, '')))
      .filter((l) => l !== '');
    if (!lines.length || (lines.length === 1 && lines[0] === EMPTY_SECTION)) continue;
    sections.push({ title: oneLine(s.title, TITLE_MAX), lines, bullets: s.kind === 'validated' || s.kind === 'items' });
  }
  if (!sections.length) sections.push({ title: null, lines: ['Aucune décision ni action dans ce compte rendu.'], bullets: false });
  return {
    title: oneLine(`Compte rendu — ${p.meetingTitle}`, TITLE_MAX),
    subtitle: [p.meetingDate ? `Réunion du ${frenchDate(p.meetingDate)}` : null, `projet ${oneLine(p.projectName, 120)}`, `version ${p.version.version}`].filter(Boolean).join(', '),
    sections,
    whole: false,
  };
}

/** Ce qu'une réunion a de plus qu'un autre élément : ses heures déjà écrites (`null` : journée entière) et la clé de son champ « Lieu ». */
export interface MeetingWords {
  hours: string | null;
  placeKey: string | null;
}

/** La date porte le libellé de son champ dans la méthode : une date de décision ou de réunion n'est pas une échéance. */
export function itemMessage(p: { projectName: string; def: MethodDefinition; item: Item; meeting?: MeetingWords | undefined }): ChannelMessage {
  const type = findType(p.def, p.item.typeKey);
  const state = findState(findWorkflow(p.def, p.item.typeKey), p.item.state)?.label;
  // Réunion : la même date que l'agenda, celle à laquelle ses heures se rapportent.
  // Décision : une fois prise, sa date ; avant, celle avant laquelle décider (son échéance, ou le champ que la méthode désigne).
  const decision = resolveRaidConfig(p.def).config?.decisions?.find((d) => d.typeKey === p.item.typeKey);
  const roles: RoleKey[] = p.meeting ? ['date', 'start', 'due'] : decision ? ['date', 'due'] : ['due', 'date'];
  const role = roles.find((r) => roleDate(type, p.item.fields, r) !== null);
  const limitField = role ? undefined : type?.fields.find((f) => f.key === decision?.dueField && f.type === 'date');
  const limit = limitField ? p.item.fields[limitField.key] : null;
  const date = role
    ? `${oneLine(roleField(type, role)?.label ?? 'Date')} : ${[frenchDate(roleDate(type, p.item.fields, role)!), p.meeting?.hours].filter(Boolean).join(', ')}`
    : limitField && typeof limit === 'string' && limit
      ? `${oneLine(limitField.label)} : ${frenchDate(limit)}`
      : '';
  const placeField = p.meeting?.placeKey ? type?.fields.find((f) => f.key === p.meeting!.placeKey) : undefined;
  const place = placeField ? p.item.fields[placeField.key] : null;
  const who = type?.roles?.assignee ? [p.item.fields[type.roles.assignee]].flat().filter((x): x is string => typeof x === 'string' && x.trim() !== '') : [];
  const lines = [
    state ? `Statut : ${state}` : '',
    date,
    placeField && typeof place === 'string' && place.trim() ? `${oneLine(placeField.label)} : ${oneLine(place)}` : '',
    who.length ? `${oneLine(roleField(type, 'assignee')?.label ?? 'Responsable')} : ${oneLine(who.join(', '))}` : '',
  ].filter(Boolean);
  return {
    title: oneLine(`${p.item.ref} — ${p.item.title}`, TITLE_MAX),
    subtitle: `${type?.label ?? 'Élément'}, projet ${oneLine(p.projectName, 120)}`,
    sections: lines.length ? [{ title: null, lines, bullets: true }] : [],
    whole: false,
  };
}

export function textMessage(p: { projectName: string; text: string }): ChannelMessage {
  return { title: oneLine(p.projectName, TITLE_MAX), subtitle: null, sections: [{ title: null, lines: p.text.replace(/\r\n?/g, '\n').trim().split('\n').map((l) => l.trimEnd()), bullets: false }], whole: true };
}
