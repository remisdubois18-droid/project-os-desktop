/**
 * Une formule écrite comme dans un tableur (D-1090) : « =SI([Priorité]="Haute"; [Coût]*1,2; [Coût]) ». Le texte n'est qu'une façon d'écrire :
 * il devient l'expression du contrat (`Expression`), seule enregistrée et seule calculée. Aucun code n'est exécuté. `formulaText` fait le chemin
 * inverse ; les deux s'accordent (relire un texte écrit ici rend le même calcul).
 */
import { CALC_ARGS, type CalcCondition, type CalcOp, type CompareOp, type Condition, type Expression, type FieldDef, type Scalar } from '../contracts/method';
import { conditionFields, plainCondition } from '../domain/conditions';
import { isIsoDate } from '../domain/dates';
import { foldText } from '../domain/text';
import { resultKind, VALUE_KIND_LABELS, type ExpressionContext } from './expression-editing';

export const FORMULA_TEXT_MAX = 4000;
const DEPTH_MAX = 40;

export interface FormulaFunction {
  name: string;
  /** Écriture montrée à la personne. */
  usage: string;
  help: string;
}

export const FORMULA_FUNCTIONS: readonly FormulaFunction[] = [
  { name: 'SI', usage: 'SI(condition; valeur si oui; valeur si non)', help: 'Une valeur ou une autre, selon une condition. VIDE ne met rien.' },
  { name: 'SOMME', usage: 'SOMME(valeur; valeur…)', help: 'Additionne. Vide si une valeur est vide.' },
  { name: 'MOYENNE', usage: 'MOYENNE(valeur; valeur…)', help: 'Moyenne des valeurs. Vide si une valeur est vide.' },
  { name: 'PRODUIT', usage: 'PRODUIT(valeur; valeur…)', help: 'Multiplie les valeurs.' },
  { name: 'MIN', usage: 'MIN(valeur; valeur…)', help: 'La plus petite valeur, ou la première date.' },
  { name: 'MAX', usage: 'MAX(valeur; valeur…)', help: 'La plus grande valeur, ou la dernière date.' },
  { name: 'ARRONDI', usage: 'ARRONDI(nombre; décimales)', help: 'Arrondit, de 0 à 6 décimales.' },
  { name: 'ARRONDI.SUP', usage: 'ARRONDI.SUP(nombre; décimales)', help: 'Arrondit à la valeur au-dessus, de 0 à 6 décimales.' },
  { name: 'ENT', usage: 'ENT(nombre)', help: 'L’entier juste en dessous : 2,7 donne 2.' },
  { name: 'ABS', usage: 'ABS(nombre)', help: 'Le nombre sans son signe.' },
  { name: 'PUISSANCE', usage: 'PUISSANCE(nombre; puissance)', help: 'Comme le signe ^ : 3^2 donne 9.' },
  { name: 'JOURS', usage: 'JOURS(date de fin; date de début)', help: 'Nombre de jours entre deux dates.' },
  { name: 'NB.JOURS.OUVRES', usage: 'NB.JOURS.OUVRES(date de début; date de fin)', help: 'Jours du lundi au vendredi, premier et dernier compris, sans les jours fériés de France. Ajoutez ; VRAI pour les compter aussi.' },
  { name: 'DATE', usage: 'DATE(année; mois; jour)', help: 'Une date fixe.' },
  { name: 'ANNEE', usage: 'ANNEE(date)', help: 'L’année d’une date.' },
  { name: 'MOIS', usage: 'MOIS(date)', help: 'Le mois d’une date, de 1 à 12.' },
  { name: 'SI.MULTIPLE', usage: 'SI.MULTIPLE([Champ]; "Choix"; valeur; "Choix"; valeur; valeur sinon)', help: 'Une valeur pour chaque choix d’une liste.' },
  { name: 'SIVIDE', usage: 'SIVIDE(valeur; valeur de remplacement)', help: 'La première valeur qui n’est pas vide.' },
  { name: 'SIERREUR', usage: 'SIERREUR(calcul; valeur à la place)', help: 'La valeur à la place si le calcul est vide ou impossible, comme une division par zéro.' },
  { name: 'NBVAL', usage: 'NBVAL([Champ]; [Champ]…)', help: 'Combien de ces champs sont remplis.' },
  { name: 'CONCAT', usage: 'CONCAT(texte; texte…)', help: 'Met des textes bout à bout, comme le signe &.' },
  { name: 'GAUCHE', usage: 'GAUCHE(texte; nombre de signes)', help: 'Le début d’un texte ou du nom d’un choix.' },
  { name: 'ESTVIDE', usage: 'ESTVIDE([Champ])', help: 'Dans une condition : le champ est vide.' },
  { name: 'ET', usage: 'ET(condition; condition…)', help: 'Toutes les conditions sont remplies.' },
  { name: 'OU', usage: 'OU(condition; condition…)', help: 'Une condition au moins est remplie.' },
  { name: 'NON', usage: 'NON(condition)', help: 'La condition n’est pas remplie.' },
];

export type FormulaRead = { formula: Expression; error: null } | { formula: null; error: string; /** Endroit du texte à corriger. */ at: number };

class Refusal extends Error {
  constructor(
    message: string,
    readonly at: number,
  ) {
    super(message);
  }
}

/* ------------------------------------------------------------------ Noms des champs */

const same = (a: string, b: string) => a.trim().toLocaleLowerCase('fr') === b.trim().toLocaleLowerCase('fr');
/** Sans accents ni majuscules : « Cout » retrouve « Coût » s'il est seul à y ressembler. */
const near = (a: string, b: string) => foldText(a.trim()) === foldText(b.trim());
const TITLE = 'Titre';

