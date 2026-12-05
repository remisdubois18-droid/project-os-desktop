/**
 * Voies d'un même connecteur (CF-FINALISATION E7-0 ; note de conception de T7 du 2026-12-05, § 4.1,
 * correction 9 de sa relecture ; écart E10) : un descripteur peut décrire **deux voies** d'accès à un même outil (par
 * exemple une API récente à connexion par le navigateur, et une API historique à clé d'accès), dans un bloc `variants`.
 *
 * - Partie commune : format, identifiant, version, libellé, famille, adresse suggérée, documentation.
 * - Chaque voie porte ce qui diffère : son libellé (choix à l'écran), `auth`, `tokenHint`, `tokenHeader`, `headers`,
 *   `resource`, `pagination`, `records` (pointeurs) et son bloc d'accès (`session` ou `oauth`).
 * - **Colonnes communes**, exigées par le schéma : même liste, même ordre, mêmes genres (seuls les pointeurs changent) ;
 *   une connexion qui change de voie garde ainsi ses libellés de colonnes. Garder ses correspondances de valeurs reste à
 *   prouver par essai à chaque changement de voie (correction 14, E7-3).
 * - `resolveVariant` est une **fonction pure** : elle rend un descripteur **plat**, validé par le schéma du descripteur
 *   (`descriptor.ts`), indépendant de l'entrée (copie), sans rien lire ni écrire. Les consommateurs du descripteur plat
 *   (`rest.ts`, `usable.ts`, `service.ts`, `descriptor-source.ts`, `RestSourceForm.tsx`, `source-choice.ts`) ne changent pas.
 * - Voie choisie par la connexion : `remote.source.variant` (valeur non secrète) ; `descriptorForSource` rend le
 *   descripteur plat jugé par la règle d'usage et lu par la lecture (une seule fonction pour les deux, E7-1).
 *
 * Deux voies exactement (une seule voie s'écrit en descripteur plat). Blocs `session` et `oauth` réservés aux
 * descripteurs fournis avec l'application (correction 13). Noyau pur : n'importe que `src/core/**` et `zod`.
 */
import { z } from 'zod';
import { PosError } from '../contracts/errors';
import {
  descriptorSchemaFor,
  parseWithSchema,
  restSourceDescriptorObject,
  type DescriptorOrigin,
  type RestSourceDescriptor,
} from './descriptor';

const NOTHING = 'Rien n’est lu ni écrit.';
const variantKey = z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/, 'Clé de voie invalide : minuscules, chiffres, « - » et « _ », 32 caractères au plus.');

/** Partie propre à une voie : ce qui diffère d'une voie à l'autre, plus son libellé. */
const variantPart = restSourceDescriptorObject
  .pick({ auth: true, tokenHint: true, tokenHeader: true, headers: true, resource: true, pagination: true, records: true, session: true, oauth: true })
  .extend({
    /** Libellé de la voie, montré au choix de la voie (E7-3). */
    label: z.string().trim().min(1).max(100),
    /** Source de vérification propre à la voie ; à défaut, celle de la partie commune. */
    checkedAgainst: z.string().max(200).optional(),
  });

const variantObject = restSourceDescriptorObject
  .pick({ format: true, formatVersion: true, id: true, version: true, label: true, family: true, alsoFamilies: true, baseUrl: true, docsUrl: true, checkedAgainst: true })
  .extend({
    variants: z
      .record(variantKey, variantPart)
      .refine((v) => Object.keys(v).length === 2, 'Deux voies exactement (une seule voie s’écrit en descripteur plat).'),
  });

type VariantShape = z.infer<typeof variantObject>;
export type VariantSourceDescriptor = VariantShape;
/** Descripteur d'une source : plat, ou à deux voies. */
export type AnySourceDescriptor = RestSourceDescriptor | VariantSourceDescriptor;

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Descripteur à voies (par sa forme) : porte un objet `variants`. */
export function hasVariants(d: AnySourceDescriptor | unknown): d is VariantSourceDescriptor {
  return typeof d === 'object' && d !== null && own(d, 'variants') && typeof (d as { variants: unknown }).variants === 'object' && (d as { variants: unknown }).variants !== null;
}

/**
 * Descripteur plat d'une voie, **sans** validation (assemblage seul). La copie profonde des parties est celle que rend la
 * validation par le schéma (`resolveVariant`) ; la copie faite ici garde l'assemblage indépendant de l'entrée même sans elle.
 */
function assemble(d: VariantSourceDescriptor, key: string): unknown {
  const v = d.variants[key]!;
  const copy = <T>(x: T): T => (x === undefined ? x : (JSON.parse(JSON.stringify(x)) as T));
  const flat: Record<string, unknown> = {
    format: d.format,
    formatVersion: d.formatVersion,
    id: d.id,
    version: d.version,
    label: d.label,
    family: d.family,
    ...(d.alsoFamilies !== undefined ? { alsoFamilies: copy(d.alsoFamilies) } : {}),
    baseUrl: copy(d.baseUrl),
    auth: copy(v.auth),
    tokenHint: v.tokenHint,
    ...(v.tokenHeader !== undefined ? { tokenHeader: v.tokenHeader } : {}),
    ...(v.headers !== undefined ? { headers: copy(v.headers) } : {}),
    resource: copy(v.resource),
    pagination: copy(v.pagination),
    records: copy(v.records),
    docsUrl: d.docsUrl,
    checkedAgainst: v.checkedAgainst ?? d.checkedAgainst,
    ...(v.session !== undefined ? { session: copy(v.session) } : {}),
    ...(v.oauth !== undefined ? { oauth: copy(v.oauth) } : {}),
  };
  return flat;
}

