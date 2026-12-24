/**
 * Classes de données de l'assistant « Projet » (UC-41, tranche T15 ; `src/core/providers/data-classes.ts`). Fonctions
 * **pures** : rien n'est lu ni envoyé ici.
 *
 * - `classValuesOf` tire d'un élément ses valeurs de classe par **liste blanche** : champs de type `longtext` (« textes
 *   longs »), champs de type `person` (« personnes »), et les seuls champs numériques que le bloc `modules.finance` de la
 *   méthode désigne comme montant prévu, engagé ou réalisé d'une ligne budgétaire (« montants »). Tout autre champ
 *   (nombre libre, charge, cotation d'un risque, liste, lien, adresse) n'est jamais une valeur de classe. Un bloc de
 *   finance illisible ne désigne aucun montant.
 * - `applyDataClasses` ajoute au paquet de contexte (`buildContextPack`, non modifié) les valeurs des seules classes
 *   cochées, à la fin de la ligne de leur élément, **neutralisées** comme le reste des données (aucun chevron, crochet,
 *   saut de ligne ni occurrence du jeton du délimiteur). Il compte ce qui est retiré (classes non cochées) pour le dire à
 *   l'aperçu. Au-delà de la borne d'une demande, une **classe entière** est retirée (la plus volumineuse d'abord),
 *   jamais une partie, et c'est dit : à l'aperçu, et **dans le texte envoyé** par la consigne du paquet partiel
 *   (`CLASS_CUT_INSTRUCTION`, « certains éléments ne t'ont pas été transmis »), ajoutée une seule fois avant le bloc de
 *   données et comptée dans la borne. Une incohérence entre le paquet et ses lignes lève une erreur : jamais un envoi
 *   approximatif.
 */
import type { FieldValues } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { findType } from '../../../../core/domain/method-model';
import type { BudgetTypeConfig } from '../../../../core/contracts/api/finance';
import { plannedSplitEntries, validateFinanceConfig } from '../../../../core/finance';
import { validateRisksConfig } from '../../../../core/risks/config';
import { classNouns, DATA_CLASS_KEYS, dataClass, LONG_TEXT_MAX, PERSON_MAX, type DataClassKey } from '../../../../core/providers/data-classes';
import { CONTEXT_MAX_CHARS, type ContextPack } from '../context-pack';
import { isPersonField, namesIn } from '../../../../core/domain/fields';

/** Valeur d'une classe portée par un élément : libellé du champ et valeur brute (neutralisée à l'ajout). */
export interface ClassValue {
  key: DataClassKey;
  label: string;
  value: string;
}

/** Ce que le réglage a changé dans une demande, en nombres de valeurs. */
export interface ClassOutcome {
  /** Valeurs ajoutées, par classe cochée. */
  added: Record<DataClassKey, number>;
  /** Valeurs retirées avant l'envoi, par classe non cochée. */
  withheld: Record<DataClassKey, number>;
  /** Classes cochées retirées en entier pour tenir dans la borne d'une demande. */
  cut: DataClassKey[];
}

/**
 * Consigne ajoutée au texte envoyé quand une classe cochée est retirée par la borne : la même, mot pour mot, que celle du
 * paquet partiel de `buildContextPack` (non exportée par `context-pack.ts` ; l'essai `ap-t15-relance1` relit l'égalité).
 */
export const CLASS_CUT_INSTRUCTION = 'Certains éléments du projet ne t’ont pas été transmis : n’en déduis rien sur eux.';

const AMOUNT_MAX = 40;
const LABEL_MAX = 80;
const MAX_OF: Readonly<Record<DataClassKey, number>> = { 'project.long-text': LONG_TEXT_MAX, 'project.people': PERSON_MAX, 'project.amounts': AMOUNT_MAX };
const AMOUNT_FIELDS = ['plannedField', 'committedField', 'actualField', 'forecastField', 'quoteAmountField', 'overrunCostField', 'unitPriceField'] as const;
const RISK_AMOUNT_FIELDS = ['costField', 'residualCostField', 'treatmentCostField'] as const;

const zero = (): Record<DataClassKey, number> => ({ 'project.long-text': 0, 'project.people': 0, 'project.amounts': 0 });

