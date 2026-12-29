/**
 * Automatisme proposé par l'IA à partir d'une phrase (D-1014). La réponse cite des clés de la méthode ; chaque partie est jugée comme celle
 * que la personne règle (`flowProblem`). Une action impossible est retirée et dite. Un départ ou une condition mal compris reste **à compléter** :
 * retirer une condition ferait agir l'automatisme sur trop d'éléments. Tel quel, il ne s'enregistre pas.
 */
import { FLOW_ACTIONS_MAX, FLOW_CONDITIONS_MAX, FLOW_DAYS_MAX, FLOW_MESSAGE_MAX, FLOW_NAME_MAX, FLOW_TEXT_MAX, FLOW_TITLE_MAX, FlowActionSchema, FlowConditionSchema, FlowTriggerSchema, type FlowAction, type FlowCondition, type FlowSpec, type FlowTrigger } from '../../contracts/api/flows';
import type { FieldValue } from '../../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../contracts/method';
import { normalizeFieldValue } from '../../domain/fields';
import { WEEKDAYS } from '../../domain/flow-times';
import { creatableTypes, dateFields, decidedByPeople, flowProblem, hasDue, personFields, triggerFields, valueFields, watchableFields } from '../../domain/flows';
import { findWorkflow } from '../../domain/method-model';
import { plural } from '../../domain/text';
import { cited, entries, exact, isJson, leftOut, oneLine, pairs, plain, PROPOSE_SYSTEM_COMMON, proposeText, replyObject, said, saidLong, textsOf, yes, type Json } from './common';

const FLOW_SYSTEM =
  'Tu prépares un automatisme pour l’application Project OS : « quand… si… alors… sinon… ». ' +
  PROPOSE_SYSTEM_COMMON +
  'Forme attendue : {"nom": "nom court", "type": "clé du type", "quand": {"quoi": "statut", "statut": "clé"}, "si": [{"quoi": "valeur", "est": "oui", "champ": "clé", "valeur": "…"}], "alors": [{"quoi": "rappel", "texte": "…"}], "sinon": [], "impossible": ""}. ' +
  '« quand » a un seul « quoi » : creation ; statut (avec « statut », vide pour n’importe quel changement) ; champ (avec « champ ») ; ' +
  'echeance (avec « jours » : -3 pour trois jours avant, 1 pour le lendemain) ; sous-elements (tous terminés) ; ' +
  'heure (avec « heure » "09:00", puis « semaine » ["lundi"] ou « jour_du_mois » 1, et « chaque_element » "oui" pour agir sur chaque élément du type encore ouvert, "non" pour agir une fois pour le projet). ' +
  '« si » : trois conditions au plus, toutes nécessaires ; « quoi » vaut statut, valeur, personne, rempli ou retard, et « est » vaut "non" pour le contraire. ' +
  '« alors » et « sinon » : cinq actions au plus ; « quoi » vaut rappel (« texte »), commentaire (« texte »), statut (« statut »), valeur (« champ », « valeur »), personne (« champ », « personne »), ' +
  'date (« champ », « jours » à partir du jour même), message (« objet », « texte » : préparé, jamais envoyé), creation (« type », « titre », « jours », « meme_personne », « sous_element »). ' +
  '« sinon » reste vide sans condition. Sans élément (heure, « chaque_element » "non") : ni condition, et seulement rappel, message ou creation. ' +
  'Dans un texte, {titre}, {référence} et {échéance} sont remplacés par ceux de l’élément, {date} par le jour même. ' +
  'Utilise seulement les clés données dans la demande. N’invente aucune personne. Écris toute valeur entre guillemets. ' +
  'Si une partie du besoin ne peut pas se faire ainsi, dis-la en une phrase dans « impossible ».';

const VALUE_WORDS: Partial<Record<FieldDef['type'], string>> = { boolean: 'oui ou non', number: 'nombre', enum: 'un choix', multienum: 'plusieurs choix', person: 'personne', date: 'date' };
const openOptions = (f: FieldDef) => (f.options ?? []).filter((o) => !o.retired);