/** Nom d'un champ entre crochets ; deux champs de même nom s'écrivent par leur nom court. */
export function fieldName(key: string, fields: readonly FieldDef[]): string {
  const own = key === 'title' ? TITLE : fields.find((f) => f.key === key)?.label;
  if (!own?.trim()) return `[${key}]`;
  const clear =
    !/[[\]\n]/.test(own) && fields.filter((f) => same(f.label, own)).length + (same(own, TITLE) ? 1 : 0) === 1 && !fields.some((f) => f.key !== key && f.key === own);
  return `[${clear ? own.trim() : key}]`;
}

function fieldKey(name: string, fields: readonly FieldDef[]): string | null {
  const byKey = name === 'title' || fields.some((f) => f.key === name) ? name : null;
  if (byKey) return byKey;
  const all = [...fields.map((f) => ({ key: f.key, label: f.label })), { key: 'title', label: TITLE }];
  const exact = all.filter((f) => same(f.label, name));
  const found = exact.length > 0 ? exact : all.filter((f) => near(f.label, name));
  return found.length === 1 ? found[0]!.key : null;
}

/* ------------------------------------------------------------------ Lecture */

type Token = { t: 'num'; v: number; at: number; /** Écrit avec une virgule. */ comma: boolean } | { t: 'text'; v: string; at: number } | { t: 'field'; v: string; at: number } | { t: 'word'; v: string; at: number } | { t: 'sign'; v: string; at: number } | { t: 'end'; v: ''; at: number };

const plain = (w: string) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

const COMMA = 'Séparez les valeurs par un point-virgule ; la virgule sert aux décimales.';

