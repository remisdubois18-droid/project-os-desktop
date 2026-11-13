# AUD-3 — Audit avant diffusion du domaine « pilotage »

**Statut** : actif. **Décision** : D-216 (tête `1404b236`). **Branche** : `claude/aud-3-pilotage`.

## Étape 0 — Périmètre

Fichiers corrigeables : modules backend `portfolio`, `finance`, `risks`, `comments`, `communications`, `search` ;
`src/core/{portfolio,finance,risks,reminders,communications}/**` ; `src/renderer/features/{portfolio,finance,risks,reminders,my-work,search,communications,history}/**` ;
essais neufs `tests/**/aud-3-*` et essais existants du domaine (rendus exacts, jamais affaiblis).

Hors périmètre (jamais touché) : grille des droits, équipe complète (SD), connecteurs par familles (CF), méthodes fournies figées,
`src/core/contracts/**` (sauf ajout indispensable annoncé), migrations, fichiers des autres domaines AUD, de FIN-A (synchronisation, enregistrements) et de FIN-D (documents, formats).

## Parcours à éprouver

Portefeuille et indicateurs ; budget et coûts ; risques ; rappels ; « mon travail » ; recherche globale ; commentaires ;
communications à copier-coller ; historique.

## Angles (D-216)

1. Lecture du code des parcours et des cas limites (valeur vide, très longue, accents, doublons, suppression puis annulation, projet clos ou archivé, compte en lecture, coffre verrouillé, espace rouvert, relance).
2. Essais existants du domaine : trous (preuve par mutation).
3. Parcours à l’écran en e2e (Electron réel).
4. Mots à l’écran (anglais, clé technique, « Phase », « (s) », « dérogation », apostrophe droite), erreurs muettes, refus faits à l’écran mais pas au serveur, données perdues.

Arrêt : deux passes de recherche de suite sans rien de neuf.

## Méthode par défaut

Essai rouge commité → correctif minimal → essai vert → mutation (correctif retiré : rouge) → `npm run typecheck` à 0 → commit « AUD-n : <défaut> » → push.

## Journal

| N° | Défaut | Preuve | Essai | Commit | Mutation |
|---|---|---|---|---|---|
| AUD-1 | « (s) » dans des textes rendus : explications du budget, de la charge et des risques, relance des communications, message d’export du graphe | lecture et recherche dans le code du domaine | `tests/unit/aud-3-pluriels.test.ts` (rouge sur 12 lignes) ; exception de `ui-plural-unique` retirée | 1612e5e, 70e87db | pluriel remis dans `communications/context.ts` : rouge |
| AUD-2 | filtres du Portefeuille et de la liste « Mon travail » sensibles aux accents (« systeme » ne trouve pas « Système ») | essai rouge | `tests/unit-web/aud-3-filtres-accents.test.ts` | voir `git log` (« AUD-2 ») | filtre de « Mon travail » remis : rouge ; filtre du Portefeuille : rouge avant correctif |
| AUD-3 | trous d’essais (aucun défaut de code) : jalon à la limite, élément supprimé, réalisé égal au prévu, liste vide en phrase, jalon de phase du jour, charge égale à la capacité, départage des risques, copie rendue, réunion annulée | 9 mutations qui laissaient tout vert | `aud-3-trous.test.ts`, `aud-3-trous-pilotage.test.ts`, `aud-3-chargeurs.test.ts` | voir `git log` (« AUD-3 ») | 9 mutations tuées |
| AUD-4 | brouillon d’une communication perdu en ouvrant une autre communication ; message « Copié (mail (objet + corps)) » | e2e rouge | `tests/e2e/aud-3-communications.spec.ts` | 3236bed, c44ef28 | recherche du brouillon retirée : rouge |

Essais existants mis à jour pour le rendu exact (jamais affaiblis) : finance, risques, portefeuille, communications, `portfolio-export-vsdx`, `budget-import`, `finance`, `communications` (e2e).

Deux passes de recherche (lecture du code, balayage de mots, mutations) : la seconde n’a trouvé que AUD-4 ; une dernière lecture (risques, budget, rappels, journal) n’a rien donné de neuf.

## Demandes

- **D-1 (recherche, `use-search.ts`)** : une erreur au chargement de « plus de résultats » vide la liste déjà affichée (`hits: []`). Correctif proposé : garder les résultats et dire l’erreur. Choix d’ergonomie : non corrigé. **Sort (2026-11-13) : corrigée par ORCH à l’intégration (essai rouge puis correctif, mutation rouge).**
- **D-2 (Journal, `JournalPage.tsx`)** : l’erreur de `backup.auditIntegrity` n’est pas affichée (seules celles des filtres et de la page le sont). Correctif : ajouter `integrity.error` au bandeau ; non éprouvé en e2e, non corrigé. **Sort : corrigée par ORCH à l’intégration (essai rouge puis correctif, mutation rouge).**

## Restitution

- UC touchés : UC-15, UC-18, UC-21, UC-23 à UC-25, UC-37.
- Vitest complet : 19 échecs sur 15 585, tous des échecs connus du conteneur (`documents-one`, `formats-pieces`, `formats-matrix`, `one-wasm-component`, `one-wasm-parity`).
- E2E complet : 560 réussis, 7 ignorés, 2 échecs : `documents-one` (connu) et `aud-3-communications`, dû à un build resté sur la version mutée ; reconstruit, ce spec et `communications` passent.
- Limites : rien n’a été vu par une personne ni sous Windows. `npm run typecheck` à 0.