function fieldText(f: FieldDef): string {
  const kind = VALUE_WORDS[f.type];
  const options = openOptions(f);
  return `${oneLine(f.key, 200)} = ${oneLine(f.label, 120)}${kind ? ` (${kind}${options.length > 0 ? ` : ${pairs(options)}` : ''})` : ''}`;
}

/** Types qu'un automatisme peut suivre, avec leurs statuts et leurs champs ; puis ceux qu'il peut créer. */
function vocabulary(def: MethodDefinition): string[] {
  const creatable = creatableTypes(def);
  return [
    'Types d’éléments (clé = nom), avec leurs statuts et leurs champs :',
    ...def.objectTypes.flatMap((t) => {
      const states = findWorkflow(def, t.key)?.states ?? [];
      const fields = watchableFields(t);
      return [
        `Type ${pairs([t])}${hasDue(t) ? '' : ' (sans échéance)'}${decidedByPeople(t) ? ' (son statut et ses champs ne se changent pas par un automatisme)' : ''}`,
        ...(states.length > 0 ? [`  Statuts : ${pairs(states)}`] : []),
        ...(fields.length > 0 ? [`  Champs : ${fields.map(fieldText).join(' ; ')}`] : []),
      ];
    }),
    `Types qu’un automatisme peut créer : ${creatable.map((t) => oneLine(t.key, 200)).join(', ') || 'aucun'}.`,
  ];
}

/** Mots de la méthode qui partent tels quels. */
export const flowWords = (def: MethodDefinition): string[] => vocabulary(def);

export function buildFlowRequest(p: { need: string; method: MethodDefinition; token: string }): { system: string; text: string } {
  return { system: FLOW_SYSTEM, text: proposeText(vocabulary(p.method), p.need, p.token) };
}

export interface ProposedFlow {
  name: string;
  spec: FlowSpec;
  /** Faux : il reste un choix à faire avant d'enregistrer. */
  isReady: boolean;
  warnings: string[];
}

function readTrigger(row: Json, def: MethodDefinition, type: ObjectTypeDef | undefined): FlowTrigger | null {
  const days = exact(row['jours'], -FLOW_DAYS_MAX, FLOW_DAYS_MAX);
  const asked = ((): unknown => {
    switch (plain(said(row['quoi'], 40))) {
      case 'creation':
        return { kind: 'created' };
      case 'statut': {
        // Seul un statut laissé vide exprès vaut « n'importe lequel » : absent ou mal écrit, il agirait trop souvent.
        const state = cited(type ? (findWorkflow(def, type.key)?.states ?? []) : [], row['statut']);
        return row['statut'] === '' ? { kind: 'state', to: null } : state && { kind: 'state', to: state.key };
      }
      case 'champ':
        return { kind: 'field', field: cited(type ? triggerFields(type) : [], row['champ'])?.key };
      case 'echeance':
        return { kind: 'due', days };
      case 'sous-elements':
        return { kind: 'children' };
      case 'heure': {
        const time = /^(\d{1,2})\s*[:hH]\s*(\d{2})?$/.exec(said(row['heure'], 10));
        const week = entries(row['semaine']).map((d) => (WEEKDAYS as readonly string[]).indexOf(plain(said(d, 20))));
        const month = exact(row['jour_du_mois'], 1, 31);
        if (week.length > 0 && entries(row['jour_du_mois']).length > 0) return null;
        const every = week.length > 0 ? { unit: 'week', days: [...new Set(week)].sort((a, b) => a - b) } : { unit: 'month', day: month };
        // Une seule fois pour le projet, ou pour chaque élément : sans réponse claire, on ne choisit pas à la place de la personne.
        return { kind: 'schedule', every, at: time && `${time[1]!.padStart(2, '0')}:${time[2] ?? '00'}`, each: yes(row['chaque_element']) };
      }
      default:
        return null;
    }
  })();
  const read = FlowTriggerSchema.safeParse(asked);
  return read.success ? read.data : null;
}