/** Champs de montant du type, désignés par les blocs budget et risques de la méthode, et devise ; rien si le bloc est illisible. */
function amountFields(method: MethodDefinition, typeKey: string): { keys: string[]; currency: string | null; cfg: BudgetTypeConfig | null } {
  const block = method.modules?.finance;
  const budget = block === undefined ? undefined : validateFinanceConfig(block).config?.budget;
  const currency = budget?.currency ?? null;
  const cfg = budget?.types.find((t) => t.typeKey === typeKey);
  if (cfg) return { keys: AMOUNT_FIELDS.flatMap((f) => (cfg[f] ? [cfg[f]] : [])), currency, cfg };
  if (budget?.transfers?.typeKey === typeKey) return { keys: [budget.transfers.amountField], currency, cfg: null };
  // D-570 : coûts d'un risque, même classe « montants » que le budget.
  const risks = method.modules?.risks;
  const risk = risks === undefined ? undefined : validateRisksConfig(risks).config?.types.find((t) => t.typeKey === typeKey);
  return { keys: RISK_AMOUNT_FIELDS.flatMap((f) => (risk?.[f] ? [risk[f]] : [])), currency, cfg: null };
}

export function classValuesOf(method: MethodDefinition, typeKey: string, fields: FieldValues): ClassValue[] {
  const type = findType(method, typeKey);
  if (!type) return [];
  const out: ClassValue[] = [];
  const amounts = amountFields(method, typeKey);
  for (const key of ['project.long-text', 'project.people'] as const) {
    for (const f of type.fields) {
      if (key === 'project.long-text' ? f.type !== 'longtext' : !isPersonField(f)) continue;
      // Plusieurs personnes (D-613) : une valeur par nom, pour que chacun soit remplacé avant un envoi.
      for (const value of namesIn(fields[f.key])) out.push({ key, label: f.label, value });
    }
  }
  for (const fieldKey of amounts.keys) {
    const f = type.fields.find((x) => x.key === fieldKey);
    const value = fields[fieldKey];
    if (!f || f.type !== 'number' || typeof value !== 'number' || !Number.isFinite(value)) continue;
    out.push({ key: 'project.amounts', label: f.label, value: `${value}${amounts.currency ? ` ${amounts.currency}` : ''}` });
  }
  // BAO-8, sous-étape 4c-1 (CH-178) : répartition prévue (champ `text`), une valeur « montants » par entrée lisible, jamais la
  // liste entière (IA-ANON relève le nombre de chaque valeur) ; une liste illisible n'envoie rien.
  const split = amounts.cfg?.plannedSplitField ? type.fields.find((x) => x.key === amounts.cfg!.plannedSplitField) : undefined;
  if (amounts.cfg && split && split.type === 'text') {
    for (const e of plannedSplitEntries(type, amounts.cfg, fields)) {
      out.push({ key: 'project.amounts', label: `${split.label} ${e.year}`, value: `${e.amount}${amounts.currency ? ` ${amounts.currency}` : ''}` });
    }
  }
  return out;
}

/** Même neutralisation que le paquet de contexte : coupe, aplatit, retire chevrons, crochets et toute occurrence du jeton. */
function neutralize(value: string, token: string, max: number): string {
  let s = String(value)
    .slice(0, max)
    .replace(/[\u0000-\u001F\u007F\u0085\u2028\u2029]+/g, ' ')
    .replace(/</g, '‹')
    .replace(/>/g, '›')
    .replace(/[\[\]]/g, '');
  while (s.includes(token)) s = s.split(token).join('');
  return s.trim();
}

const counted = (counts: Record<DataClassKey, number>) =>
  DATA_CLASS_KEYS.filter((k) => counts[k] > 0)
    .map((k) => `${dataClass(k).noun} (${counts[k]})`)
    .join(', ');