function tokens(text: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    const at = i;
    const rest = text.slice(i);
    if (/\s/.test(c)) {
      i += 1;
      continue;
    }
    // « 1 000 » et « 1 000,50 » : les espaces d'un nombre bien rangé par milliers ne séparent rien.
    const n = /^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)(?:[.,]\d+)?/.exec(rest) ?? /^\d+(?:[.,]\d+)?/.exec(rest);
    if (n) {
      out.push({ t: 'num', v: Number(n[0].replace(/[ \u00a0\u202f]/g, '').replace(',', '.')), at, comma: n[0].includes(',') });
      i += n[0].length;
      continue;
    }
    if (c === '"' || c === '“' || c === '«') {
      const close = c === '"' ? '"' : c === '“' ? '”' : '»';
      let v = '';
      i += 1;
      for (;;) {
        if (i >= text.length) throw new Refusal(`Un texte est ouvert et jamais refermé : ajoutez ${close}.`, at);
        if (text[i] === close) {
          if (close === '"' && text[i + 1] === '"') {
            v += '"';
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        v += text[i];
        i += 1;
      }
      out.push({ t: 'text', v: c === '«' ? v.trim() : v, at });
      continue;
    }
    if (c === '[') {
      const end = text.indexOf(']', i);
      if (end < 0) throw new Refusal('Un nom de champ est ouvert et jamais refermé : ajoutez ].', at);
      out.push({ t: 'field', v: text.slice(i + 1, end).trim(), at });
      i = end + 1;
      continue;
    }
    const w = /^[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_]+)*(?:['’][\p{L}]+)?/u.exec(rest);
    if (w) {
      out.push({ t: 'word', v: w[0], at });
      i += w[0].length;
      continue;
    }
    const s = /^(?:<>|<=|>=|[-+*/^&()=<>;,%≤≥≠×÷−])/.exec(rest);
    if (!s) throw new Refusal(`Le signe « ${c} » n’est pas compris.`, at);
    if (s[0] === ',') throw new Refusal(COMMA, at);
    const known: Record<string, string> = { '≤': '<=', '≥': '>=', '≠': '<>', '×': '*', '÷': '/', '−': '-' };
    out.push({ t: 'sign', v: known[s[0]] ?? s[0], at });
    i += s[0].length;
  }
  out.push({ t: 'end', v: '', at: text.length });
  return out;
}

type Node = { kind: 'value'; e: Expression; at: number; /** Entre parenthèses : jamais fondu dans le calcul qui l'entoure. */ closed?: boolean } | { kind: 'condition'; c: Condition; at: number };

const COMPARE: Record<string, CompareOp> = { '=': 'eq', '<>': 'neq', '>': 'gt', '>=': 'gte', '<': 'lt', '<=': 'lte' };
const FLIP: Record<CompareOp, CompareOp> = { eq: 'eq', neq: 'neq', gt: 'lt', gte: 'lte', lt: 'gt', lte: 'gte' };
const ALIASES: Record<string, string> = { IF: 'SI', SUM: 'SOMME', AVERAGE: 'MOYENNE', PRODUCT: 'PRODUIT', ROUND: 'ARRONDI', DAYS: 'JOURS', SWITCH: 'SI.MULTIPLE', AND: 'ET', OR: 'OU', NOT: 'NON', ISBLANK: 'ESTVIDE', 'EST.VIDE': 'ESTVIDE', CONCATENER: 'CONCAT', TRUE: 'VRAI', FALSE: 'FAUX', INT: 'ENT', ROUNDUP: 'ARRONDI.SUP', POWER: 'PUISSANCE', YEAR: 'ANNEE', MONTH: 'MOIS', LEFT: 'GAUCHE', COUNTA: 'NBVAL', IFERROR: 'SIERREUR', NETWORKDAYS: 'NB.JOURS.OUVRES' };
/** Fonctions dont les valeurs se rangent telles quelles dans le calcul (D-1420). */
const CALCS: Record<string, CalcOp> = { ABS: 'abs', ENT: 'floor', 'ARRONDI.SUP': 'round_up', PUISSANCE: 'pow', ANNEE: 'year', MOIS: 'month', GAUCHE: 'left', NBVAL: 'count_filled', SIERREUR: 'if_error', 'NB.JOURS.OUVRES': 'workdays' };
const SEVERAL: ReadonlySet<string> = new Set(['SOMME', 'MOYENNE', 'PRODUIT', 'MIN', 'MAX', 'ARRONDI', 'ARRONDI.SUP', 'PUISSANCE']);
type FieldRef = Exclude<Expression, { op: string } | { value: Scalar }>;
const isField = (e: Expression): e is FieldRef => 'field' in e && !('op' in e);
const isValue = (e: Expression): e is { value: Scalar } => 'value' in e;

class Reader {
  private i = 0;
  private depth = 0;
  constructor(
    private readonly list: Token[],
    private readonly ctx: ExpressionContext,
  ) {}

  private get now(): Token {
    return this.list[this.i]!;
  }
  private take(sign: string): boolean {
    if (this.now.t !== 'sign' || this.now.v !== sign) return false;
    this.i += 1;
    return true;
  }
  private need(sign: string, message: string): void {
    if (!this.take(sign)) throw new Refusal(message, this.now.at);
  }

  whole(): Expression {
    this.take('=');
    if (this.now.t === 'end') throw new Refusal('Écrivez une formule, par exemple =[Quantité]*[Prix].', this.now.at);
    const out = this.result(this.comparison());
    const rest: Token = this.list[this.i]!;
    if (rest.t !== 'end') throw new Refusal(rest.v === ')' ? 'Une parenthèse se referme sans avoir été ouverte.' : `Il manque un signe ou un point-virgule avant « ${rest.v} ».`, rest.at);
    return out;
  }

  /** Une valeur, avec les choix du champ calculé écrits par leur nom. */
  private result(n: Node): Expression {
    const e = this.value(n);
    const { self } = this.ctx;
    return self.type === 'enum' ? named(e, (v) => optionKey(self, v)) : e;
  }

  private value(n: Node): Expression {
    if (n.kind === 'value') return n.e;
    // « =[Fin]>[Début] » : une condition seule donne vrai ou faux.
    return { op: 'if', condition: n.c, then: { value: true }, else: { value: false } };
  }

  private condition(n: Node): Condition {
    if (n.kind === 'condition') return n.c;
    if (isField(n.e) && this.typeOf(n.e.field) === 'boolean') return { op: 'eq', field: n.e.field, value: true };
    throw new Refusal('Il faut une condition ici, par exemple [Coût]>100 ou ESTVIDE([Date]).', n.at);
  }

  private typeOf(key: string): FieldDef['type'] | null {
    return key === 'title' ? 'text' : (this.ctx.fields.find((f) => f.key === key)?.type ?? null);
  }

  private comparison(): Node {
    const left = this.joined();
    if (this.now.t !== 'sign' || !(this.now.v in COMPARE)) return left;
    const { at } = this.now;
    const op = COMPARE[this.now.v]!;
    this.i += 1;
    const right = this.joined();
    if (this.now.t === 'sign' && this.now.v in COMPARE) throw new Refusal('Une seule comparaison à la fois : réunissez-en deux avec ET( … ; … ).', this.now.at);
    const [a, b] = [this.value(left), this.value(right)];
    if (isField(a) && (isField(b) || isValue(b))) return { kind: 'condition', c: this.compare(a.field, op, b, at), at: left.at };
    if (isField(b) && isValue(a)) return { kind: 'condition', c: this.compare(b.field, FLIP[op], a, at), at: left.at };
    return { kind: 'condition', c: this.calc(a, op, b, at), at: left.at };
  }

  /** Un calcul d'un côté au moins (D-1421). */
  private calc(a: Expression, sign: CompareOp, b: Expression, at: number): Condition {
    const c = calcCondition(a, sign, b, this.ctx.fields);
    const refused = calcRefusal(c, this.ctx.fields);
    if (refused) throw new Refusal(refused, at);
    return c;
  }

  private compare(field: string, op: CompareOp, other: { field: string } | { value: Scalar }, at: number): Condition {
    if ('field' in other) return { op, field, otherField: other.field };
    let { value } = other;
    if (value === '' || value === null) {
      if (op === 'eq') return { op: 'not', condition: { op: 'filled', field } };
      if (op === 'neq') return { op: 'filled', field };
      throw new Refusal('Un texte vide ne se compare qu’avec = ou <>.', at);
    }
    const def = this.ctx.fields.find((f) => f.key === field);
    if (typeof value === 'string' && def?.options) {
      const key = optionKey(def, value);
      if (!key) throw new Refusal(`« ${value} » n’est pas un choix de « ${def.label} ».`, at);
      value = key;
    }
    if (typeof value === 'string' && def?.type === 'date') {
      const day = frenchDate(value);
      if (!day) throw new Refusal(`« ${value} » n’est pas une date : écrivez-la "31/12/2026".`, at);
      value = day;
    }
    if (op !== 'eq' && op !== 'neq' && (def?.type === 'enum' || def?.type === 'multienum')) throw new Refusal(`« ${def.label} » est une liste : comparez-la avec = ou <>.`, at);
    if (typeof value === 'number' && isText(def, field)) throw new Refusal(`« ${def?.label ?? TITLE} » est un texte : écrivez la valeur entre guillemets.`, at);
    if (def?.type === 'number' && typeof value !== 'number') throw new Refusal(`« ${def.label} » est un nombre : écrivez la valeur sans guillemets.`, at);
    if (def?.type === 'boolean' && typeof value !== 'boolean') throw new Refusal(`« ${def.label} » se compare à VRAI ou à FAUX.`, at);
    return { op, field, value };
  }

  private joined(): Node {
    const first = this.sum();
    if (!(this.now.t === 'sign' && this.now.v === '&')) return first;
    const args = [this.value(first)];
    while (this.take('&')) args.push(this.value(this.sum()));
    return { kind: 'value', e: { op: 'concat', args }, at: first.at };
  }

  private kind(e: Expression) {
    return resultKind(e, this.ctx.fields);
  }

  /** Une valeur d'un calcul : un texte, un choix ou un « Oui ou Non » ne s'y met pas, le résultat serait toujours vide. */
  private operand(n: Node, dates = false): Expression {
    const e = this.value(n);
    const kind = n.kind === 'condition' ? 'boolean' : this.kind(e);
    if (kind === 'number' || kind === 'any' || (dates && kind === 'date')) return e;
    const def = isField(e) ? this.ctx.fields.find((f) => f.key === e.field) : undefined;
    const what = isField(e) ? `« ${def?.label ?? TITLE} »` : isValue(e) && typeof e.value === 'string' && kind === 'text' ? `« ${e.value} »` : 'Cette valeur';
    if (kind === 'date') throw new Refusal(`${what} est une date, ce calcul demande un nombre. Pour compter des jours, utilisez JOURS(date de fin; date de début).`, n.at);
    if (kind === 'boolean') throw new Refusal(`${what} est vrai ou faux, pas un nombre : écrivez SI(condition; 1; 0) pour le compter.`, n.at);
    if (def?.type === 'enum') throw new Refusal(`${what} est une liste, pas un nombre : donnez un nombre à chaque choix avec SI.MULTIPLE.`, n.at);
    throw new Refusal(`${what} est un texte, pas un nombre. Pour réunir des textes, utilisez le signe &.`, n.at);
  }

  /** Valeurs d'une fonction qui calcule sur des nombres ; `dates` : elle compare aussi des dates, jamais les deux ensemble. */
  private numbers(args: Node[], dates = false): Expression[] {
    // En face d'une date, un texte comme "31/12/2026" est lu comme une date, ici comme dans une condition.
    const withDate = dates && args.some((a) => a.kind === 'value' && this.kind(a.e) === 'date');
    const out = args.map((a) => {
      const day = withDate && a.kind === 'value' && isValue(a.e) && typeof a.e.value === 'string' ? frenchDate(a.e.value) : null;
      return day ? { value: day } : this.operand(a, dates);
    });
    const kinds = out.map((e) => this.kind(e));
    if (kinds.includes('date') && kinds.includes('number')) throw new Refusal('Des dates et des nombres ne se comparent pas entre eux.', args[kinds.indexOf('number')]!.at);
    return out;
  }

  private sum(): Node {
    let left = this.product();
    for (;;) {
      const minus = this.now.v === '-' && this.now.t === 'sign';
      if (!minus && !this.take('+')) return left;
      const sign = this.now.at;
      if (minus) this.i += 1;
      const right = this.product();
      const [a, b] = [this.operand(left, true), this.operand(right, true)];
      const dates = [this.kind(a) === 'date', this.kind(b) === 'date'];
      if (dates[0] && dates[1] && !minus) throw new Refusal('Deux dates ne s’additionnent pas : ajoutez un nombre de jours à une date.', right.at);
      if (dates[1] && !dates[0] && minus && this.kind(a) === 'number') throw new Refusal('Une date ne se retire pas d’un nombre : écrivez la date d’abord.', sign);
      const e: Expression =
        dates[0] && dates[1] && minus
          ? { op: 'days_between', from: b, to: a }
          : dates[0] && !dates[1]
            ? { op: 'add_days', date: a, days: minus ? opposite(b) : b }
            : dates[1] && !dates[0] && !minus
              ? { op: 'add_days', date: b, days: a }
              : chain(minus ? 'sub' : 'add', left, a, b);
      left = { kind: 'value', e, at: left.at };
    }
  }

  private product(): Node {
    let left = this.power();
    for (;;) {
      const times = this.take('*');
      if (!times && !this.take('/')) return left;
      const right = this.power();
      left = { kind: 'value', e: chain(times ? 'mul' : 'div', left, this.operand(left), this.operand(right)), at: left.at };
    }
  }

  /** Comme dans un tableur : 2^3^2 se lit (2^3)^2, et -2^2 donne 4. */
  private power(): Node {
    let left = this.unary();
    while (this.take('^')) {
      const right = this.unary();
      left = { kind: 'value', e: { op: 'pow', args: [this.operand(left), this.operand(right)] }, at: left.at };
    }
    return left;
  }

  private unary(): Node {
    const { at } = this.now;
    if (this.take('-')) return this.nested(() => ({ kind: 'value', e: opposite(this.operand(this.unary())), at, closed: true }));
    if (this.take('+')) return this.nested(() => this.unary());
    const n = this.atom();
    if (!this.take('%')) return n;
    const e = this.operand(n);
    return { kind: 'value', e: isValue(e) && typeof e.value === 'number' ? { value: Number((e.value / 100).toPrecision(15)) } : { op: 'div', args: [e, { value: 100 }] }, at, closed: true };
  }

  private nested<T>(read: () => T): T {
    this.depth += 1;
    if (this.depth > DEPTH_MAX) throw new Refusal('Cette formule a trop de parenthèses : partagez-la entre plusieurs champs calculés.', this.now.at);
    const out = read();
    this.depth -= 1;
    return out;
  }

  private atom(): Node {
    const token = this.now;
    const { at } = token;
    this.i += 1;
    if (token.t === 'num' || token.t === 'text') return { kind: 'value', e: { value: token.v }, at };
    if (token.t === 'field') return this.field(token.v, at);
    if (token.t === 'sign' && token.v === '(') {
      return this.nested(() => {
        const n = this.comparison();
        this.need(')', 'Il manque une parenthèse fermante.');
        return n.kind === 'value' ? { ...n, closed: true } : n;
      });
    }
    if (token.t === 'word') {
      const word = plain(token.v);
      const name = ALIASES[word] ?? word;
      if (name === 'VIDE' && !(this.now.t === 'sign' && this.now.v === '(')) return { kind: 'value', e: { value: null }, at };
      if (this.take('(')) return this.nested(() => this.call(name, token.v, at));
      if (name === 'VRAI' || name === 'FAUX') return { kind: 'value', e: { value: name === 'VRAI' }, at };
      return this.field(token.v, at);
    }
    throw new Refusal(token.t === 'end' ? 'La formule s’arrête trop tôt : il manque une valeur.' : `Il manque une valeur avant « ${token.v} ».`, at);
  }

  private field(name: string, at: number): Node {
    const key = fieldKey(name, this.ctx.fields);
    if (key) return { kind: 'value', e: { field: key }, at };
    const several = this.ctx.fields.filter((f) => same(f.label, name));
    if (several.length > 1) throw new Refusal(`Plusieurs champs s’appellent « ${name} » : écrivez le nom court, ${several.map((f) => `[${f.key}]`).join(' ou ')}.`, at);
    throw new Refusal(`Aucun champ ne s’appelle « ${name} ». Un nom de champ s’écrit entre crochets : [${this.ctx.fields.find((f) => f.key !== this.ctx.self.key)?.label ?? TITLE}].`, at);
  }

  private call(name: string, written: string, at: number): Node {
    const usage = FORMULA_FUNCTIONS.find((f) => f.name === name)?.usage;
    if (!usage) throw new Refusal(/^AUJOURD|^TODAY|^MAINTENANT|^NOW/.test(name) ? 'La date du jour n’entre pas dans un calcul : le résultat changerait sans que la fiche change.' : `La fonction « ${written} » n’existe pas ici.`, at);
    const args: Node[] = [];
    if (!this.take(')')) {
      do args.push(this.comparison());
      while (this.take(';'));
      this.need(')', 'Il manque une parenthèse fermante, ou un point-virgule entre deux valeurs.');
    }
    // « ARRONDI([Coût]/3,2) » : la virgule a été lue comme une décimale, alors que la fonction attendait une autre valeur.
    const last = this.list[this.i - 2];
    if (args.length === 1 && SEVERAL.has(name) && last?.t === 'num' && last.comma) throw new Refusal(`${COMMA} ${name} s’écrit : ${usage}.`, last.at);
    const wrong = () => new Refusal(`${name} s’écrit : ${usage}.`, at);
    const count = (min: number, max = Infinity) => {
      if (args.length < min || args.length > max) throw wrong();
    };
    const asked = (op: CalcOp) => count(CALC_ARGS[op][0], CALC_ARGS[op][1]);
    const values = () => args.map((a) => this.value(a));
    const value = (e: Expression): Node => ({ kind: 'value', e, at, closed: true });
    // « "" » à côté d'un nombre ou d'une date veut dire « rien », pas un texte.
    const nothing = (e: Expression, other: Expression): Expression => (isValue(e) && e.value === '' && !['text', 'any'].includes(this.kind(other)) ? { value: null } : e);
    switch (name) {
      case 'SI': {
        count(2, 3);
        const [yes, no] = [this.value(args[1]!), args[2] ? this.value(args[2]) : { value: null }];
        return value({ op: 'if', condition: this.condition(args[0]!), then: nothing(yes, no), else: nothing(no, yes) });
      }
      case 'SOMME':
        count(1);
        return value({ op: 'add', args: this.numbers(args) });
      case 'MOYENNE':
        count(1);
        return value({ op: 'div', args: [{ op: 'add', args: this.numbers(args) }, { value: args.length }] });
      case 'PRODUIT':
        count(1);
        return value({ op: 'mul', args: this.numbers(args) });
      case 'MIN':
      case 'MAX':
        count(1);
        return value({ op: name === 'MIN' ? 'min' : 'max', args: this.numbers(args, true) });
      case 'ARRONDI':
      case 'ARRONDI.SUP': {
        count(1, 2);
        const arg = this.operand(args[0]!);
        const digits = args[1] ? this.value(args[1]) : null;
        const n = digits ? (isValue(digits) ? digits.value : null) : 0;
        if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 6) throw new Refusal(`Le nombre de décimales d’${name} va de 0 à 6.`, args[1]!.at);
        return value(name === 'ARRONDI' ? { op: 'round', arg, digits: n } : { op: 'round_up', args: [arg, { value: n }] });
      }
      case 'ABS':
      case 'ENT':
      case 'PUISSANCE':
        asked(CALCS[name]!);
        return value({ op: CALCS[name]!, args: this.numbers(args) });
      case 'ANNEE':
      case 'MOIS':
      case 'NB.JOURS.OUVRES': {
        asked(CALCS[name]!);
        const read = values();
        read.slice(0, name === 'NB.JOURS.OUVRES' ? 2 : 1).forEach((e, i) => {
          if (!['date', 'any'].includes(this.kind(e))) throw new Refusal(`${name} demande une date ici. ${name} s’écrit : ${usage}.`, args[i]!.at);
        });
        if (read[2] && !['boolean', 'any'].includes(args[2]!.kind === 'condition' ? 'boolean' : this.kind(read[2]))) throw new Refusal(`La troisième valeur de ${name} est VRAI pour compter aussi les jours fériés, ou FAUX.`, args[2]!.at);
        return value({ op: CALCS[name]!, args: read });
      }
      case 'GAUCHE': {
        count(1, 2);
        const size = args[1] ? [this.operand(args[1])] : [];
        return value({ op: 'left', args: [this.value(args[0]!), ...size] });
      }
      case 'NBVAL':
        asked('count_filled');
        return value({ op: 'count_filled', args: values() });
      case 'SIERREUR': {
        count(2, 2);
        const [calc, instead] = values();
        return value({ op: 'if_error', args: [calc!, nothing(instead!, calc!)] });
      }
      case 'JOURS': {
        count(2, 2);
        const [to, from] = values();
        return value({ op: 'days_between', from: from!, to: to! });
      }
      case 'DATE': {
        count(3, 3);
        const parts = values().map((e) => (isValue(e) && typeof e.value === 'number' ? e.value : NaN));
        const day = `${String(parts[0]).padStart(4, '0')}-${String(parts[1]).padStart(2, '0')}-${String(parts[2]).padStart(2, '0')}`;
        if (!isIsoDate(day)) throw new Refusal('Cette date n’existe pas : DATE(année; mois; jour), avec trois nombres.', at);
        return value({ value: day });
      }
      case 'SI.MULTIPLE': {
        count(3);
        const [field, ...rest] = values();
        const def = field && isField(field) ? this.ctx.fields.find((f) => f.key === field.field) : undefined;
        if (def?.type !== 'enum') throw new Refusal('SI.MULTIPLE commence par un champ « Liste (un choix) ».', args[0]!.at);
        const table: Record<string, Scalar> = {};
        for (let n = 0; n + 1 < rest.length; n += 2) {
          const choice = rest[n]!;
          const key = isValue(choice) && typeof choice.value === 'string' ? optionKey(def, choice.value) : null;
          if (!key) throw new Refusal(`Écrivez ici un choix de « ${def.label} », entre guillemets.`, args[n + 1]!.at);
          table[key] = this.fixed(rest[n + 1]!, args[n + 2]!.at);
        }
        return value({ op: 'lookup', field: def.key, table, ...(rest.length % 2 === 1 && { default: this.fixed(rest.at(-1)!, args.at(-1)!.at) }) });
      }
      case 'SIVIDE':
        count(2);
        return value({ op: 'coalesce', args: values() });
      case 'CONCAT':
        count(1);
        return value({ op: 'concat', args: values() });
      case 'ESTVIDE': {
        count(1, 1);
        const [e] = values();
        if (!e || !isField(e)) throw wrong();
        return { kind: 'condition', c: { op: 'not', condition: { op: 'filled', field: e.field } }, at };
      }
      case 'NON': {
        count(1, 1);
        const c = this.condition(args[0]!);
        return { kind: 'condition', c: c.op === 'not' && c.condition.op === 'filled' ? c.condition : { op: 'not', condition: c }, at };
      }
      default:
        count(1);
        return { kind: 'condition', c: { op: name === 'ET' ? 'all' : 'any', conditions: args.map((a) => this.condition(a)) }, at };
    }
  }

  private fixed(e: Expression, at: number): Scalar {
    if (!isValue(e)) throw new Refusal('SI.MULTIPLE donne une valeur fixe à chaque choix : un nombre, un texte ou une date. Pour un calcul, utilisez SI.', at);
    return e.value;
  }
}