/** Signature des colonnes d'une voie : libellés (sans casse ni espaces de bord) et genres, dans l'ordre. */
const columnsSignature = (v: VariantShape['variants'][string]) => JSON.stringify(v.records.columns.map((c) => [c.label.trim().toLowerCase(), c.as]));

function variantSchemaFor(opts: DescriptorOrigin) {
  const flatSchema = descriptorSchemaFor(opts);
  return variantObject.superRefine((d, ctx) => {
    const keys = Object.keys(d.variants);
    // Colonnes communes (même liste, même ordre, mêmes genres).
    const first = keys[0];
    for (const k of keys.slice(1)) {
      if (columnsSignature(d.variants[k]!) !== columnsSignature(d.variants[first!]!)) {
        ctx.addIssue({ code: 'custom', path: ['variants', k, 'records', 'columns'], message: `Les voies « ${first} » et « ${k} » doivent avoir les mêmes colonnes : même liste, même ordre, mêmes genres (seuls les pointeurs changent).` });
      }
    }
    // Chaque voie, résolue, est un descripteur plat valide pour cette origine (règles croisées comprises).
    for (const k of keys) {
      const r = flatSchema.safeParse(assemble(d, k));
      if (r.success) continue;
      for (const i of r.error.issues) {
        const inVariant = i.path.length > 0 && ['auth', 'tokenHint', 'tokenHeader', 'headers', 'resource', 'pagination', 'records', 'session', 'oauth', 'checkedAgainst'].includes(String(i.path[0]));
        ctx.addIssue({ code: 'custom', path: inVariant ? ['variants', k, ...i.path.map((p) => (typeof p === 'symbol' ? String(p) : p))] : i.path.map((p) => (typeof p === 'symbol' ? String(p) : p)), message: i.message });
      }
    }
  });
}

/**
 * Lecture d'un descripteur à deux voies (texte JSON ou objet) : validé, ou refus `VALIDATION` (premier écart en message,
 * chaque écart en détail, chemin `variants.<voie>.…` pour un écart d'une voie). Sans `{ origin: 'fourni' }`, les blocs
 * `session` et `oauth` sont refusés.
 */
export function parseVariantDescriptor(json: unknown, opts: DescriptorOrigin = {}): VariantSourceDescriptor {
  return parseWithSchema(variantSchemaFor(opts), json);
}

/**
 * Descripteur **plat** d'une voie : fonction pure (aucune lecture, aucune écriture, aucun état ; l'entrée n'est jamais
 * modifiée et le résultat ne partage rien avec elle), validé par le schéma du descripteur pour cette origine. Voie
 * inconnue, ou voie qui ne serait pas un descripteur plat valide (par exemple un bloc d'accès hors d'un descripteur
 * fourni) : refus `VALIDATION`.
 */
export function resolveVariant(d: VariantSourceDescriptor, key: string, opts: DescriptorOrigin = {}): RestSourceDescriptor {
  if (typeof key !== 'string' || !own(d.variants, key)) {
    throw new PosError('VALIDATION', `Voie « ${String(key).slice(0, 64)} » inconnue de ce connecteur (voies : ${Object.keys(d.variants).join(', ')}) : connexion inutilisable. ${NOTHING}`);
  }
  return parseWithSchema(descriptorSchemaFor(opts), assemble(d, key));
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Descripteur plat d'une connexion (écart E10) : celui que juge la règle d'usage et que lit la lecture (E7-1 : la même
 * fonction pour les deux). `source` est `remote.source` tel que rangé (jamais validé à la lecture) ; `origin` est celle du
 * descripteur disponible (`fourni` pour un descripteur livré avec l'application).
 * - descripteur plat : rendu tel quel ; une voie demandée est refusée (le connecteur n'en a qu'une) ;
 * - descripteur à voies : voie absente ou illisible → « choisissez la voie » ; inconnue → refus ; sinon la voie résolue.
 */
export function descriptorForSource(d: AnySourceDescriptor, source: unknown, origin: string): { descriptor: RestSourceDescriptor; problem: null } | { descriptor: null; problem: string } {
  if (!isRecord(source)) return { descriptor: null, problem: `Valeurs de la source illisibles : connexion inutilisable. ${NOTHING}` };
  const variant = own(source, 'variant') ? source.variant : undefined;
  if (!hasVariants(d)) {
    if (variant !== undefined) return { descriptor: null, problem: `Ce connecteur n’a qu’une voie : la voie « ${String(variant).slice(0, 64)} » ne vaut pas. Connexion inutilisable. ${NOTHING}` };
    return { descriptor: d, problem: null };
  }
  const labels = Object.entries(d.variants).map(([, v]) => `« ${v.label} »`).join(' ou ');
  if (typeof variant !== 'string' || variant === '') return { descriptor: null, problem: `Choisissez la voie de ce connecteur (${labels}) : connexion inutilisable. ${NOTHING}` };
  try {
    return { descriptor: resolveVariant(d, variant, { origin }), problem: null };
  } catch (e) {
    return { descriptor: null, problem: e instanceof PosError ? e.message : `Voie illisible : connexion inutilisable. ${NOTHING}` };
  }
}
