/**
 * Ce que Claude ou ChatGPT peut lire (D-741) : les projets ouverts à cette application, et eux seuls. Un projet fermé à l'application répond comme un
 * projet qui n'existe pas. Rien n'est écrit ici.
 *
 * Toujours lus : nom, code, étape et état du projet, ses comptes ; référence, type, titre, état, étape et dates des éléments. Avec l'accord de la
 * personne : textes longs, personnes, montants (`classValuesOf`, la même liste que l'assistant « Projet »). Jamais lus : notes privées, réunions,
 * commentaires, contenu des documents et des pièces jointes, connexions, clés, Journal, éléments à la corbeille, et tout autre champ.
 *
 * Une valeur ne sort qu'après masquage (`StableMask`), puis coupe : une coupe avant le masquage laisserait passer un bout de numéro.
 */
import { z } from 'zod';
import type { PortfolioOverview } from '../../../../core/contracts/api/portfolio';
import type { Item, Project, ProjectDetail } from '../../../../core/contracts/entities';
import { PosError } from '../../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../../core/contracts/method';
import { findState, findType, findWorkflow } from '../../../../core/domain/method-model';
import { searchFacts } from '../../../../core/domain/search-filters';
import { matchText } from '../../../../core/domain/search-text';
import { cutText, normalizeLabel } from '../../../../core/domain/text';
import { isClosedItem } from '../../../../core/domain/work-due';
import type { KnownData } from '../../../../core/providers/anonymize';
import { classNouns, DATA_CLASS_KEYS, type DataClassKey } from '../../../../core/providers/data-classes';
import { labelsIn, plainText, type StableMask } from '../../../../core/providers/reading/stable-mask';
import { READING_FORBIDDEN } from '../../../../core/providers/project-rules';
import { FOUND_MAX, PAGE_MAX, PAGE_SIZE, QUERY_MAX, READER_LABELS, type ReaderApp, type ReadToolName } from '../../../../core/providers/reading/tools';
import { boardMarks } from '../../../workspace/board-marks';
import type { WorkspaceSession } from '../../../workspace/session';
import { isOnlineForbidden } from '../project-rules';
import { classValuesOf } from '../contexts/classes';
import { FIELD_KINDS, openFields } from './open-fields';
import { datedMethod, itemDates, LATE_LABEL, limitOf } from '../contexts/item-dates';

export type ReadCall = (method: string, params: unknown) => Promise<unknown>;

/** Bornes d'une réponse, en signes. */
const LONG_MAX = 6_000;
const SHORT_MAX = 400;
export const ANSWER_MAX = 60_000;
const SEARCH_WORDS_MAX = 10;
/** Choix cités par champ à remplir. */
const CHOICES_MAX = 60;
/** Éléments masqués d'un coup pendant une recherche ; la main est rendue à l'application entre deux. */
const SEARCH_BATCH = 40;
const breathe = () => new Promise<void>((resolve) => setImmediate(resolve));

const STATUS = { active: 'en cours', closed: 'clôturé', archived: 'archivé' } as const;
export const UNKNOWN_PROJECT = 'Aucun projet ouvert à cette application ne porte cet identifiant. Appelez « projets » pour voir ceux qui le sont.';
export const NO_OPEN_PROJECT = 'Aucun projet n’est ouvert à cette application. La personne peut en ouvrir dans Project OS, partie « Paramètres », rubrique « Lecture par une IA ».';
const CUT = '\n(La réponse est coupée ici : demandez une page, un type ou un élément à la fois.)';

const id = z.string().trim().min(1).max(100);
const ARGS = {
  projets: z.strictObject({}),
  projet: z.strictObject({ projet: id }),
  elements: z.strictObject({ projet: id, type: z.string().trim().max(120).optional(), etat: z.enum(['ouverts', 'termines', 'tous']).default('ouverts'), en_retard: z.boolean().default(false), page: z.number().int().min(1).max(PAGE_MAX).default(1) }),
  element: z.strictObject({ projet: id, reference: z.string().trim().min(1).max(60) }),
  chercher: z.strictObject({ texte: z.string().trim().min(2).max(QUERY_MAX), projet: id.optional() }),
} as const;

/** Types qui se lisent : une réunion est un élément comme un autre pour la méthode, mais n'est jamais lue ici. */
export const readableTypes = (method: MethodDefinition): ObjectTypeDef[] => method.objectTypes.filter((t) => !t.traits.includes('meeting'));
/** Éléments qui se lisent, hors corbeille. Un élément d'un type que la méthode ne connaît plus n'en est pas. */
export function readableItems(s: WorkspaceSession, method: MethodDefinition, projectId: string): Item[] {
  const types = new Set(readableTypes(method).map((t) => t.key));
  return s.items.list({ projectId }).filter((i) => i.deletedAt === null && types.has(i.typeKey));
}