/** « a + b + c » est une seule addition ; des parenthèses la gardent à part. */
function chain(op: 'add' | 'sub' | 'mul' | 'div', left: Node, a: Expression, b: Expression): Expression {
  return left.kind === 'value' && !left.closed && 'op' in a && a.op === op ? { op, args: [...a.args, b] } : { op, args: [a, b] };
}

/** Champ dont la valeur enregistrée n'est pas le texte qui se lit : le nom interne d'un choix, l'identifiant d'un élément. */
function hiddenValue(e: Expression, fields: readonly FieldDef[]): FieldDef | undefined {
  if (isValue(e)) return undefined;
  if (isField(e)) return fields.find((f) => f.key === e.field && ['enum', 'multienum', 'people', 'reference', 'references', 'file'].includes(f.type));
  const read = e.op === 'if' ? [e.then, e.else] : e.op === 'left' ? [e.args[0]!] : e.op === 'concat' || e.op === 'coalesce' || e.op === 'if_error' ? e.args : [];
  return read.map((x) => hiddenValue(x, fields)).find((f) => f !== undefined);
}

/** Un texte assemblé garde la valeur enregistrée d'une date, d'un nombre ou d'une case : « 2026-05-04 », pas « 04/05/2026 ». */
function rewritten(e: Expression, fields: readonly FieldDef[]): boolean {
  if (isValue(e) || isField(e)) return false;
  if (e.op === 'concat' || e.op === 'left') {
    const parts = e.op === 'left' ? e.args.slice(0, 1) : e.args;
    return parts.some((x) => (!isValue(x) && ['date', 'number', 'boolean'].includes(resultKind(x, fields))) || rewritten(x, fields));
  }
  if (e.op === 'if') return rewritten(e.then, fields) || rewritten(e.else, fields);
  return (e.op === 'coalesce' || e.op === 'if_error') && e.args.some((x) => rewritten(x, fields));
}

