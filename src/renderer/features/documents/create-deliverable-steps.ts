/**
 * Enchaînement « Créer ce livrable » (mandat D-288, tranche Doc-B2 ; L2.3-a, L2.3-l) : appels existants seulement, `call`
 * injecté (essai sans application), comme le modèle d'exemple (`example-model-steps.ts`).
 *
 * 1. Copie du livrable déjà prête pour la méthode du projet (publiée, même méthode, **même type Document**, non archivée) :
 *    réutilisée telle quelle, rien n'est écrit. Une copie archivée par la personne n'est jamais reprise.
 * 2. Correspondances **calculées d'avance, sans rien écrire** (relecture doc-b2) : sur la copie déjà associée à cette méthode
 *    et à ce type, non publiée (lue par `documents.getTemplate`), sinon sur les emplacements du modèle fourni (lus par
 *    `documents.library`), par la liaison par le nom (`proposeDeliverableBindings`, fonction pure) ; celles que la personne a
 *    déjà enregistrées ne sont jamais remplacées. S'il reste des emplacements sans donnée, l'enchaînement s'arrête et les
 *    nomme : **aucune écriture** (aucune copie ajoutée, aucun lien enregistré), aucune publication, aucun document, aucune
 *    valeur inventée.
 * 3. Sinon : nouvelle copie (`documents.addFromLibrary`) associée au type Document (`documents.associateTemplate`), ou la
 *    copie existante ; correspondances enregistrées (`documents.setBindings`), publication (`documents.publishTemplateVersion`,
 *    qui revalide) ; l'écran ouvre ensuite la génération. Une copie sans méthode, d'une autre méthode ou d'un autre type
 *    Document n'est jamais modifiée : elle appartient à un autre usage.
 *
 * Doc-B3 : pour la copie **préparée par le geste**, un emplacement sans aucune donnée de même nom se relie au repli « à rédiger
 * dans le document » (ou au tableau à remplir) : la note de cadrage, le relevé de décisions et le procès-verbal de mise en
 * production aboutissent sur les méthodes fournies. Une copie que la personne a déjà associée n'est **jamais complétée** par
 * le geste : arrêt nommé, ses liens intacts ; une copie associée **sans aucune correspondance** (geste coupé entre
 * l'association et l'enregistrement des liens, relecture R1) est reprise comme copie préparée. Une donnée de même nom
 * inutilisable (plusieurs, saisie réservée à une personne hors du document, liste à moitié reliée) arrête toujours le geste
 * avant toute écriture.
 *
 * STU-08 (audit du 21/12/2026) : une copie prête, préparée par le geste pour une version **plus ancienne** de la méthode, laisse « à
 * rédiger » des rubriques que la version du projet sait maintenant remplir. Elle n'est ni modifiée ni retirée (les projets restés
 * dans l'ancienne version la gardent) : le geste en prépare une seconde, au nom de la version de la méthode. Si ce n'est pas
 * possible (droits, champs à relier), l'ancienne copie sert, comme avant.
 */
import type { Binding, LibraryEntry, TemplateDetail, TemplateSlot, TemplateSummary } from '../../../core/contracts/api/documents';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { proposeDeliverableBindings } from '../../../core/documents/library-deliverables';
import { isRedactionSource, validateBindings } from '../../../core/documents/sources';
import { MOTS } from './mots-modeles';
import { compareSemver } from '../../../core/domain/semver';
import { findType } from '../../../core/domain/method-model';
import { exampleModelRights, type StepCall, type StepPermission } from './example-model-steps';
import type { Atomic } from '../../api/atomic';

export interface DeliverableEnv {
  libraryKey: string;
  def: MethodDefinition;
  /** Type Document du projet auquel le livrable est destiné. */
  docTypeKey: string;
  /**
   * Droits des écritures de modèles lus **sans trace** avant tout appel (`deliverableRights`) : phrase du refus, ou `null`.
   * Une copie déjà prête n'en a pas besoin ; sinon l'enchaînement s'arrête avant toute écriture (en équipe, un appel refusé
   * s'inscrirait au Journal).
   */
  writeRefusal?: string | null;
  /**
   * DATA-N10 (D-420) : lot de l'écran (`withBatch`, D-314). Fourni, les écritures (copie, association, liens, publication) forment un
   * seul lot : un échec ou un arrêt en cours ne laisse plus une copie à moitié préparée (rien n'est écrit). Absent (essais) : appels
   * successifs, comme avant ; une copie associée sans lien est alors reprise au geste suivant (relecture R1).
   */
  atomic?: Atomic<StepCall>;
}

