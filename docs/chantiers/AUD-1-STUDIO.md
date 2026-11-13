# AUD-1-STUDIO — Audit avant diffusion du domaine « Studio de méthodes » (D-216)

- **Branche** : `claude/aud-1-studio`, depuis la tête `1404b236`. Poussée sur cette branche seule.
- **UC** : aucun UC nouveau ; audit des parcours du Studio (UC-31 à UC-42 et SM-*).
- **Méthode (D-216)** : défauts réels seulement ; pour chacun : essai rouge commité d'abord, correctif minimal, essai vert, mutation constatée, `npm run typecheck` à 0, un commit « AUD-n : <défaut> », push aussitôt.

## Périmètre (fichiers corrigeables)

- Écrans : `src/renderer/features/studio/**`.
- Noyau : `src/core/studio/**`, `src/core/domain/method-validation.ts`, `src/core/domain/method-reader.ts`, `src/core/packs/**`, `src/core/methods/**` hors méthodes fournies figées.
- Serveur : `src/backend/modules/core/methods.ts`, `src/backend/modules/studio/**`, `src/backend/modules/packs/**`.
- Essais : `tests/**/aud-1-*` (neufs) et essais existants du domaine (jamais affaiblis).

## Hors périmètre (Demande seulement, jamais corrigé)

Grille des droits, SD, CF, contrats (`src/core/contracts/**`), méthodes fournies figées, fichiers des autres domaines AUD, FIN-A, FIN-D.

## Parcours à éprouver

Galerie ; assistant 7 pages ; éditeur (étapes, points, documents et réunions attendus, règles de la méthode, criticité) ; essai par scénarios ; problèmes et publication ; versions ; copie ; fichier de méthode (export, import, signature) ; changement de version d’un projet (écrans du Studio).

## Angles

1. Lecture du code et des cas limites (vide, très long, accents, doublons, suppression puis annulation, projet clos ou archivé, compte en lecture, coffre verrouillé, espace rouvert, relance).
2. Essais existants du domaine : trous prouvés par mutation.
3. Parcours e2e (Electron réel) lorsque l’environnement le permet.
4. Mots à l’écran (anglais, clé technique, « Phase », « (s) », « dérogation », apostrophe droite), erreurs muettes, refus fait à l’écran mais pas au serveur, données perdues.

Arrêt : deux passes de recherche de suite sans trouvaille nouvelle.

## Journal

(un défaut par ligne : preuve, essai, commit, mutation)

## Demandes

(aucune pour l’instant)

## Restitution

(à la fin)