/** Compare deux calculs ; en face d'une date, un texte comme "31/12/2026" est lu comme une date. */
export function calcCondition(a: Expression, sign: CompareOp, b: Expression, fields: readonly FieldDef[]): CalcCondition {
  const day = (e: Expression, other: Expression): Expression => {
    const value = isValue(e) && typeof e.value === 'string' && resultKind(other, fields) === 'date' ? frenchDate(e.value) : null;
    return value ? { value } : e;
  };
  return { op: 'compare', left: day(a, b), sign, right: day(b, a) };
}

/** Pourquoi cette comparaison ne dirait rien d'utile ; `null` : elle convient. */
export function calcRefusal(c: CalcCondition, fields: readonly FieldDef[]): string | null {
  const { left: a, sign, right: b } = c;
  if (conditionFields(c).length === 0) return 'Cette condition ne lit aucun champ : elle dirait toujours la même chose.';
  if ([a, b].some((e) => isValue(e) && (e.value === null || e.value === ''))) return 'Un calcul ne se compare pas à « vide ». Donnez-lui une valeur quand il ne donne rien : SIERREUR(calcul; valeur à la place).';
  const hidden = hiddenValue(a, fields) ?? hiddenValue(b, fields);
  if (hidden) return `« ${hidden.label} » ne se compare que seul : écrivez [${hidden.label}]="…", ou donnez un nombre à chaque choix avec SI.MULTIPLE.`;
  if (rewritten(a, fields) || rewritten(b, fields)) return 'Une date, un nombre ou une case à cocher placés dans un texte ne se comparent pas : comparez le champ lui-même, ou son ANNEE ou son MOIS.';
  const [ka, kb] = [resultKind(a, fields), resultKind(b, fields)];
  const text = [a, b].find((e, i) => isValue(e) && typeof e.value === 'string' && [kb, ka][i] === 'date' && !isIsoDate(e.value));
  if (text && isValue(text)) return `« ${String(text.value)} » n’est pas une date : écrivez-la "31/12/2026".`;
  if (ka !== 'any' && kb !== 'any' && ka !== kb) return `Cette condition compare ${VALUE_KIND_LABELS[ka]} à ${VALUE_KIND_LABELS[kb]} : elle ne serait jamais remplie.`;
  return (ka === 'boolean' || kb === 'boolean') && sign !== 'eq' && sign !== 'neq' ? 'VRAI et FAUX se comparent avec = ou <>.' : null;
}

