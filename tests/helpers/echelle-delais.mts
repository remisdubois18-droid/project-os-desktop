/**
 * Majoration des délais d'essai pour un poste lent (profil « lent », voir `profil-essais.mts`) : fonctions pures, sans
 * aucun import de Vitest, donc vérifiables sans lancer de suite.
 *
 * Pourquoi un mécanisme à part : `testTimeout` / `hookTimeout` ne couvrent que les essais sans délai explicite. Or près
 * de 150 essais passent le leur (`it(nom, fn, 60_000)`, `{ timeout: 240_000 }`, `beforeAll(fn, 30_000)`…), et Vitest
 * lit ce nombre tel quel. `vitest-echelle.ts` (API importée de `vitest`) et `runner-echelle.ts` (API reçue dans le
 * contexte d'un essai) l'enveloppent avec ces fonctions : un essai garde son délai écrit, multiplié par l'échelle du
 * poste, sans qu'aucun fichier d'essai ne soit modifié.
 */

/**
 * Plafond d'un délai majoré : 10 minutes. Un essai réellement bloqué (verrou, processus fils) ne coûte pas plus que ce
 * plafond, au lieu de son délai écrit multiplié par l'échelle.
 *
 * Ce plafond ne garantit pas, à lui seul, que l'étape « Unit and integration tests » de la recette Windows
 * (`.github/workflows/recette-windows.yml`) finisse et imprime le résumé de Vitest. Sa durée de base a été mesurée sous le
 * profil lent à 57 min (run 38900323237, `11e181eb` ; journal relu : aucun délai dépassé) puis 67 min (run 38912913209,
 * `a3ec42d1` ; journal non relu : absence de blocage supposée). Avec l'ancien délai de 70 min, un seul essai qui
 * atteignait le plafond tard pouvait faire couper l'étape sans résumé. Délai porté à 110 min (67 + deux plafonds + marge
 * pour les essais ajoutés depuis ; tâche à 150 min) — relecture croisée du 2026-10-16.
 * `profil-essais.test.ts` ne vérifie que le calcul 2 × plafond < délai de l'étape, sans la durée de base.
 *
 * Un délai déjà écrit au-delà du plafond (600 000 ou 900 000 dans quelques essais de performance) est gardé tel quel :
 * jamais réduit, jamais majoré.
 */
export const PLAFOND_MAJORE_MS = 10 * 60_000;

/** Délai majoré par l'échelle. Rend le délai tel quel s'il est nul, infini (« pas de délai ») ou si l'échelle est 1. */
export function majorer(ms: number, echelle: number): number {
  if (!Number.isFinite(ms) || ms <= 0 || !(echelle > 1)) return ms;
  return Math.min(Math.ceil(ms * echelle), Math.max(ms, PLAFOND_MAJORE_MS));
}

/** Objet d'options de Vitest portant un délai (`{ timeout: 120_000, retry: 1 }`). */
function porteUnDelai(valeur: unknown): valeur is { timeout: number } {
  return typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur) && typeof (valeur as { timeout?: unknown }).timeout === 'number';
}

/** Gabarit littéral (`it.each\`a | b\``) : tableau de chaînes portant `raw`. */
function estUnGabarit(valeur: unknown): boolean {
  return Array.isArray(valeur) && Object.prototype.hasOwnProperty.call(valeur, 'raw');
}

/**
 * Arguments d'un enregistrement d'essai, de bloc ou de crochet, avec leurs délais majorés. Les seules formes de Vitest
 * qui portent un délai ont au plus trois arguments, une fonction parmi eux, et le délai en position 1 ou 2 :
 * `it(nom, fn, délai)`, `it(nom, { timeout }, fn)`, `describe(nom, { timeout }, fn)`, `beforeAll(fn, délai)`,
 * `onTestFinished(fn, délai)`. Rien n'est touché :
 *   - dans un appel sans fonction, qui n'enregistre rien (`skipIf(c)`, `each(cas)`, `for(cas)`, `extend(fixtures)`) ;
 *   - dans un gabarit littéral (`it.each\`a | b ${fn} | ${2}\``) : ses valeurs sont des données, jamais un délai ;
 *   - au-delà de la position 2, ni en position 0 (nom, ou fonction d'un crochet).
 */
