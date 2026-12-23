/**
 * Lecture contrôlée d'un fichier choisi : ouvert sans suivre de lien, un seul nom, et son chemin désigne toujours le fichier ouvert.
 * Sans la base ni les textes d'un module : le programme des dossiers partagés s'en sert aussi (`shared/documents-copy.ts`).
 */
import { closeSync, fstatSync, lstatSync, type BigIntStats } from './fs';
import { openNoFollowSync, READ_NONBLOCK } from './bounded-file';
import { COPY_PLACE } from './place';

/** Windows (ou Windows simulé par les essais, `COPY_PLACE.platform`) : un fichier en lecture seule n'y est retiré qu'en perdant l'attribut, commun à tous ses noms. */
export function onWindows(): boolean {
  return (COPY_PLACE.platform ?? process.platform) === 'win32';
}

/**
 * Relevé final de la source choisie (`readChosenSource`, D-232) : le chemin (`now`, `lstat` bigint) désigne-t-il encore le nœud ouvert
 * et lu (`held`, `fstat` bigint du descripteur), et en est-il le seul nom ? `names` : un second nom ; `changed` : absent, autre chose
 * qu'un fichier ordinaire, ou autre nœud ; `same` sinon. Même nœud : même numéro ; numéro 0 (système de fichiers qui n'en donne pas) :
 * même taille et même date de modification, le recoupement d'`openNoFollowSync` sous Windows. Volume comparé hors Windows seulement
 * (sous Windows, deux API de relevé : risque de faux refus non éprouvé). Limite écrite : sous une vraie course entre processus, le
 * nombre de noms peut se lire 1 pendant le retrait d'un second nom (constaté sous Linux, ext4) ; Node n'offre ni `openat` ni lecture
 * sûre par descripteur de dossier.
 */
export function chosenNodeVerdict(held: BigIntStats, now: BigIntStats | undefined, windows: boolean): 'same' | 'names' | 'changed' {
  if (now === undefined || !now.isFile()) return 'changed';
  if (now.nlink > 1n) return 'names';
  if (!windows && now.dev !== held.dev) return 'changed';
  const sameNode = held.ino !== 0n ? now.ino === held.ino : now.size === held.size && now.mtimeNs === held.mtimeNs;
  return sameNode ? 'same' : 'changed';
}

/**
 * Raison d'un refus de la lecture contrôlée d'une source choisie (`withChosenSource`) : `tookPlace`, un lien a pris la place du
 * fichier entre la marche et l'ouverture ; `link`, le fichier est un lien ou l'un de ses dossiers est un lien ou n'est pas à sa
 * place ; `names`, le fichier a plus d'un nom ; `changed`, le chemin ne désigne plus le nœud ouvert, ou sa taille ou sa date ont
 * changé pendant l'usage.
 */
export type ChosenSourceRefusal = 'tookPlace' | 'link' | 'names' | 'changed';

/**
 * Usage du descripteur contrôlé par `withChosenSource` : `fd` est ouvert en lecture sur la source, `held` est son relevé d'avant
 * l'usage (`fstat` en `bigint`). `verify()` fait les contrôles d'après (voir `withChosenSource`, étape 6) : un usage qui publie
 * lui-même ce qu'il a lu l'appelle juste avant de publier. Dès son premier appel, qu'elle réussisse ou lève un refus, ces contrôles
 * sont tenus pour faits et ne sont jamais refaits : un usage qui attrape son refus ne garde ni ne publie rien. L'usage ne ferme
 * jamais `fd`. Il peut rendre une promesse : la suite s'enchaîne sur elle.
 */
export type ChosenSourceUse<R> = (fd: number, held: BigIntStats, verify: () => void) => R;

/** Réglages du service des documents, tous facultatifs ; sans eux, le comportement de la lecture d'un modèle (D-232). */
export interface ChosenSourceOptions<R> {
  /** Erreur de l'ouverture (autre qu'un lien) ou du premier relevé : valeur rendue à la place ; absent, l'erreur est relancée. */
  openFailure?: (e: unknown) => R;
  /** Faux pour une valeur dont rien n'a été gardé (copie qui n'a pas abouti) : elle est rendue sans les contrôles d'après. */
  afterUse?: (value: Awaited<R>) => boolean;
  /** Marche à refaire : premier élément lié du chemin, ou `null`. Défaut : la marche de la source choisie (`chosenSourceLink`). */
  walk?: (path: string) => string | null;
  /** Erreur à lever pour un refus ; `path` est l'élément lié pour `link`, le chemin lu sinon. Défaut : les textes des modèles. */
  refusal?: (why: ChosenSourceRefusal, path: string) => unknown;
}