const opposite = (e: Expression): Expression => (isValue(e) && typeof e.value === 'number' ? { value: e.value === 0 ? 0 : -e.value } : { op: 'mul', args: [{ value: -1 }, e] });

const isText = (def: FieldDef | undefined, key: string) => key === 'title' || def?.type === 'text' || def?.type === 'longtext';

function optionKey(def: FieldDef, text: string): string | null {
  const options = def.options ?? [];
  return (options.find((o) => o.label === text) ?? options.find((o) => same(o.label, text)) ?? options.find((o) => near(o.label, text)) ?? options.find((o) => o.key === text))?.key ?? null;
}

/** Remplace les textes rendus par la formule (jamais ceux d'une condition ni d'un texte assemblé). */
function named(e: Expression, key: (v: string) => string | null): Expression {
  const one = (v: Scalar): Scalar => (typeof v === 'string' ? (key(v) ?? v) : v);
  if (!('op' in e)) return isValue(e) ? { value: one(e.value) } : e;
  if (e.op === 'if') return { ...e, then: named(e.then, key), else: named(e.else, key) };
  if (e.op === 'coalesce' || e.op === 'if_error') return { ...e, args: e.args.map((a) => named(a, key)) };
  if (e.op === 'lookup') return { ...e, table: Object.fromEntries(Object.entries(e.table).map(([k, v]) => [k, one(v)])), ...(e.default !== undefined && { default: one(e.default) }) };
  return e;
}

