/**
 * Conflits de synchronisation (C4, ADR-K9). Le point compare, clé par clé, les changements faits par l'auteur (valeur de
 * base lue, valeur écrite) à l'état actuel de l'objet ; il en tire une fusion automatique (clés différentes) ou un
 * conflit (même clé, valeurs différentes). Règles pures, sans entrée-sortie, **sauf une exception déclarée** (tranche
 * T6 ; relecture du troisième tour) : le canal des écritures sans événement (`noteUnrecordedWrite`,
 * `unrecordedWritesOf`, `clearUnrecordedWrites`), seul état mutable de ce fichier — une liste par session d'espace
 * (clé faible), remplie par un module qui écrit une entité répliquée sans événement d'historique et vidée par le crochet
 * de capture du module `sync` à chaque transaction. C'est un **ajout au contrat de capture P3-1** (la transaction
 * signalée ne nomme que les entités de ses événements, `CaptureTransaction.notices`), placé ici parce que `core/sync` est
 * le seul endroit que les modules écrivains (finance, portefeuille) et `sync` (poste et point) importent sans franchir
 * une frontière de module ; à inscrire au journal de `docs/CONTRACTS.md` et au registre à l'intégration (le contrat P3-1,
 * `src/backend/modules/types.ts`, n'est pas dans le périmètre de la tranche). Utilisateurs aujourd'hui : les seules
 * `finance.setCapacity` et `portfolio.setCapacity` (capacité saisie de nouveau à sa valeur actuelle).
 */
import type { ConflictDetail } from './protocol';
import type { FieldChange } from './operations';

/** État actuel d'un objet du noyau au point (valeurs des clés comparables). */
export interface ItemSnapshot {
  rev: number;
  title: string;
  phase: string | null;
  state: string;
  fields: Record<string, unknown>;
  deleted: boolean;
  projectId: string;
}

/** Égalité de valeurs de champs (JSON : ordre des clés d'objet sans importance). */
export function sameValue(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b);
}