export function applyDataClasses(pack: ContextPack, valuesByItem: ReadonlyMap<string, readonly ClassValue[]>, allowed: readonly DataClassKey[]): { pack: ContextPack; outcome: ClassOutcome } {
  const token = pack.delimiter.replace(/^donnees-/, '');
  if (!/^[0-9A-Za-z]{8,64}$/.test(token) || pack.delimiter !== `donnees-${token}`) throw new Error('Délimiteur du contexte inattendu.');
  const lines = pack.text.split('\n');
  const open = lines.indexOf(`<${pack.delimiter}>`);
  const close = lines.lastIndexOf(`</${pack.delimiter}>`);
  if (open < 0 || close <= open || close - open - 1 !== pack.entries.length) throw new Error('Paquet de contexte incohérent : lignes et éléments ne correspondent pas.');
  pack.entries.forEach((e, i) => {
    if (lines[open + 1 + i] !== e.line) throw new Error('Paquet de contexte incohérent : une ligne ne correspond pas à son élément.');
  });

  const wanted = DATA_CLASS_KEYS.filter((k) => allowed.includes(k));
  const withheld = zero();
  const available = zero();
  /** Parties ajoutables par élément (déjà neutralisées), par classe cochée. */
  const parts = pack.entries.map((e) => {
    const out: { key: DataClassKey; text: string }[] = [];
    for (const v of (e.itemId ? valuesByItem.get(e.itemId) : undefined) ?? []) {
      if (!wanted.includes(v.key)) {
        withheld[v.key] += 1;
        continue;
      }
      const value = neutralize(v.value, token, MAX_OF[v.key]);
      if (!value) continue;
      available[v.key] += 1;
      out.push({ key: v.key, text: ` | ${neutralize(v.label, token, LABEL_MAX)} : ${value}` });
    }
    return out;
  });

  // Consigne « certains éléments ne t'ont pas été transmis » : déjà là si le paquet est partiel, sinon ajoutée dès qu'une
  // classe est coupée (elle compte dans la borne : le paquet seul tient toujours avec elle, `buildContextPack` la compte).
  const alreadyTold = lines.slice(0, open).includes(CLASS_CUT_INSTRUCTION);
  const render = (active: readonly DataClassKey[], told: boolean) => {
    const block = pack.entries.map((e, i) => e.line + parts[i]!.filter((p) => active.includes(p.key)).map((p) => p.text).join(''));
    return { block, text: [...lines.slice(0, open), ...(told && !alreadyTold ? [CLASS_CUT_INSTRUCTION] : []), lines[open]!, ...block, ...lines.slice(close)].join('\n') };
  };

  // Borne d'une demande : une classe entière est retirée, la plus volumineuse d'abord (à volume égal, dans l'ordre fixe).
  const active = [...wanted];
  const cut: DataClassKey[] = [];
  const volume = (k: DataClassKey) => parts.reduce((n, p) => n + p.filter((x) => x.key === k).reduce((m, x) => m + x.text.length, 0), 0);
  let rendered = render(active, false);
  while (active.length > 0 && rendered.text.length > CONTEXT_MAX_CHARS) {
    let biggest = 0;
    active.forEach((k, i) => {
      if (volume(k) > volume(active[biggest]!)) biggest = i;
    });
    cut.push(active.splice(biggest, 1)[0]!);
    rendered = render(active, true);
  }
  cut.sort((a, b) => DATA_CLASS_KEYS.indexOf(a) - DATA_CLASS_KEYS.indexOf(b));

  const { text, block } = rendered;
  if (text.split(`<${pack.delimiter}>`).length !== 2 || text.split(`</${pack.delimiter}>`).length !== 2) throw new Error('Délimiteur du contexte non unique.');

  const added = zero();
  for (const k of active) added[k] = available[k];
  const cutNotice = cut.length ? `${cut.map((k) => `${dataClass(k).noun} au-delà des bornes d’une demande (${available[k]} valeurs non envoyées)`).join(' ; ')}` : null;
  const partialNotice = cutNotice ? (pack.partialNotice ? `${pack.partialNotice.replace(/\.$/, '')} ; ${cutNotice}.` : `Réponse fondée sur un contexte partiel : ${cutNotice}.`) : pack.partialNotice;
  const notices = [
    ...pack.notices.filter((n) => n !== pack.partialNotice),
    ...(counted(added) ? [`Données ajoutées par le réglage de l’Espace de travail : ${counted(added)}.`] : []),
    ...(counted(withheld) ? [`Données retirées avant l’envoi (réglage « Données envoyées à l’IA ») : ${counted(withheld)}.`] : []),
    ...(wanted.length && !counted(added) && !cut.length ? [`Réglage de l’Espace de travail : ${classNouns(wanted)} cochés ; aucune valeur de ce genre dans les éléments envoyés.`] : []),
    ...(partialNotice ? [partialNotice] : []),
  ];

  return {
    pack: {
      ...pack,
      text,
      entries: pack.entries.map((e, i) => ({ ...e, line: block[i]! })),
      notSent: [...pack.notSent, ...cut.map((k) => ({ label: dataClass(k).label, reason: 'limit' as const, count: available[k] }))],
      notices,
      partialNotice,
      size: text.length,
    },
    outcome: { added, withheld, cut },
  };
}