/** Arrêt nommé décidé après une écriture du lot : le lot est annulé, la phrase est rendue telle quelle. */
class Stop extends Error {
  constructor(readonly outcome: DeliverableOutcome) {
    super(outcome.ok ? '' : outcome.message);
  }
}

export type DeliverableOutcome =
  | { ok: true; templateId: string; reused: boolean }
  | { ok: false; templateId: string | null; message: string; remaining: string[] };

/** Copie de ce livrable (référence « clé vN »), non archivée. */
const isCopyOf = (t: TemplateSummary, key: string) => t.origin === 'library' && (t.originRef === key || (t.originRef ?? '').startsWith(`${key} v`)) && !t.archived;

/** « Procès-verbal (modèle générique, méthode 1.12.0) » : distingue la seconde copie dans les listes. */
const nameForVersion = (name: string, version: string): string => (name.endsWith(')') ? `${name.slice(0, -1)}, méthode ${version})` : `${name} (méthode ${version})`);

/** « a, b et c ». */
const joinFr = (words: readonly string[]): string => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} et ${words.at(-1)}`);

/**
 * Phrase de l'arrêt quand des emplacements restent à relier : lesquels, que rien n'a été écrit, où les relier.
 * `inModels` : une copie de ce livrable, associée à la méthode du projet par la personne, est déjà dans « Modèles de
 * documents » (le geste ne la complète jamais). Sinon (Doc-B3), il ne reste que des emplacements dont la donnée de même nom
 * ne peut pas être reprise seule : plusieurs données de ce nom, saisie réservée à une personne, ou liste à moitié reliée.
 */
export function remainingMessage(name: string, remaining: readonly string[], inModels: boolean): string {
  const what = remaining.length > 1 ? 'ces champs à remplir demandent' : 'ce champ à remplir demande';
  const why = inModels
    ? `${what} votre choix sur votre copie`
    : `${what} votre choix (plusieurs données de ce nom, saisie réservée à une personne, ou tableau dont une colonne ne se relie pas)`;
  const where = inModels
    ? `Reliez-les sur « ${name} » dans « Modèles de documents »`
    : `Ajoutez-le depuis « Modèles de documents » (« Ajouter à mes modèles »), associez-le à la méthode du projet et reliez-les`;
  return (
    `« ${name} » ne peut pas être préparé seul pour la méthode du projet : ${why} : ${joinFr(remaining)}. ` +
    'Rien n’a été écrit ni généré, et aucune valeur n’a été inventée. ' +
    `${where} (à une donnée, ou à « À rédiger dans le document » pour une section que vous rédigerez), puis relancez « Créer ce livrable ».`
  );
}

/**
 * Arrêt de la reprise d'une copie prête pour une autre version de la méthode (relances 1 à 3, R1) : ce qui ne vaut pas, rien d'écrit,
 * puis, pour un compte qui peut écrire les modèles, le geste qui marche (la version publiée a ses liens figés, `MOTS.liensFiges` :
 * nouvelle version du modèle par « Récupérer le fichier… » et « Nouvelle version », relier, publier) ; pour un compte qui ne le peut
 * pas, qui peut le faire (m7), sans l'inviter à importer.
 */
export function otherVersionMessage(name: string, readyFor: string | null, projectVersion: string, issues: readonly string[], canWrite = true): string {
  const forWhat = readyFor ? `pour la version ${readyFor} de la méthode` : 'pour une autre version de la méthode';
  const how = canWrite
    ? `${MOTS.liensFiges} Dans « Modèles de documents », sur « ${name} » : « Récupérer le fichier… », puis « Nouvelle version » ; reliez ces champs, publiez-la, puis relancez « Créer ce livrable ».`
    : 'Seul un compte qui peut modifier les modèles de documents peut en préparer une nouvelle version : demandez-le à un administrateur.';
  // Relecture du chantier studio-assistant : modèle prêt pour une version **plus récente** que celle du projet (par exemple Méthode simple
  // 1.14.0, projet resté en 1.13.0) : l'autre voie, souvent la plus simple, est dite en plus (la phrase d'avant est gardée telle quelle).
  const newer = readyFor !== null && compareSemver(readyFor, projectVersion) > 0;
  const orMigrate = newer ? ` Ou bien faites passer ce projet à la version ${readyFor} de sa méthode, depuis sa « Fiche projet » (le changement dit d’avance ce qui serait retiré) : le modèle prêt lui servira tel quel.` : '';
  return (
    `« ${name} » est déjà prêt ${forWhat}, et ses correspondances ne valent pas pour la version ${projectVersion} de ce projet : ${issues.join(' ')} ` +
    `Rien n’a été écrit ni généré. ${how}${orMigrate}`
  );
}

/**
 * Droits des écritures de « Créer ce livrable », lus **sans trace** : la règle unique du modèle d'exemple
 * (`exampleModelRights`, mêmes quatre écritures), réutilisée telle quelle ; seule la phrase du droit « selon l'élément »
 * est dite pour ce geste (celle du modèle d'exemple parle du « modèle d'exemple »). `null` : les quatre écritures sont permises.
 */
export async function deliverableRights(permission: (method: string) => Promise<StepPermission>): Promise<string | null> {
  let last = 'yes' as StepPermission;
  const refusal = await exampleModelRights(async (method) => (last = await permission(method)));
  if (refusal === null) return null;
  return last === 'partial'
    ? 'Votre droit sur les modèles dépend de l’élément visé : Project OS ne peut pas préparer ce livrable pour vous. Ajoutez-le depuis « Modèles de documents » ou demandez le droit à un administrateur.'
    : refusal;
}

/**
 * Copie préparée par le geste pour une version plus ancienne de la méthode, et qui laisse « à rédiger » une rubrique dont la donnée de
 * même nom existe maintenant. Une copie que la personne a revue (nouvelle version du fichier, autres liens) n'est jamais concernée.
 */
function outdatedCopy(t: TemplateDetail, pub: TemplateDetail['versions'][number], env: DeliverableEnv, docType: ObjectTypeDef): boolean {
  if (t.versions.length !== 1 || !pub.validatedMethodVersion || compareSemver(pub.validatedMethodVersion, env.def.version) >= 0) return false;
  const now = proposeDeliverableBindings(env.libraryKey, pub.slots, [], env.def, docType);
  if (now.remaining.length > 0) return false;
  const sourceNow = new Map(now.bindings.flatMap((b) => (b.kind === 'scalar' ? [[b.slot, b.source] as const] : [])));
  const scalars = pub.bindings.flatMap((b) => (b.kind === 'scalar' ? [b] : []));
  const untouched = scalars.every((b) => isRedactionSource(b.source) || sourceNow.get(b.slot) === b.source);
  return untouched && scalars.some((b) => isRedactionSource(b.source) && !isRedactionSource(sourceNow.get(b.slot) ?? b.source));
}

function messageOf(e: unknown): string {
  const base = e instanceof Error ? e.message : String(e);
  const issues = (e as { issues?: { message: string }[] } | null)?.issues;
  return issues?.length ? `${base} ${issues.map((i) => i.message).join(' ')}` : base;
}

export async function createDeliverable(call: StepCall, env: DeliverableEnv): Promise<DeliverableOutcome> {
  let templateId: string | null = null;
  try {
    const docType = findType(env.def, env.docTypeKey);
    if (!docType) throw new Error('Le type Document du projet est introuvable dans sa méthode.');
    const copies = (await call<TemplateSummary[]>('documents.listTemplates', {})).filter((t) => isCopyOf(t, env.libraryKey) && t.methodKey === env.def.key && t.typeKey === env.docTypeKey);
    // Tranche suites-libelles, relances 1 et 2 (R1, m6) : une copie prête n'est reprise que si ses correspondances valent pour la version
    // de méthode du projet ; les copies prêtes sont essayées dans l'ordre, la première valable est prise. Aucune : arrêt nommé, sans
    // écriture, sur la première.
    const readies = copies.filter((t) => t.publishedVersion !== null);
    let refused: DeliverableOutcome | null = null;
    let outdated: DeliverableOutcome | null = null;
    for (const ready of readies) {
      const t = await call<TemplateDetail>('documents.getTemplate', { templateId: ready.id });
      const pub = t.versions.find((v) => v.version === ready.publishedVersion);
      const errors = pub ? validateBindings(pub.bindings, pub.slots, { def: env.def, docTypeKey: env.docTypeKey }).filter((i) => i.severity === 'error') : [];
      if (errors.length === 0) {
        const reuse: DeliverableOutcome = { ok: true, templateId: ready.id, reused: true };
        if (!pub || !outdatedCopy(t, pub, env, docType)) return reuse;
        outdated ??= reuse;
        continue;
      }
      refused ??= { ok: false, templateId: ready.id, message: otherVersionMessage(t.name, pub?.validatedMethodVersion ?? null, env.def.version, errors.map((e) => e.message), !env.writeRefusal), remaining: [] };
    }
    if (outdated && env.writeRefusal) return outdated;
    if (refused && !outdated) return refused;
    if (env.writeRefusal) return { ok: false, templateId: null, message: env.writeRefusal, remaining: [] };

    // Calcul d'avance, lectures seulement : la copie à reprendre, sinon le modèle fourni.
    let name: string;
    let slots: readonly TemplateSlot[];
    let existing: readonly Binding[] = [];
    let detail: TemplateDetail | null = null;
    if (copies[0] && !outdated) {
      detail = await call<TemplateDetail>('documents.getTemplate', { templateId: copies[0].id });
      const draft = detail.versions.find((v) => v.status === 'draft');
      if (!draft) throw new Error('Ce modèle n’a pas de version à publier.');
      ({ name } = detail);
      slots = draft.slots;
      existing = draft.bindings;
    } else {
      const lib = (await call<LibraryEntry[]>('documents.library', {})).find((l) => l.key === env.libraryKey);
      if (!lib) throw new Error('Ce modèle ne figure pas (ou plus) dans la bibliothèque de cette version de l’application.');
      ({ name, slots } = lib);
      if (outdated) name = nameForVersion(name, env.def.version);
    }
    // Repli « à rédiger » seulement pour une copie que le geste prépare ; jamais sur la copie de la personne (liens intacts).
    // Relecture R1 : une copie associée dont le brouillon n'a **aucune** correspondance est celle d'un geste coupé entre
    // `associateTemplate` et `setBindings` (rien à préserver) : elle est reprise comme copie préparée par le geste.
    const prepared = detail === null || existing.length === 0;
    const planned = proposeDeliverableBindings(env.libraryKey, slots, existing, env.def, docType, { redaction: prepared });
    if (planned.remaining.length > 0 && outdated) return outdated;
    if (planned.remaining.length > 0) return { ok: false, templateId: detail?.id ?? null, message: remainingMessage(name, planned.remaining, detail !== null), remaining: planned.remaining };

    // Tout se relie : écritures, dans un seul lot quand l'écran le fournit.
    const before = detail;
    const writes = async (c: StepCall): Promise<DeliverableOutcome> => {
      let written = before;
      if (!written) {
        written = await c<TemplateDetail>('documents.addFromLibrary', { libraryKey: env.libraryKey, ...(outdated ? { name } : {}) });
        templateId = written.id;
        written = await c<TemplateDetail>('documents.associateTemplate', { templateId: written.id, methodKey: env.def.key, typeKey: env.docTypeKey });
      }
      templateId = written.id;
      const draft = written.versions.find((v) => v.status === 'draft');
      if (!draft) throw new Error('Ce modèle n’a pas de version à publier.');
      // Même règle sur la copie écrite (ses emplacements sont ceux du modèle fourni) : jamais une publication incomplète.
      const proposal = proposeDeliverableBindings(env.libraryKey, draft.slots, draft.bindings, env.def, docType, { redaction: prepared });
      if (proposal.remaining.length > 0) throw new Stop({ ok: false, templateId, message: remainingMessage(written.name, proposal.remaining, !env.atomic || before !== null), remaining: proposal.remaining });
      if (proposal.bindings.length !== draft.bindings.length) await c('documents.setBindings', { versionId: draft.id, bindings: proposal.bindings as Binding[] });
      // Validée pour la version du projet, pas pour la dernière installée : c'est elle qui dit, plus tard, si la copie est d'avant.
      await c('documents.publishTemplateVersion', { versionId: draft.id, methodVersion: env.def.version });
      return { ok: true, templateId, reused: false };
    };
    try {
      return env.atomic ? await env.atomic(writes) : await writes(call);
    } catch (e) {
      // Lot annulé : une copie créée dans le lot n'existe pas ; seule la copie d'avant le geste est encore nommée.
      if (env.atomic) templateId = before?.id ?? null;
      if (e instanceof Stop) return env.atomic && !e.outcome.ok ? { ...e.outcome, templateId } : e.outcome;
      throw e;
    }
  } catch (e) {
    return { ok: false, templateId, message: messageOf(e), remaining: [] };
  }
}