/** Refus dit à l'application ; ne nomme jamais ce qui n'est pas ouvert. */
export class ReadRefusal extends Error {}

export interface ReadScope {
  app: ReaderApp;
  projectIds: readonly string[];
  classes: readonly DataClassKey[];
  /** L'application peut proposer des changements (D-1140). */
  propose: boolean;
  /** Son accord couvre aussi les noms et les choix des autres champs (D-1356). */
  fields: boolean;
}
export interface ReadResult {
  text: string;
  projectIds: string[];
  items: number;
  /** Étiquettes montrées par cette réponse. */
  labels: string[];
}

/** Pourquoi un projet ne peut pas être ouvert à une application ; `null` : il peut l'être. */
export function openingRefusal(s: WorkspaceSession, p: Project): string | null {
  if (p.deletedAt) return 'Ce projet est à la corbeille.';
  if (p.status === 'archived') return 'Ce projet est archivé.';
  if (p.copy) return 'Ce projet est une copie partielle.';
  if (isOnlineForbidden(s, p.id)) return READING_FORBIDDEN;
  const team = s.teamRightsOf?.(s, p.id);
  if (team?.closed) return 'Ce projet de l’équipe ne vous est plus ouvert.';
  if (team && !team.owner) return 'Projet partagé : seule la personne responsable du projet peut l’ouvrir.';
  return null;
}

const said = (v: { label: string; value: string }): string => `${v.label} : ${v.value}`;

/** Texte en cours d'écriture : les mots de la réponse d'un côté, les valeurs à masquer de l'autre. */
class Draft {
  readonly #parts: (string | { value: number; max: number })[] = [];
  readonly #values: string[] = [];

  say(text: string): this {
    this.#parts.push(text);
    return this;
  }
  value(v: string, max = SHORT_MAX): this {
    this.#parts.push({ value: this.#values.push(v) - 1, max });
    return this;
  }
  render(mask: (values: readonly string[]) => string[]): string {
    // « | » sépare les informations d'un élément : un titre ne peut pas en ajouter une.
    const masked = mask(this.#values).map((v) => v.replace(/\|/g, '/'));
    const text = this.#parts.map((p) => (typeof p === 'string' ? p : shortened(masked[p.value]!, p.max))).join('');
    return text.length <= ANSWER_MAX ? text : cutText(text, ANSWER_MAX) + CUT;
  }
}
const shortened = (v: string, max: number): string => (v.length <= max ? v : `${cutText(v, max)}… (suite non lue)`);

interface OpenProject {
  project: Project;
  method: MethodDefinition;
}

interface Facts {
  open: boolean;
  late: boolean;
  dates: { role: string; value: string }[];
}

type Read = Omit<ReadResult, 'labels'>;

export class ProjectReading {
  readonly #mask: (values: readonly string[]) => string[];
  readonly #today: string;
  readonly #posed = new Set<string>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly call: ReadCall,
    private readonly scope: ReadScope,
    known: KnownData,
    mask: StableMask,
  ) {
    const shown = { people: scope.classes.includes('project.people'), amounts: scope.classes.includes('project.amounts') };
    this.#mask = (values) => mask.apply(values, known, shown, this.#posed);
    this.#today = s.today();
  }