function canonical(v: unknown): string {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
    .join(',')}}`;
}

/** Valeur actuelle d'une clé (`title`, `phase`, `state`, `fields.<clé>`). */
export function currentValue(item: ItemSnapshot, key: string): unknown {
  if (key === 'title') return item.title;
  if (key === 'phase') return item.phase;
  if (key === 'state') return item.state;
  if (key.startsWith('fields.')) return item.fields[key.slice('fields.'.length)] ?? null;
  return undefined;
}

/** Clés que l'auteur a lui-même fournies dans `items.update` (les champs calculés n'en font jamais partie). */
export function providedKeys(params: { title?: unknown; phase?: unknown; fields?: Record<string, unknown> | undefined }): string[] {
  const keys: string[] = [];
  if (params.title !== undefined) keys.push('title');
  if (params.phase !== undefined) keys.push('phase');
  for (const k of Object.keys(params.fields ?? {})) keys.push(`fields.${k}`);
  return keys;
}

export type UpdateAnalysis =
  /** Rejouée telle quelle réduite aux clés changées (révision actuelle) : fusion, ou simple réduction si à jour. */
  | { kind: 'apply'; params: Record<string, unknown>; merged: boolean }
  | { kind: 'conflict'; detail: ConflictDetail };

/**
 * `items.update` : l'opération est **réduite** aux clés fournies qui ont réellement changé (jamais une réécriture des
 * autres clés avec des valeurs lues avant) ; révision dépassée : fusion si aucune de ces clés n'a changé au point vers
 * une autre valeur, sinon conflit `same-field`. Objet supprimé au point : conflit `deleted-modified`.
 */
export function analyzeUpdate(
  params: { id: string; rev: number; title?: unknown; phase?: unknown; fields?: Record<string, unknown> | undefined },
  changes: readonly FieldChange[] | undefined,
  item: ItemSnapshot,
  concurrent?: boolean,
): UpdateAnalysis {
  const provided = providedKeys(params);
  const changed = changes ? changes.filter((c) => provided.includes(c.key)) : provided.map((key) => ({ key, before: undefined, after: undefined }));
  const reduced = (rev: number): Record<string, unknown> => {
    const out: Record<string, unknown> = { id: params.id, rev };
    const keys = new Set(changed.map((c) => c.key));
    if (keys.has('title')) out.title = params.title;
    if (keys.has('phase')) out.phase = params.phase;
    const fields: Record<string, unknown> = {};
    for (const k of Object.keys(params.fields ?? {})) if (keys.has(`fields.${k}`)) fields[k] = params.fields![k];
    if (Object.keys(fields).length) out.fields = fields;
    return out;
  };
  // Concurrence : base causale si connue (révisions locales et du point pouvant différer), sinon la révision.
  const stale = concurrent ?? item.rev !== params.rev;
  if (item.deleted) {
    return {
      kind: 'conflict',
      detail: { kind: 'deleted-modified', entityKind: 'item', entityId: params.id, projectId: item.projectId, fields: changed.map((c) => ({ key: c.key, base: c.before ?? null, mine: c.after ?? null, theirs: null })) },
    };
  }
  if (!stale) return { kind: 'apply', params: changes ? reduced(item.rev) : { ...params, rev: item.rev }, merged: false };
  // Sans changements connus (opération d'une version antérieure), aucune fusion sûre : conflit sur les clés fournies.
  if (!changes) {
    return {
      kind: 'conflict',
      detail: { kind: 'same-field', entityKind: 'item', entityId: params.id, projectId: item.projectId, fields: provided.map((key) => ({ key, base: null, mine: valueOfParam(params, key), theirs: currentValue(item, key) ?? null })) },
    };
  }
  const clashes = changed.filter((c) => {
    const theirs = currentValue(item, c.key);
    return !sameValue(theirs, c.before) && !sameValue(theirs, c.after);
  });
  if (clashes.length) {
    // Toute l'opération est présentée (revue MC10-K-2) : les clés en conflit **et** les autres clés changées par l'auteur
    // (celles-ci ne sont jamais perdues ni appliquées à moitié en silence ; l'arbitrage décide de l'ensemble).
    return {
      kind: 'conflict',
      detail: { kind: 'same-field', entityKind: 'item', entityId: params.id, projectId: item.projectId, fields: changed.map((c) => ({ key: c.key, base: c.before ?? null, mine: c.after ?? null, theirs: currentValue(item, c.key) ?? null })) },
    };
  }
  return { kind: 'apply', params: reduced(item.rev), merged: true };
}

function valueOfParam(params: { title?: unknown; phase?: unknown; fields?: Record<string, unknown> | undefined }, key: string): unknown {
  if (key === 'title') return params.title ?? null;
  if (key === 'phase') return params.phase ?? null;
  return params.fields?.[key.slice('fields.'.length)] ?? null;
}

/**
 * `items.transition` à révision dépassée : rejouée sur la révision actuelle si l'état de départ lu par l'auteur est
 * toujours l'état de l'objet ; sinon conflit `transition-invalid`. Objet supprimé : `deleted-modified`.
 */
export function analyzeTransition(params: { id: string; rev: number; to: string }, changes: readonly FieldChange[] | undefined, item: ItemSnapshot, concurrent?: boolean): UpdateAnalysis {
  const from = changes?.find((c) => c.key === 'state')?.before;
  const detail = (kind: ConflictDetail['kind']): UpdateAnalysis => ({
    kind: 'conflict',
    detail: { kind, entityKind: 'item', entityId: params.id, projectId: item.projectId, fields: [{ key: 'state', base: from ?? null, mine: params.to, theirs: item.deleted ? null : item.state }] },
  });
  if (item.deleted) return detail('deleted-modified');
  if (!(concurrent ?? item.rev !== params.rev)) return { kind: 'apply', params: { ...params, rev: item.rev }, merged: false };
  if (from !== undefined && sameValue(from, item.state)) return { kind: 'apply', params: { ...params, rev: item.rev }, merged: true };
  return detail('transition-invalid');
}

/** `items.delete` d'un objet modifié depuis la lecture de l'auteur : conflit `deleted-modified` (jamais en silence). */
export function analyzeDelete(params: { id: string; rev: number }, item: ItemSnapshot, concurrent?: boolean): UpdateAnalysis {
  if (item.deleted || !(concurrent ?? item.rev !== params.rev)) return { kind: 'apply', params: { ...params, rev: item.rev }, merged: false };
  return { kind: 'conflict', detail: { kind: 'deleted-modified', entityKind: 'item', entityId: params.id, projectId: item.projectId, fields: [{ key: 'deleted', base: false, mine: true, theirs: false }] } };
}

/**
 * Écriture d'une **entité répliquée qui n'est pas un objet du noyau** (capacité d'une ressource, date d'un jalon, rôle
 * de projet…), rejouée au point (tranche T6 de la fiche `sync-documents` ; garde-fou du propriétaire : une divergence
 * entre sources est visible et arbitrable, la synchronisation ne choisit pas quelle vérité métier écraser).
 *
 * - `point` : changements constatés par le rejeu au point, lus dans l'événement qu'il vient d'écrire — `before` est la
 *   valeur du point (« au point »), `after` celle que le rejeu écrit ;
 * - `author` : changements lus par l'auteur sur son poste (`before` = sa valeur de base, `after` = ce qu'il a écrit),
 *   `undefined` s'ils sont inconnus (poste d'une version antérieure : opération sans `changes`) ;
 * - `concurrent` : pour chaque opération **d'un autre nœud** appliquée sur cette entité depuis la base causale de
 *   l'auteur, les clés qu'elle a écrites, ou `null` si elles sont inconnues ;
 * - `params` : paramètres de l'opération (premier niveau), c'est-à-dire les valeurs saisies par l'auteur.
 *
 * Deux règles, chacune suffit :
 *
 * 1. **Concurrence** — une clé est en conflit si le rejeu change sa valeur au point **et** si une opération concurrente
 *    l'a écrite. Aucune opération concurrente, ou aucune qui ait écrit une clé changée : l'écriture s'applique (clés
 *    différentes : rien n'est écrasé, et le poste de l'auteur, qui rejoue ensuite ces écritures plus anciennes, ne les
 *    voit pas toucher sa clé : mêmes valeurs partout). Pourquoi la seule écriture concurrente décide, jamais la seule
 *    comparaison des valeurs :
 *    - le poste de l'auteur rejoue **après** sa propre écriture les opérations concurrentes qu'il n'avait pas reçues ;
 *      une clé écrite par l'une d'elles y prend donc sa valeur. Appliquer quand même l'écriture de l'auteur au point
 *      laisserait le point et ce poste sur deux valeurs différentes. Option prudente, écrite : une clé changée puis
 *      remise à sa valeur de base par un autre poste reste un conflit ;
 *    - à l'inverse, refuser une écriture dont aucune opération concurrente n'a écrit la clé laisserait la valeur refusée
 *      sur le poste de l'auteur (aucune opération reçue ne la réécrit). Une valeur du point différente de la base de
 *      l'auteur sans écriture concurrente ne vient que d'un écart déjà présenté sur ce poste (refus « droit retiré »,
 *      par exemple) : la nouvelle saisie s'applique et les postes se rejoignent.
 *    Une valeur que le rejeu ne change pas (déjà celle du point) n'est jamais un conflit. **Clés inconnues** (`null` :
 *    opération journalisée par le point avant sa mise à jour, sans changements de son auteur ; relecture du second tour,
 *    sonde S7) : jamais tenues pour écrites, l'écriture s'applique comme avant la tranche T6. Les tenir pour écrites
 *    présentait un conflit qui annonçait la valeur du point appliquée sur ce poste, ce qui est faux quand l'opération
 *    concurrente n'écrit pas la clé (référence de base capturée, par exemple), et laissait ce poste divergent. Limite
 *    écrite : une écriture concurrente de la même clé, appliquée au point avant sa mise à jour par un poste qui
 *    n'envoyait pas ses changements, n'est pas détectée (comme avant T6).
 *
 * 2. **Rejeu d'un autre sens** (relecture du tour 2 de T6, défaut R7) — une clé décrite par l'auteur qui part au point
 *    de **la même valeur** que chez l'auteur (`before` égaux) et que le rejeu y écrit avec **une autre valeur** (`after`
 *    différents) : l'écriture dépend d'un contexte qui diffère au point (unité et période d'une capacité relues dans la
 *    méthode du projet, migrée sur un autre poste entre-temps : 5 « j » saisis qui deviendraient 5 « h »). Toujours un
 *    conflit, présenté sous la clé `context.<clé>` (`isContextKey` : présentée, jamais saisie) avec la valeur de
 *    l'auteur (« la vôtre ») et celle que le point écrirait (« au point »). **Seulement pour une valeur relue dans le
 *    contexte**, c'est-à-dire une clé qui n'est pas un paramètre de l'opération (relecture du second tour, défaut
 *    majeur, sondes S4 et S6). Une clé qui en est un (`params`) porte la saisie de l'auteur, que le rejeu écrit telle
 *    quelle ; sa valeur décrite peut être **rendue** d'après d'autres données (textes des permissions d'un rôle, qui
 *    citent le nom d'un projet renommé entre-temps sur un autre poste) sans que la saisie change de sens : jamais un
 *    conflit de la règle 2, la règle 1 décide. Valeurs de départ différentes : la règle 1 décide aussi. Sans les
 *    changements de l'auteur, rien à comparer : règle 1 seule (limite écrite). Audit des méthodes captées (rapport du
 *    troisième tour, essai « R1 (audit…) ») : aucune n'écrit une valeur rendue sous une clé qui n'est pas un paramètre,
 *    hors création (entité créée : jamais analysée) et retrait (valeur écrite vide des deux côtés).
 *
 * Présentation (comme `analyzeUpdate`, revue MC10-K-2) : toute l'écriture — clés changées par le rejeu (en conflit ou
 * non) avec base (« avant » de l'auteur, `null` s'il est inconnu), valeur de l'auteur et valeur du point, puis les clés
 * du contexte. Conflit de la seule règle 2 sans clé changée : toutes les clés du rejeu sont présentées, pour que la
 * donnée visée et sa valeur restent lisibles et saisissables.
 *
 * Limite générale écrite (relectures du tour 2, sondes R4 et RV1) : seules les clés des changements de l'événement sont
 * comparées. Une colonne écrite par la méthode mais absente de ces changements (compte associé à un rôle de projet ;
 * heure et auteur de la dernière modification d'une ligne ; colonne JSON réécrite entière quand deux postes y changent
 * deux clés différentes : même contenu, clés dans un autre ordre selon l'ordre des rejeux) échappe aux deux règles :
 * deux postes peuvent y diverger sans conflit. Correctif dans chaque module : porter ces colonnes dans les changements
 * (clé par clé pour une colonne JSON), ou les rendre indépendantes de l'ordre des rejeux (JSON à clés triées). Capacités
 * (quatrième tour) : chaque écriture pose l'heure et l'auteur de son opération, et toute écriture concurrente de la même
 * capacité est refusée au point (conflit de la règle 1, ou saisie égale refusée sans conflit) — l'ordre des rejeux n'y
 * compte plus.
 *
 * Rejeu reçu (quatrième tour) : une valeur relue dans le contexte et déclarée en paramètre par le contrat de la méthode
 * est figée par le point dans l'opération distribuée (`pinnedContext`) ; un poste ne la relit jamais dans son propre
 * contexte, qui peut avoir changé avant la réception (sondes Z2, Z2b et Z2c).
 */
export function analyzeEntityWrite(input: {
  point: readonly FieldChange[];
  author: readonly FieldChange[] | undefined;
  concurrent: readonly (readonly string[] | null)[];
  params?: unknown;
}): ConflictDetail['fields'] | null {
  const changed = input.point.filter((c) => !sameValue(c.before, c.after));
  // Règle 1 : clés écrites par une opération concurrente ; clés inconnues (`null`) jamais tenues pour écrites.
  const written = (key: string) => input.concurrent.some((keys) => keys !== null && keys.includes(key));
  const authorOf = (key: string) => input.author?.find((a) => a.key === key);
  const params = input.params !== null && typeof input.params === 'object' && !Array.isArray(input.params) ? (input.params as Record<string, unknown>) : null;
  const isParam = (key: string) => params !== null && Object.prototype.hasOwnProperty.call(params, key);
  // Règle 2 : valeur relue dans le contexte (clé qui n'est pas un paramètre), décrite par l'auteur, partie de la même
  // valeur au point, écrite avec une autre valeur.
  const divergent = input.point.filter((c) => {
    if (isParam(c.key)) return false;
    const a = authorOf(c.key);
    return a !== undefined && sameValue(a.before, c.before) && !sameValue(a.after, c.after);
  });
  if (!divergent.length && !changed.some((c) => written(c.key))) return null;
  const isDivergent = (key: string) => divergent.some((d) => d.key === key);
  const ownChanged = changed.filter((c) => !isDivergent(c.key));
  const own = ownChanged.length || !divergent.length ? ownChanged : input.point.filter((c) => !isDivergent(c.key));
  return [
    ...own.map((c) => ({ key: c.key, base: authorOf(c.key)?.before ?? null, mine: c.after ?? null, theirs: c.before ?? null })),
    ...divergent.map((c) => ({ key: `${CONTEXT_KEY_PREFIX}${c.key}`, base: authorOf(c.key)?.before ?? null, mine: authorOf(c.key)?.after ?? null, theirs: c.after ?? null })),
  ];
}

/**
 * Contexte **figé** dans l'opération que le point distribue (tranche T6, quatrième tour ; relecture du troisième tour,
 * défaut majeur, sondes Z2, Z2b et Z2c). Une écriture dont le rejeu relit une valeur dans le contexte (unité et période
 * d'une capacité, relues dans la méthode du projet) n'est déterministe qu'à contexte égal ; or un poste rejoue une
 * opération reçue **après** ses propres écritures que le point a appliquées après elle (migration de la méthode faite
 * sans avoir tiré, par exemple) : il y relisait un autre contexte que le point (5 « j » saisis devenus 5 « h » chez lui
 * seul, sans conflit ni divergence présentée). Le point fige donc dans l'opération distribuée les valeurs qu'il a
 * écrites pour ces clés, et le module les reprend telles quelles au rejeu reçu (« le point fait foi »).
 *
 * - `params` : paramètres de l'opération (premier niveau) ;
 * - `point` : changements écrits par le rejeu au point sur la seule entité de l'écriture (`after` = valeur écrite) ;
 * - `declared` : la clé est-elle un paramètre déclaré par le contrat de la méthode ?
 *
 * Rend les paramètres complétés des valeurs écrites des clés **relues dans le contexte** (absentes des paramètres) que
 * le contrat de la méthode déclare en paramètre — jamais une autre clé (l'opération resterait illisible pour le poste) ;
 * les paramètres d'origine sont gardés tels quels. `null` si aucune clé n'est à figer (aucun changement de l'opération
 * distribuée).
 */
export function pinnedContext(params: unknown, point: readonly FieldChange[], declared: (key: string) => boolean): Record<string, unknown> | null {
  if (params === null || typeof params !== 'object' || Array.isArray(params)) return null;
  const given = params as Record<string, unknown>;
  const added: Record<string, unknown> = {};
  for (const c of point) if (!Object.prototype.hasOwnProperty.call(given, c.key) && declared(c.key)) added[c.key] = c.after ?? null;
  return Object.keys(added).length ? { ...given, ...added } : null;
}

/**
 * Écriture d'une entité répliquée **sans événement d'historique** (relecture du second tour de T6, sondes S3, S8 et
 * S10) : capacité saisie de nouveau à sa valeur actuelle (`setCapacity` réécrit la ligne pour que la saisie soit captée,
 * défaut R6, sans rien inscrire à l'historique). Sans événement, la transaction ne nomme aucune entité
 * (`CaptureTransaction.notices`) : ni le poste de l'auteur (entité d'un refus présenté, « Renvoyer ma saisie »), ni le
 * point (concurrence) ne savaient laquelle elle écrit. Le module la déclare ici, dans la transaction de l'écriture ; le
 * crochet de capture du module `sync` la lit dans la même transaction (`unrecordedWritesOf`), puis l'efface
 * (`clearUnrecordedWrites`, toujours, transaction validée ou annulée : essai C25). Au point, une telle saisie est
 * refusée sans conflit quand une opération d'un autre nœud a écrit sur la même entité depuis la base causale de
 * l'auteur (relecture du troisième tour, sondes Z3 et Z3b) : toute écriture appliquée y pose l'heure et l'auteur de son
 * opération, et chaque poste rejoue les opérations du point dans son ordre — la saisie, rejouée au point après ces
 * opérations, y aurait laissé son heure et son auteur, quand le poste de l'auteur, qui les rejoue après elle, garde ceux
 * de la dernière. Refusée, elle n'est pas distribuée : la valeur est la même partout, rien n'est écrasé.
 *
 * - `changes` : valeurs de l'entité après l'écriture, inchangées (`before` = `after`) ;
 * - `summary` : résumé lisible et **neutre** de la valeur saisie (« Capacité de Claire : 7 j par semaine ») — lu aussi
 *   par le point, où l'écriture est égale alors qu'elle a pu changer la valeur sur le poste de l'auteur (sonde Z4) ;
 *   sinon `null` ;
 * - `operationId` : opération en cours (`session.callInfo().operationId`). Une déclaration d'une transaction annulée
 *   avant le crochet (opération en échec) n'est jamais lue pour une autre opération. Limite écrite : une déclaration
 *   faite dans un point de sauvegarde annulé (transaction imbriquée en échec, rattrapé par l'appelant) reste lue pour
 *   la transaction englobante de la même opération ; aucune méthode captée d'aujourd'hui n'appelle `setCapacity` ainsi.
 */
export interface UnrecordedWrite {
  entityKind: string;
  entityId: string;
  projectId: string | null;
  changes: FieldChange[];
  summary: string | null;
  operationId: string | null;
}

/**
 * Déclarations en cours, par session d'espace (clé faible : rien ne survit à la session). Seul état de ce fichier,
 * jamais une entrée-sortie ; vidé à chaque transaction signalée au crochet de capture.
 */
const unrecordedWrites = new WeakMap<object, UnrecordedWrite[]>();

/** Déclare une écriture sans événement dans la transaction en cours de `session` (voir `UnrecordedWrite`). */
export function noteUnrecordedWrite(session: object, write: UnrecordedWrite): void {
  const list = unrecordedWrites.get(session) ?? [];
  list.push({ ...write, changes: write.changes.map((c) => ({ ...c })) });
  unrecordedWrites.set(session, list);
}

/** Écritures sans événement déclarées dans `session` pour l'opération `operationId` (transaction en cours). */
export function unrecordedWritesOf(session: object, operationId: string | null): UnrecordedWrite[] {
  return (unrecordedWrites.get(session) ?? []).filter((w) => w.operationId === operationId);
}

/** Efface les déclarations de `session` (fin du crochet de capture d'une transaction). */
export function clearUnrecordedWrites(session: object): void {
  unrecordedWrites.delete(session);
}

/**
 * Préfixe des clés du **contexte** d'une écriture dans un conflit (règle 2 d'`analyzeEntityWrite`) : valeur que le rejeu
 * au point écrirait autrement que l'auteur (unité d'une capacité relue dans une méthode migrée, par exemple).
 */
export const CONTEXT_KEY_PREFIX = 'context.';
/** Clé du contexte (présentée ; jamais une valeur à saisir ni un paramètre de l'écriture). */
export function isContextKey(key: string): boolean {
  return key.startsWith(CONTEXT_KEY_PREFIX);
}

/**
 * Identifiant d'entité d'un conflit borné à la forme du fil (`conflictDetailSchema` : 64 caractères) : tel quel s'il
 * tient, sinon ses 47 premiers caractères, `#` et une empreinte de 16 chiffres hexadécimaux (deux FNV-1a 32 bits,
 * déterministe et sans entrée-sortie : même valeur au point et sur le poste). Une clé naturelle longue (projet et nom
 * d'une ressource de 200 caractères) ne rend jamais la réponse du point illisible pour le poste.
 */
export function boundedEntityId(id: string): string {
  if (id.length <= 64) return id;
  const fnv = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < id.length; i++) {
      h ^= id.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  };
  return `${id.slice(0, 47)}#${fnv(0x811c9dc5)}${fnv(0x050c5d1f)}`;
}

/** Libellés présentés des sortes de conflits. */
export const CONFLICT_KIND_LABELS: Record<ConflictDetail['kind'], string> = {
  'same-field': 'même champ modifié sur deux postes',
  'deleted-modified': 'objet supprimé d’un côté, modifié de l’autre',
  'transition-invalid': 'changement de statut devenu impossible',
  reference: 'référence lisible différente au point',
  'project-code': 'code de projet déjà utilisé',
  'document-version': 'deux versions d’un même document',
  'right-removed': 'droit retiré pendant le travail hors ligne',
  'proposal-decision': 'décision d’une proposition différente au point',
};