function frenchDate(text: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  const day = m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : text.trim();
  return isIsoDate(day) ? day : null;
}

/** Lit une formule écrite ; un refus dit quoi corriger, et où. */
export function readFormula(text: string, ctx: ExpressionContext): FormulaRead {
  if (text.length > FORMULA_TEXT_MAX) return { formula: null, error: `Une formule fait ${FORMULA_TEXT_MAX} signes au plus.`, at: FORMULA_TEXT_MAX };
  try {
    return { formula: new Reader(tokens(text), ctx).whole(), error: null };
  } catch (e) {
    if (e instanceof Refusal) return { formula: null, error: e.message, at: e.at };
    throw e;
  }
}

/* ------------------------------------------------------------------ Écriture */

/** Ce que le texte ne sait pas écrire : une condition sur le statut ou sur des éléments liés. */
class Unwritable extends Error {}

const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
const LEVEL = { join: 1, sum: 2, product: 3, power: 4, atom: 5 } as const;

export function formulaText(formula: Expression, ctx: ExpressionContext): string | null {
  const { fields, self } = ctx;
  const field = (key: string) => {
    if (key !== 'title' && !fields.some((f) => f.key === key)) throw new Unwritable();
    return fieldName(key, fields);
  };
  const scalar = (v: Scalar): string => {
    if (v === null) return 'VIDE';
    if (typeof v === 'boolean') return v ? 'VRAI' : 'FAUX';
    if (typeof v === 'string') return isIsoDate(v) ? `DATE(${v.split('-').map(Number).join('; ')})` : quote(v);
    // Un nombre très grand ou très petit s'écrit avec un exposant que le texte ne lit pas.
    if (/e/i.test(String(v))) throw new Unwritable();
    return String(v).replace('.', ',');
  };
  const option = (def: FieldDef | undefined, v: Scalar): string => {
    const own = typeof v === 'string' ? def?.options?.find((o) => o.key === v) : undefined;
    if (!own) return scalar(v);
    return quote(def!.options!.filter((o) => same(o.label, own.label)).length === 1 && !def!.options!.some((o) => o !== own && o.key === own.label) ? own.label : own.key);
  };
  const signOf = (op: CompareOp): string => Object.keys(COMPARE).find((k) => COMPARE[k] === op)!;
  const condition = (c: Condition): string => {
    switch (c.op) {
      case 'all':
      case 'any':
        return `${c.op === 'all' ? 'ET' : 'OU'}(${c.conditions.map(condition).join('; ')})`;
      case 'filled':
        return `NON(ESTVIDE(${field(c.field)}))`;
      case 'not':
        return c.condition.op === 'filled' ? `ESTVIDE(${field(c.condition.field)})` : `NON(${condition(c.condition)})`;
      case 'in':
        // Une liste à plusieurs choix se compare autrement valeur par valeur.
        if (c.values.length === 0 || fields.find((f) => f.key === c.field)?.type === 'multienum') throw new Unwritable();
        return `OU(${c.values.map((value) => condition({ op: 'eq', field: c.field, value })).join('; ')})`;
      case 'linked':
        throw new Unwritable();
      case 'compare': {
        const simple = plainCondition(c);
        if (simple) return condition(simple);
        if (calcRefusal(c, fields)) throw new Unwritable();
        return `${write(c.left, LEVEL.join)}${signOf(c.sign)}${write(c.right, LEVEL.join)}`;
      }
      default: {
        const sign = signOf(c.op);
        if ('otherField' in c) return `${field(c.field)}${sign}${field(c.otherField)}`;
        // Comparer à « vide » n'est pas la même chose que « est vide » : laissé aux listes.
        const def = fields.find((f) => f.key === c.field);
        if (c.value === null || c.value === '' || (typeof c.value === 'number' && isText(def, c.field)) || (c.op !== 'eq' && c.op !== 'neq' && (def?.type === 'enum' || def?.type === 'multienum'))) throw new Unwritable();
        return `${field(c.field)}${sign}${option(fields.find((f) => f.key === c.field), c.value)}`;
      }
    }
  };
  /** `result` : place qui rend la valeur du champ, où un choix s'écrit par son nom. */
  const write = (e: Expression, level: number, result = false): string => {
    const wrap = (own: number, text: string) => (own < level ? `(${text})` : text);
    const each = (args: Expression[], keep = false) => args.map((a) => write(a, 0, keep)).join('; ');
    if (isValue(e)) {
      const text = result && self.type === 'enum' ? option(self, e.value) : scalar(e.value);
      return text.startsWith('-') ? wrap(LEVEL.sum, text) : text;
    }
    if (!('op' in e)) return field(e.field);
    switch (e.op) {
      case 'add':
      case 'mul':
      case 'sub':
      case 'div': {
        if (e.args.length === 1) return `${e.op === 'mul' || e.op === 'div' ? 'PRODUIT' : 'SOMME'}(${each(e.args)})`;
        const sum = e.op === 'add' || e.op === 'sub';
        const own = sum ? LEVEL.sum : LEVEL.product;
        const sign = { add: ' + ', sub: ' - ', mul: ' * ', div: ' / ' }[e.op];
        // Une date dans une addition se lirait « date + jours » : la fonction garde le calcul tel quel.
        if (sum && e.args.some((a) => resultKind(a, fields) === 'date')) throw new Unwritable();
        return wrap(own, e.args.map((a, i) => write(a, i === 0 && !('op' in a && a.op === e.op) ? own : own + 1)).join(sign));
      }
      case 'min':
      case 'max':
        return `${e.op.toUpperCase()}(${each(e.args)})`;
      case 'round':
        return `ARRONDI(${write(e.arg, 0)}; ${e.digits ?? 0})`;
      case 'pow':
        return wrap(LEVEL.power, `${write(e.args[0]!, LEVEL.power)}^${write(e.args[1]!, LEVEL.atom)}`);
      case 'if_error':
        return `SIERREUR(${each(e.args, result)})`;
      case 'days_between':
        return `JOURS(${write(e.to, 0)}; ${write(e.from, 0)})`;
      case 'add_days': {
        if (resultKind(e.date, fields) !== 'date' || resultKind(e.days, fields) === 'date') throw new Unwritable();
        const date = write(e.date, LEVEL.sum);
        if (isValue(e.days) && typeof e.days.value === 'number' && e.days.value < 0) return wrap(LEVEL.sum, `${date} - ${scalar(-e.days.value)}`);
        return wrap(LEVEL.sum, `${date} + ${write(e.days, LEVEL.product)}`);
      }
      case 'concat':
        return `CONCAT(${each(e.args)})`;
      case 'coalesce':
        if (e.args.length < 2) throw new Unwritable();
        return `SIVIDE(${each(e.args, result)})`;
      case 'if':
        return `SI(${condition(e.condition)}; ${write(e.then, 0, result)}${isValue(e.else) && e.else.value === null ? '' : `; ${write(e.else, 0, result)}`})`;
      case 'lookup': {
        const def = fields.find((f) => f.key === e.field);
        const rows = Object.entries(e.table);
        if (def?.type !== 'enum' || rows.length === 0 || rows.some(([k]) => !def.options?.some((o) => o.key === k))) throw new Unwritable();
        const out = (v: Scalar) => (result && self.type === 'enum' ? option(self, v) : scalar(v));
        return `SI.MULTIPLE(${field(e.field)}; ${rows.map(([k, v]) => `${option(def, k)}; ${out(v)}`).join('; ')}${e.default === undefined ? '' : `; ${out(e.default)}`})`;
      }
      default:
        return `${Object.keys(CALCS).find((name) => CALCS[name] === e.op)!}(${each(e.args)})`;
    }
  };
  try {
    return `=${write(formula, 0, true)}`;
  } catch (e) {
    if (e instanceof Unwritable) return null;
    throw e;
  }
}