/** Valeur d'un champ, écrite en toutes lettres dans la réponse ; `undefined` : elle ne convient pas. */
function readValue(f: FieldDef, raw: unknown): FieldValue | undefined {
  if (f.type === 'boolean') return yes(raw) ?? undefined;
  if (f.type === 'enum') return cited(openOptions(f), raw)?.key;
  if (f.type === 'multienum') {
    const words = textsOf(raw, 100, 200);
    const keys = words.map((w) => cited(openOptions(f), w)?.key);
    return words.length > 0 && keys.every((k) => k !== undefined) ? (keys as string[]) : undefined;
  }
  const text = f.type === 'number' ? said(raw, 60).replace(/\s*€$/u, '') : f.type === 'longtext' ? saidLong(raw, 2000) : said(raw, 500);
  const { value, issue } = normalizeFieldValue(f, text);
  return issue || value === null ? undefined : value;
}

function readCondition(row: Json, def: MethodDefinition, type: ObjectTypeDef): FlowCondition | null {
  const is = row['est'] === undefined ? true : yes(row['est']);
  const field = (fields: readonly FieldDef[]) => cited(fields, row['champ']);
  const asked = ((): unknown => {
    switch (plain(said(row['quoi'], 40))) {
      case 'statut':
        return { kind: 'state', is, state: cited(findWorkflow(def, type.key)?.states ?? [], row['statut'])?.key };
      case 'valeur': {
        const f = field(valueFields(type));
        return f && { kind: 'value', is, field: f.key, value: readValue(f, row['valeur']) };
      }
      case 'personne':
        return { kind: 'person', is, field: field(personFields(type))?.key, name: said(row['personne'], 200) };
      case 'rempli':
        return { kind: 'filled', is, field: field(watchableFields(type))?.key };
      case 'retard':
        return { kind: 'late', is };
      default:
        return null;
    }
  })();
  const read = FlowConditionSchema.safeParse(asked);
  return read.success ? read.data : null;
}

/** Une ligne vide de la fenêtre : la personne choisit. */
const toChoose = (type: ObjectTypeDef): FlowCondition => (valueFields(type).length > 0 ? { kind: 'value', is: true, field: '', value: null } : { kind: 'filled', is: true, field: '' });

/** Coupé entre deux mots : un repère comme {titre} ne l'est jamais au milieu. */
function clip(text: string, max: number, onCut: () => void): string {
  if (text.length <= max) return text;
  onCut();
  return text.slice(0, max + 1).replace(/\S*$/u, '').trim() || text.slice(0, max);
}

function readAction(row: Json, def: MethodDefinition, type: ObjectTypeDef | undefined, onCut: () => void): FlowAction | null {
  const days = exact(row['jours'], -FLOW_DAYS_MAX, FLOW_DAYS_MAX);
  const line = (v: unknown, max: number) => clip(said(v, 4 * max), max, onCut);
  const long = (v: unknown, max: number) => clip(saidLong(v, 4 * max), max, onCut);
  const field = (of: (t: ObjectTypeDef) => FieldDef[]) => (type ? cited(of(type), row['champ']) : undefined);
  const asked = ((): unknown => {
    switch (plain(said(row['quoi'], 40))) {
      case 'rappel':
        return { kind: 'remind', text: line(row['texte'], 200) };
      case 'commentaire':
        return { kind: 'comment', text: long(row['texte'], FLOW_TEXT_MAX) };
      case 'statut':
        return { kind: 'state', to: cited(type ? (findWorkflow(def, type.key)?.states ?? []) : [], row['statut'])?.key };
      case 'valeur': {
        const f = field(valueFields);
        // Une valeur vide vide le champ ; une valeur qui ne convient pas ne doit pas l'effacer.
        return f && { kind: 'value', field: f.key, value: row['valeur'] === '' || row['valeur'] === null ? null : readValue(f, row['valeur']) };
      }
      case 'personne':
        return { kind: 'person', field: field(personFields)?.key, name: said(row['personne'], 200) };
      case 'date':
        return { kind: 'date', field: field(dateFields)?.key, days };
      case 'message':
        return { kind: 'message', subject: line(row['objet'], FLOW_TITLE_MAX), body: long(row['texte'], FLOW_MESSAGE_MAX) };
      case 'creation':
        // Une échéance demandée mais illisible ne s'oublie pas.
        if (days === null && entries(row['jours']).length > 0) return null;
        return { kind: 'create', typeKey: cited(creatableTypes(def), row['type'])?.key, title: line(row['titre'], FLOW_TITLE_MAX), days, samePerson: yes(row['meme_personne']) ?? false, child: yes(row['sous_element']) ?? false };
      default:
        return null;
    }
  })();
  const read = FlowActionSchema.safeParse(asked);
  return read.success ? read.data : null;
}