export type CheckedSourceOptions<R> = ChosenSourceOptions<R> & Required<Pick<ChosenSourceOptions<R>, 'walk' | 'refusal'>>;

/** Ferme un descripteur sans erreur (la fermeture d'une précaution ne fait jamais échouer le geste). */
export function closeQuietly(fd: number): void {
  try {
    closeSync(fd);
  } catch {
    /* déjà fermé */
  }
}

/**
 * **La seule suite de lecture contrôlée d'une source choisie** sous la racine des documents ou le dossier de l'espace (CH-12, ligne
 * `TECH.lecture-source-choisie` ; D-232, D234-IMPORT-DOCUMENT-SANS-LIEN) : un modèle (`readChosenSource`), un document
 * (`stageChosenSource`), le changement du dossier des documents (`D234-CHANGEMENT-DOSSIER`, étape b). `chosenPath` est le chemin
 * contrôlé (normalisé ; `chosenRootPlace`). La **première marche** reste chez l'appelant, avant toute ouverture. Dans cet ordre :
 * 1. ouverture sans suivre de lien (`openNoFollowSync`) ; un lien posé à la place du fichier : refus `tookPlace` ; autre erreur à
 *    l'ouverture ou au premier relevé : `opts.openFailure(e)` s'il est donné, sinon relancée ;
 * 2. `held`, relevé du descripteur (`fstat` en `bigint`) ; fichier à plus d'un nom : refus `names` (un second nom peut viser un
 *    fichier hors de l'espace, que ni la marche ni l'ouverture sans suivi ne voient) ;
 * 3. **avant tout usage** : marche refaite (refus `link` : un dossier du chemin devenu un lien entre la première marche et
 *    l'ouverture), puis relevé du chemin (`chosenNodeVerdict` : il désigne ce même nœud et en est le seul nom ; sinon refus `names`
 *    ou `changed`). Aucun octet du nœud ouvert n'est lu ni écrit nulle part avant ce verdict ;
 * 4. `use(fd, held, verify)` : l'usage lit **sur ce descripteur**, jamais par une seconde ouverture du chemin ; `verify()` fait les
 *    contrôles de l'étape 6 (usage qui publie lui-même, juste avant de publier). Dès qu'elle a été appelée, **qu'elle ait réussi ou
 *    levé un refus**, ces contrôles sont tenus pour faits : ils ne sont jamais refaits, ni par un second appel (sans effet), ni à
 *    la sortie. Un usage qui attrape le refus de `verify()` ne doit donc rien garder ni publier : la valeur qu'il rend est rendue
 *    telle quelle, sans second refus (décision d'ORCH, D-234 : « faits une fois, jamais refaits ») ;
 * 5. si `opts.afterUse` rend faux pour la valeur rendue, elle est rendue sans les contrôles d'après (rien n'a été gardé) ;
 * 6. sinon, si `verify()` n'a pas été appelée par l'usage : relevé du descripteur (plus d'un nom : refus `names` ; taille ou date de
 *    modification autres que `held` : refus `changed`), marche refaite, relevé du chemin (`chosenNodeVerdict`), marche refaite
 *    encore (un lien remis après la marche précédente). Seul le relevé du chemin dit que le nœud lu est celui du chemin choisi ;
 * 7. fermeture du descripteur, dans tous les cas. Si `use` rend une promesse, les étapes 5 à 7 s'enchaînent sur elle : la même
 *    suite, synchrone ou non.
 * Contrat de l'appelant : les refus et les erreurs des étapes 1 à 3, et toute erreur levée par `use` avant de rendre sa promesse,
 * sont **levés directement** par l'appel, même quand `use` rend une promesse ; seuls ceux des étapes 4 (après le premier `await`)
 * à 6 arrivent par la promesse rendue. Un appelant asynchrone écrit donc `try { await this.withChosenSource(…) } catch …`, jamais
 * `this.withChosenSource(…).catch(…)` seul. `walk` ne rend qu'un chemin (le premier élément lié) ou `null` : la cause précise d'un
 * refus de marche (lien, dossier hors de sa place, autre règle de l'appelant) reste chez l'appelant, qui peut la garder dans sa
 * propre fonction de marche ; `refusal` ne reçoit que `link` et ce chemin.
 * Hors de la règle du disque sans lettre (décision du propriétaire, section D-226, point 17 (d)) : la marche par défaut est celle
 * de la source choisie (`chosenSourceLink`, chemin réel illisible = « à sa place »), jamais `copyLink` ni `refusalOf`.
 * Sous Windows, le volume n'est pas comparé entre le relevé du chemin et celui du descripteur (deux API, risque de faux refus non
 * éprouvé) ; le numéro, si, ou à défaut (numéro 0) la taille et la date. Limites : sous une vraie course entre processus, le nombre
 * de noms peut se lire 1 pendant le retrait d'un second nom (constaté sous Linux, ext4, D-232), et un autre programme du poste peut
 * échanger très vite un dossier du chemin entre la marche d'avant l'usage et l'usage : Node n'offre ni `openat` ni lecture par
 * descripteur de dossier, ces courses sont fermées par les relevés, pas supprimées ; un échange suivi d'un retour du nœud
 * d'origine avant le relevé final ne change pas ce qui est lu (le nœud ouvert, sous la racine) ; au numéro 0, un relevé en retard
 * (cache d'un volume réseau) peut donner un refus « Réessayez », hypothèse non éprouvée. Faux refus possibles d'un cas sain : un
 * nom court 8.3 dans le chemin contrôlé (`atItsPlace` compare la forme longue à la forme courte) ; sous Windows, un fichier en
 * cours d'enregistrement, où l'ouverture émulée lève le refus `tookPlace` après deux écarts de taille ou de date. Rien de cela
 * n'est éprouvé sous Windows avant la troisième recette.
 */