  async run(name: Exclude<ReadToolName, 'proposer'>, raw: unknown): Promise<ReadResult> {
    const r = await this.#run(name, raw);
    return { ...r, labels: labelsIn(r.text).filter((l) => this.#posed.has(l)) };
  }
  async #run(name: Exclude<ReadToolName, 'proposer'>, raw: unknown): Promise<Read> {
    const parsed = ARGS[name].safeParse(raw ?? {});
    if (!parsed.success) throw new ReadRefusal(`Demande refusée : vérifiez ${parsed.error.issues.map((i) => (i.path.length ? `« ${String(i.path[0])} »` : 'les paramètres')).slice(0, 3).join(', ')}.`);
    switch (name) {
      case 'projets':
        return this.#projects();
      case 'projet':
        return this.#project((parsed.data as z.infer<typeof ARGS.projet>).projet);
      case 'elements':
        return this.#items(parsed.data as z.infer<typeof ARGS.elements>);
      case 'element':
        return this.#item(parsed.data as z.infer<typeof ARGS.element>);
      case 'chercher':
        return this.#search(parsed.data as z.infer<typeof ARGS.chercher>);
    }
  }

  async #open(projectId: string): Promise<OpenProject | null> {
    if (!this.scope.projectIds.includes(projectId)) return null;
    let detail: ProjectDetail;
    try {
      detail = (await this.call('projects.get', { id: projectId })) as ProjectDetail;
    } catch (e) {
      if (PosError.is(e) && e.code === 'NOT_FOUND') return null;
      throw e;
    }
    return openingRefusal(this.s, detail.project) === null ? { project: detail.project, method: detail.method.definition } : null;
  }
  async #required(projectId: string): Promise<OpenProject> {
    const p = await this.#open(projectId);
    if (!p) throw new ReadRefusal(UNKNOWN_PROJECT);
    return p;
  }
  async #all(): Promise<OpenProject[]> {
    const out: OpenProject[] = [];
    for (const projectId of this.scope.projectIds) {
      const p = await this.#open(projectId);
      if (p) out.push(p);
    }
    return out;
  }

  #heading(d: Draft, { project, method }: OpenProject): void {
    d.say('Projet : ').value(project.name);
    if (project.code) d.say(' | code : ').value(project.code);
    d.say(` | état : ${STATUS[project.status]}`);
    const phase = method.phases.find((p) => p.key === project.currentPhase);
    if (phase) d.say(' | étape : ').value(phase.label);
    d.say(` | identifiant : ${project.id}`);
  }

  async #projects(): Promise<Read> {
    const open = await this.#all();
    if (open.length === 0) return { text: NO_OPEN_PROJECT, projectIds: [], items: 0 };
    const d = new Draft().say(`Projets ouverts à ${READER_LABELS[this.scope.app]} : ${open.length}. Date du jour : ${this.#today}.\n${this.#classesLine()}`);
    for (const p of open) this.#heading(d.say('\n- '), p);
    return { text: d.render(this.#mask), projectIds: open.map((p) => p.project.id), items: 0 };
  }

  /** Ce qui manque est dit : l'application ne doit pas prendre un champ fermé pour un champ vide. */
  #classesLine(): string {
    const closed = DATA_CLASS_KEYS.filter((k) => !this.scope.classes.includes(k));
    return closed.length === 0 ? 'Textes longs, personnes et montants sont ouverts.' : `Non ouvert par la personne : ${classNouns(closed)}.`;
  }

  async #project(projectId: string): Promise<Read> {
    const p = await this.#required(projectId);
    const overview = (await this.call('portfolio.overview', { today: this.#today })) as PortfolioOverview;
    const row = overview.rows.find((r) => r.projectId === projectId);
    const items = this.#itemsOf(p);
    const d = new Draft();
    this.#heading(d, p);
    d.say(`\nDate du jour : ${this.#today}. ${this.#classesLine()}`);
    if (row) {
      const readable = new Set(items.map((i) => i.id));
      const count = (list: readonly { id: string }[]) => list.filter((i) => readable.has(i.id)).length;
      if (row.progress.applicable) d.say(`\nAvancement : ${row.progress.value.done} terminés sur ${row.progress.value.counted}`);
      if (row.nextMilestone.applicable && row.nextMilestone.value && (row.nextMilestone.value.item === null || readable.has(row.nextMilestone.value.item.id))) {
        const m = row.nextMilestone.value;
        d.say('\nProchain jalon : ').value(m.label).say(m.date ? ` le ${m.date}${m.late ? ', date dépassée' : ''}` : ', non daté');
      }
      if (row.overdue.applicable) d.say(`\nÉléments en retard : ${count(row.overdue.value)}`);
      if (row.blocked.applicable) d.say(`\nÉléments bloqués : ${count(row.blocked.value)}`);
      if (row.pendingDecisions.applicable) d.say(`\nDécisions en attente : ${count(row.pendingDecisions.value)}`);
      if (row.risks.applicable) d.say(`\nRisques ouverts : ${row.risks.value.open}`);
      // Les totaux, et le seul fait d'un dépassement, ne partent qu'avec les montants.
      if (row.budget.applicable && this.scope.classes.includes('project.amounts')) {
        const b = row.budget.value;
        const money = (n: number | null) => (n === null ? 'non renseigné' : `${n} ${b.currency}`);
        d.say(`\nBudget : prévu ${money(b.planned)}, commandé ${money(b.committed)}, payé ${money(b.actual)}${b.overrun ? ' ; dépassé' : ''}`);
      }
    }
    const marks = boardMarks(this.s, p.project);
    d.say('\nTypes d’éléments :');
    for (const type of this.#typesOf(p)) {
      const own = items.filter((i) => i.typeKey === type.key);
      if (own.length === 0) continue;
      d.say('\n- ').value(type.label).say(` : ${own.length}, dont ${own.filter((i) => !isClosedItem(p.method, i, marks.done.has(i.id))).length} ouverts`);
    }
    if (items.length === 0) d.say(' aucun pour l’instant.');
    return { text: d.render(this.#mask), projectIds: [projectId], items: 0 };
  }

  #typesOf(p: OpenProject): ObjectTypeDef[] {
    return readableTypes(p.method);
  }
  #itemsOf(p: OpenProject): Item[] {
    return readableItems(this.s, p.method, p.project.id);
  }

  #facts(p: OpenProject): (item: Item) => Facts {
    const marks = boardMarks(this.s, p.project);
    const dated = datedMethod(p.method);
    return (item) => {
      const { open, late } = searchFacts(p.method, item, this.#today, marks.done.has(item.id));
      return { open, late: open && (late || limitOf(dated, item, this.#today)?.late === true), dates: itemDates(dated, item, this.#today).dates };
    };
  }

  #line(d: Draft, p: OpenProject, item: Item, facts: Facts): void {
    d.say(`${item.ref} | `).value(findType(p.method, item.typeKey)?.label ?? item.typeKey).say(' | ').value(item.title);
    if (item.state) d.say(' | état : ').value(findState(findWorkflow(p.method, item.typeKey), item.state)?.label ?? item.state);
    const phase = p.method.phases.find((x) => x.key === item.phase);
    if (phase) d.say(' | étape : ').value(phase.label);
    for (const { role, value } of facts.dates) d.say(` | ${role} : ${value}`);
    if (facts.late) d.say(` | ${LATE_LABEL}`);
  }
  async #items(a: z.infer<typeof ARGS.elements>): Promise<Read> {
    const p = await this.#required(a.projet);
    let types: ReadonlySet<string> | null = null;
    if (a.type) {
      const wanted = normalizeLabel(a.type);
      types = new Set(this.#typesOf(p).filter((t) => normalizeLabel(t.label) === wanted || t.key === a.type).map((t) => t.key));
      if (types.size === 0) throw new ReadRefusal('Ce type d’élément n’existe pas dans ce projet. Appelez « projet » pour voir ses types.');
    }
    const factsOf = this.#facts(p);
    const all = this.#itemsOf(p)
      .filter((i) => types === null || types.has(i.typeKey))
      .map((item) => ({ item, facts: factsOf(item) }))
      .filter(({ facts }) => (a.etat === 'tous' || facts.open === (a.etat === 'ouverts')) && (!a.en_retard || facts.late));
    const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
    const shown = all.slice((a.page - 1) * PAGE_SIZE, a.page * PAGE_SIZE);
    const d = new Draft();
    this.#heading(d, p);
    d.say(`\nDate du jour : ${this.#today}. ${this.#classesLine()}\nÉléments trouvés : ${all.length}. Page ${a.page} sur ${pages}.`);
    for (const { item, facts } of shown) {
      this.#line(d.say('\n- '), p, item, facts);
      // Dans une liste, les textes longs sont laissés à « element ».
      this.#values(d, p, item, ['project.people', 'project.amounts'], ' | ');
    }
    if (a.page < pages) d.say(`\nSuite : page ${a.page + 1}.`);
    return { text: d.render(this.#mask), projectIds: [p.project.id], items: shown.length };
  }

  #values(d: Draft, p: OpenProject, item: Item, keys: readonly DataClassKey[], before: string): void {
    for (const v of classValuesOf(p.method, item.typeKey, item.fields)) {
      if (!keys.includes(v.key) || !this.scope.classes.includes(v.key) || !v.value.trim()) continue;
      // Libellé et valeur masqués ensemble : « Mot de passe » ou « Date de naissance » dit ce qui le suit.
      d.say(before).value(said(v), v.key === 'project.long-text' ? LONG_MAX : SHORT_MAX);
    }
  }

  async #item(a: z.infer<typeof ARGS.element>): Promise<Read> {
    const p = await this.#required(a.projet);
    const wanted = a.reference.toUpperCase();
    const item = this.#itemsOf(p).find((i) => i.ref.toUpperCase() === wanted);
    if (!item) throw new ReadRefusal('Aucun élément de ce projet ne porte cette référence.');
    const d = new Draft();
    this.#heading(d, p);
    this.#line(d.say('\n'), p, item, this.#facts(p)(item));
    this.#values(d, p, item, DATA_CLASS_KEYS, '\n');
    if (this.scope.propose) {
      const next = this.s.items.availableTransitions(item.id).map((t) => findState(findWorkflow(p.method, item.typeKey), t.to)?.label ?? t.to);
      for (const [i, label] of [...new Set(next)].entries()) d.say(i === 0 ? '\nÉtats possibles ensuite : ' : ', ').value(label);
      // Noms et choix seulement (D-1356) : la valeur d'un champ qui ne se lit pas n'est pas dite.
      for (const [i, f] of (this.scope.fields ? openFields(p.method, item.typeKey, this.scope.classes) : []).entries()) {
        d.say(i === 0 ? '\nAutres champs que « proposer » peut remplir (valeur actuelle non dite) :\n- ' : '\n- ').value(f.def.label).say(` (${FIELD_KINDS[f.def.type]}`);
        for (const [n, o] of f.options.slice(0, CHOICES_MAX).entries()) d.say(n === 0 ? ' : ' : ' ; ').value(o.label);
        d.say(f.options.length > CHOICES_MAX ? ' ; …)' : ')');
      }
    }
    d.say(`\n${this.#classesLine()}`);
    return { text: d.render(this.#mask), projectIds: [p.project.id], items: 1 };
  }

  /**
   * Un élément n'est rendu que si les mots cherchés sont encore dans ce qui en est montré, une fois masqué : la recherche ne peut donc pas servir à
   * deviner un nom ou un numéro caché.
   */
  async #search(a: z.infer<typeof ARGS.chercher>): Promise<Read> {
    const words = [...new Set(normalizeLabel(a.texte).split(' '))].filter(Boolean).slice(0, SEARCH_WORDS_MAX);
    if (words.length === 0) throw new ReadRefusal('Demande refusée : vérifiez « texte ».');
    const open = a.projet === undefined ? await this.#all() : [await this.#required(a.projet)];
    const found: { p: OpenProject; item: Item; extract: string }[] = [];
    let more = false;
    const holds = (parts: readonly string[]) => {
      const text = normalizeLabel(parts.join(' '));
      return words.every((w) => text.includes(w));
    };
    for (const p of open) {
      const candidates = this.#itemsOf(p).flatMap((item) => {
        const own = classValuesOf(p.method, item.typeKey, item.fields).filter((v) => this.scope.classes.includes(v.key) && v.value.trim());
        return holds([item.ref, item.title, ...own.map((v) => v.value)].map(plainText)) ? [{ item, values: [item.title, ...own.map(said)], heads: ['', ...own.map((v) => `${plainText(v.label)} : `)] }] : [];
      });
      for (let from = 0; from < candidates.length && !more; from += SEARCH_BATCH) {
        await breathe();
        const batch = candidates.slice(from, from + SEARCH_BATCH);
        const masked = this.#mask(batch.flatMap((c) => c.values));
        let at = 0;
        for (const c of batch) {
          // Le libellé d'un champ n'est pas un mot trouvé.
          const [title, ...rest] = masked.slice(at, (at += c.values.length)).map((v, i) => (v.startsWith(c.heads[i]!) ? v.slice(c.heads[i]!.length) : v));
          if (!holds([c.item.ref, title!, ...rest])) continue;
          if (found.length === FOUND_MAX) {
            more = true;
            break;
          }
          const extract = rest.map((v) => matchText(v, words).snippet).find(Boolean) ?? '';
          found.push({ p, item: c.item, extract });
        }
      }
    }
    const d = new Draft().say(`Résultats : ${found.length}${more ? ` (les ${FOUND_MAX} premiers : précisez la recherche)` : ''}. Date du jour : ${this.#today}. ${this.#classesLine()}`);
    for (const p of open) {
      const own = found.filter((f) => f.p === p);
      if (own.length === 0) continue;
      this.#heading(d.say('\n'), p);
      const factsOf = this.#facts(p);
      for (const f of own) {
        this.#line(d.say('\n- '), p, f.item, factsOf(f.item));
        // Extrait pris dans le texte déjà masqué.
        if (f.extract) d.say(` | extrait : ${f.extract}`);
      }
    }
    return { text: d.render(this.#mask), projectIds: open.map((p) => p.project.id), items: found.length };
  }
}