/** `null` : la réponse ne dit ni sur quoi, ni quand agir. */
export function readFlowReply(raw: string, def: MethodDefinition): ProposedFlow | null {
  const reply = replyObject(raw);
  if (!reply || !isJson(reply['quand'])) return null;
  const type = cited(def.objectTypes, reply['type']);
  const read = readTrigger(reply['quand'], def, type);
  const once = read?.kind === 'schedule' && !read.each;
  if (!type && !once) return null;
  const typeKey = type?.key ?? def.objectTypes[0]?.key ?? '';
  const warnings = leftOut(reply);
  const alone = (part: Partial<FlowSpec>): string | null => flowProblem({ typeKey, when: once ? read : { kind: 'created' }, only: [], then: [{ kind: 'remind', text: 'x' }], ...part }, def);

  const when: FlowTrigger = read && alone({ when: read }) === null ? read : { kind: 'field', field: '' };
  if (when !== read) warnings.push('Ce qui lance l’automatisme n’a pas été compris : choisissez-le.');

  // Une condition écrite autrement qu'attendu compte comme mal comprise : jamais comme absente.
  const conditions = entries(reply['si']);
  const asked = conditions.slice(0, FLOW_CONDITIONS_MAX);
  let unread = 0;
  const only = once || !type
    ? []
    : asked.map((row) => {
        const c = isJson(row) ? readCondition(row, def, type) : null;
        if (c && alone({ only: [c] }) === null) return c;
        unread += 1;
        return toChoose(type);
      });
  if (unread > 0) warnings.push(`${plural(unread, 'condition n’a pas été comprise', 'conditions n’ont pas été comprises')} : choisissez-la dans la fenêtre, ou retirez la ligne.`);
  if (conditions.length > asked.length) warnings.push(`${plural(conditions.length - asked.length, 'condition de trop n’est pas reprise', 'conditions de trop ne sont pas reprises')} : l’automatisme agirait plus souvent que demandé.`);
  if (once && asked.length > 0) warnings.push('Les conditions ne sont pas reprises : cet automatisme agit une fois pour le projet, sans élément.');

  let shortened = 0;
  const actions = (value: unknown, where: string): FlowAction[] => {
    const told = entries(value);
    const kept: FlowAction[] = [];
    for (const row of told.slice(0, FLOW_ACTIONS_MAX)) {
      const a = isJson(row) ? readAction(row, def, once ? undefined : type, () => (shortened += 1)) : null;
      const why = a ? alone({ then: [a] }) : null;
      if (a && why === null) kept.push(a);
      else warnings.push(`Une action${where} n’est pas reprise. ${why ?? 'Il y manque un choix que la méthode connaisse.'}`);
    }
    if (told.length > FLOW_ACTIONS_MAX) warnings.push(`${plural(told.length - FLOW_ACTIONS_MAX, 'action de trop n’est pas reprise', 'actions de trop ne sont pas reprises')}${where}.`);
    return kept;
  };
  const then = actions(reply['alors'], '');
  const otherwise = actions(reply['sinon'], ' du « sinon »');
  if (shortened > 0) warnings.push(`${plural(shortened, 'texte trop long est coupé', 'textes trop longs sont coupés')}.`);
  if (then.length === 0) warnings.push('Aucune action n’a pu être reprise : complétez « Alors ».');
  if (otherwise.length > 0 && only.length === 0) warnings.push('« Sinon » n’est pas repris : il demande au moins une condition.');
  const spec: FlowSpec = { typeKey, when, only, then: then.length > 0 ? then : [{ kind: 'remind', text: '' }], ...(otherwise.length > 0 && only.length > 0 ? { otherwise } : {}) };
  return { name: said(reply['nom'], FLOW_NAME_MAX), spec, isReady: when === read && unread === 0 && then.length > 0 && flowProblem(spec, def) === null, warnings };
}