export function majorerArguments(args: readonly unknown[], echelle: number): unknown[] {
  if (!(echelle > 1) || args.length > 3 || estUnGabarit(args[0]) || !args.some((a) => typeof a === 'function')) return [...args];
  return args.map((a, i) => {
    if (i === 0) return a;
    if (typeof a === 'number') return majorer(a, echelle);
    if (porteUnDelai(a)) return { ...a, timeout: majorer(a.timeout, echelle) };
    return a;
  });
}

const enveloppes = new WeakMap<object, unknown>();
/** Enveloppes déjà posées : un modificateur qui rend son récepteur (`skipIf(faux)` rend `this`) ne doit pas être enveloppé deux fois. */
const posees = new WeakSet<object>();

/**
 * Enveloppe une fonction de l'API de Vitest (et, récursivement, ses modificateurs : `it.skip`, `it.each(cas)`,
 * `it.skipIf(c)`, `it.extend(…)`, `describe.concurrent`…) pour majorer les délais de ses arguments. Une même fonction a
 * toujours la même enveloppe.
 *
 * Récepteur et propriétés. Appelée comme méthode (`it.skip(…)`, `monTest.beforeAll(…)`), la fonction d'origine reçoit
 * pour `this` l'enveloppe (le récepteur de l'appel), pas l'original. Cela suffit à Vitest : il ne lit sur `this` que des
 * propriétés (`getChainableContext(this)`), et toute propriété lue sur l'enveloppe est celle de l'original, lue avec
 * l'original pour récepteur ; seules les fonctions rendues sont enveloppées à leur tour.
 *
 * Invariant des `Proxy` : une propriété de donnée non configurable et non modifiable doit être rendue telle quelle
 * (sinon `TypeError`). C'est le cas de `fn` posée par Vitest sur `it`, `test`, `describe` (`createChainable`) : `it.fn`
 * rend donc la fonction interne d'origine, et un appel direct à `it.fn(…)` n'est pas majoré (aucun essai ne l'emploie).
 */
export function envelopper<T extends (...args: never[]) => unknown>(cible: T, echelle: number): T {
  if (!(echelle > 1) || posees.has(cible)) return cible;
  const memo = enveloppes.get(cible);
  if (memo !== undefined) return memo as T;
  const enveloppe = new Proxy(cible, {
    apply(original, recepteur: unknown, args: unknown[]) {
      const rendu: unknown = Reflect.apply(original, recepteur, majorerArguments(args, echelle));
      return typeof rendu === 'function' ? envelopper(rendu as (...a: never[]) => unknown, echelle) : rendu;
    },
    get(original, propriete) {
      const valeur: unknown = Reflect.get(original, propriete, original);
      if (typeof valeur !== 'function') return valeur;
      const descripteur = Reflect.getOwnPropertyDescriptor(original, propriete);
      if (descripteur !== undefined && descripteur.configurable === false && descripteur.writable === false) return valeur;
      return envelopper(valeur as (...a: never[]) => unknown, echelle);
    },
  });
  enveloppes.set(cible, enveloppe);
  posees.add(enveloppe);
  return enveloppe;
}

/**
 * Options d'attente de `expect.poll` / `vi.waitFor` / `vi.waitUntil` : un nombre seul (délai) ou un objet
 * `{ timeout, interval }`. Un délai écrit est majoré. Sans délai écrit, `defaut` (1 s en dur dans `waitFor` et
 * `waitUntil`) est majoré à son tour ; `expect.poll` lit son défaut dans la configuration (déjà majorée) : pas de `defaut`.
 */
export function majorerAttente(options: unknown, echelle: number, defaut?: number): unknown {
  if (typeof options === 'number') return majorer(options, echelle);
  const base = typeof options === 'object' && options !== null ? options : {};
  const ecrit = (base as { timeout?: unknown }).timeout;
  if (typeof ecrit === 'number') return { ...base, timeout: majorer(ecrit, echelle) };
  return defaut === undefined ? options : { ...base, timeout: majorer(defaut, echelle) };
}

/**
 * `poll` d'un `expect` (global ou propre à un essai) dont le délai écrit est majoré. Rend la fonction telle quelle si
 * elle est déjà enveloppée : un même `expect` n'est jamais majoré deux fois.
 */
export function envelopperPoll<P extends (actual: never, options?: never) => unknown>(poll: P, echelle: number): P {
  if (!(echelle > 1) || posees.has(poll)) return poll;
  const enveloppe = ((actual: never, options?: never) => poll(actual, majorerAttente(options, echelle) as never)) as P;
  posees.add(enveloppe);
  return enveloppe;
}