/* ------------------------------------------------------------------ Aide à la frappe */

export interface FormulaHint {
  /** Ce qui s'écrit. */
  insert: string;
  label: string;
  detail: string;
  /** Recul du curseur après l'écriture : dans les parenthèses d'une fonction. */
  back: number;
}

/** Champs et fonctions qui commencent comme le mot sous le curseur ; `from` : début du mot remplacé. */
export function formulaHints(text: string, caret: number, ctx: ExpressionContext, max = 8): { from: number; hints: FormulaHint[] } {
  const before = text.slice(0, caret);
  // Dans un texte entre guillemets, on n'écrit ni champ ni fonction.
  if ((before.match(/"/g)?.length ?? 0) % 2 === 1) return { from: caret, hints: [] };
  const open = before.lastIndexOf('[');
  const inField = open > before.lastIndexOf(']');
  const word = inField ? before.slice(open + 1) : (/[\p{L}_][\p{L}\p{N}_.]*$/u.exec(before)?.[0] ?? '');
  const from = inField ? open : caret - word.length;
  if (!inField && word === '') return { from, hints: [] };
  const asked = plain(word.trim());
  const usable = [...ctx.fields.filter((f) => f.key !== ctx.self.key), { key: 'title', label: TITLE } as FieldDef];
  const rank = (name: string) => (plain(name).startsWith(asked) ? 0 : plain(name).includes(asked) ? 1 : 2);
  const fields = usable.flatMap((f) => (rank(f.label) < 2 ? [{ f, r: rank(f.label) }] : [])).sort((a, b) => a.r - b.r);
  const functions = inField ? [] : FORMULA_FUNCTIONS.filter((f) => f.name.startsWith(asked));
  return {
    from,
    hints: [
      ...functions.map((f) => ({ insert: `${f.name}()`, label: f.usage, detail: f.help, back: 1 })),
      ...fields.map(({ f }) => ({ insert: fieldName(f.key, ctx.fields), label: fieldName(f.key, ctx.fields), detail: 'Champ', back: 0 })),
    ].slice(0, max),
  };
}