export function withCheckedSource<R>(chosenPath: string, use: ChosenSourceUse<R>, opts: CheckedSourceOptions<R>): R {
  const { walk } = opts;
  const refusal = (why: ChosenSourceRefusal, path = chosenPath): unknown => opts.refusal(why, path);
  let fd: number;
  try {
    fd = openNoFollowSync(chosenPath, READ_NONBLOCK);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ELOOP') throw refusal('tookPlace');
    if (opts.openFailure) return opts.openFailure(e);
    throw e;
  }
  let pending = false;
  try {
    let held: BigIntStats;
    try {
      held = fstatSync(fd, { bigint: true });
    } catch (e) {
      if (opts.openFailure) return opts.openFailure(e);
      throw e;
    }
    if (held.isFile() && held.nlink > 1n) throw refusal('names');
    // Un seul nom sur le descripteur ne prouve pas que ce nom est le chemin choisi (second nom d'un fichier hors de l'espace dont le
    // nom de l'espace est retiré juste après l'ouverture), ni que les dossiers du chemin sont restés à leur place (dossier remplacé
    // par un lien entre la marche de l'appelant et l'ouverture) : marche refaite, puis relevé du chemin.
    const placed = (): void => {
      const moved = walk(chosenPath);
      if (moved !== null) throw refusal('link', moved);
      const verdict = chosenNodeVerdict(held, lstatSync(chosenPath, { bigint: true, throwIfNoEntry: false }), onWindows());
      if (verdict !== 'same') throw refusal(verdict);
    };
    placed();
    // Contrôles d'après : tenus pour faits dès leur premier appel, qu'ils passent ou qu'ils lèvent (jamais refaits).
    let verified = false;
    const verify = (): void => {
      if (verified) return;
      verified = true;
      const now = fstatSync(fd, { bigint: true });
      if (now.nlink > 1n) throw refusal('names');
      if (now.size !== held.size || now.mtimeNs !== held.mtimeNs) throw refusal('changed');
      placed();
      const movedAfter = walk(chosenPath);
      if (movedAfter !== null) throw refusal('link', movedAfter);
    };
    const finish = (value: Awaited<R>): Awaited<R> => {
      if (!opts.afterUse || opts.afterUse(value)) verify();
      return value;
    };
    const result = use(fd, held, verify);
    if (typeof (result as { then?: unknown } | null | undefined)?.then === 'function') {
      pending = true;
      return Promise.resolve(result).then(finish).finally(() => closeQuietly(fd)) as R;
    }
    return finish(result as Awaited<R>) as R;
  } finally {
    if (!pending) closeQuietly(fd);
  }
}
