# AUD-5 — Audit avant diffusion du domaine « plateforme »

**Statut** : actif (lancé le 2026-11-13, décision D-216, tête extraite `1404b236`). **Branche** : `claude/aud-5-plateforme`.
**Responsable** : une seule session (cette fiche). Aucun UC neuf : audit, essais rouges puis correctifs minimaux.

## Étape 0 — périmètre

Fichiers corrigeables : `access` (hors grille complète des droits), `vault`, `team-setup` (hors équipe complète SD), `hosting`, `shell`,
`backup`, `projectfile`, `extensions`, `providers` (backend, `src/core/**` correspondant, écrans), `src/backend/app/**`,
`src/backend/workspace/**`, `src/main/**`, `src/preload/**`, `src/renderer/features/{access,vault,team-setup,hosting,backup,extensions,providers,help,sharing}/**`,
essais neufs `tests/**/aud-5-*` et essais existants du domaine (rendus exacts, jamais affaiblis).
Hors périmètre : grille des droits, équipe complète (SD), connecteurs par familles (CF) (en pause, confirmé le 2026-11-12), méthodes fournies figées,
fichiers des autres domaines AUD, de FIN-A (synchronisation, enregistrements) et de FIN-D (documents, formats).

Parcours à éprouver : créer et ouvrir un espace ; comptes et code local ; coffre ; sauvegarde et restauration ; fichier du projet (donner, rendre, signature) ;
extensions (dont code isolé : `POS_E2E_SANDBOX_USER=ubuntu`) ; fournisseurs et assistants (serveur simulé) ; relance et fermeture ; erreurs d’espace
(disque plein, fichier verrouillé, espace trop récent).

Angles : (1) lecture du code et des cas limites ; (2) essais existants du domaine, trous prouvés par mutation ; (3) e2e Electron réel ;
(4) mots à l’écran (anglais, clé technique, « Phase », « (s) », « dérogation », apostrophe droite), erreurs muettes, refus seulement à l’écran, données perdues.
Arrêt : deux passes de recherche de suite sans rien de neuf.

Base de départ (avant toute modification) : `npx vitest run` sur les essais du domaine (124 fichiers) : 1482 réussis, 6 ignorés, 0 échec.

## Journal des défauts

| N° | Défaut (preuve) | Essai rouge | Commit correctif | Mutation |
|----|-----------------|-------------|------------------|----------|
| AUD-1 | « secret(s) », « projet(s) », « méthode(s) », « appel(s) », « appliquée(s) » etc. à l’écran du coffre, des extensions et des fournisseurs (19 occurrences, `grep -rnE "\w\(s\)"`) | `tests/unit/aud-5-pluriels-plateforme.test.ts` (rouge `68d42c1`, 3 zones sur 8) | `5d8d86b` (coffre, extensions), `54cf899` (fournisseurs) | le correctif retiré, l’essai était rouge (constaté `68d42c1`) |

## Demandes

- Grille des droits : `src/renderer/features/access/PermissionsTable.tsx:58-59` contient « accordée(s) », « refusée(s) », « toujours permise(s) » — hors périmètre (grille des droits, en pause). À traiter par son responsable.

## Restitution

À compléter en fin de lot.
