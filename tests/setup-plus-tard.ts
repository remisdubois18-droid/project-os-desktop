/**
 * Rejeu des essais à un autre jour (D-1445) : `node scripts/essais-plus-tard.mjs [jours] [fichiers…]` pose `POS_DANS_JOURS`, et `vitest.config.mts`
 * charge alors ce montage. Jamais dans la suite ordinaire, jamais dans le produit.
 *
 * Effet, et rien d'autre : dans le processus de l'essai, « maintenant » est avancé du nombre de jours donné (`new Date()`, `Date.now()`, `Date()`). Une
 * date écrite reste la même, les minuteurs aussi. Ce que l'essai lance à part (autre processus, `datetime('now')` de SQLite) et l'heure des fichiers du
 * disque gardent le vrai jour : les deux essais qui les comparent sont nommés dans `HORS` (scripts/essais-plus-tard.mjs).
 */
const texte = process.env.POS_DANS_JOURS ?? '';
if (!/^-?\d{1,5}$/.test(texte)) throw new Error(`POS_DANS_JOURS est un nombre de jours (reçu « ${texte} »).`);
const ecart = Number(texte) * 86_400_000;
const Vraie = globalThis.Date;
const vraiNow = Vraie.now.bind(Vraie);
const maintenant = (): number => vraiNow() + ecart;
// Posé sur la vraie classe, et non rendu à chaque lecture : un essai peut alors remplacer `Date.now` comme d'habitude, sans que l'avance compte deux fois.
Vraie.now = maintenant;

globalThis.Date = new Proxy(Vraie, {
  construct: (cible, args: unknown[], nouveau) => Reflect.construct(cible, args.length === 0 ? [maintenant()] : args, nouveau) as Date,
  apply: () => new Vraie(maintenant()).toString(),
});
