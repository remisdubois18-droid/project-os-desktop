# Consigne de la tranche x-b4 (mandat D-288, diagnostic des pièces après le retour du partage, vague 9)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `docs/chantiers/mandat-autonomie/livraisons/x-b4.md`.
- Taille : M. Passage au registre : CH-375.
- Cadrage : `cadrage/v8-inventaire-reste.md` (A9) ; note `livraisons/x-b1.md` (diagnostic, observation « même PC »). Cette consigne
  prévaut.
- Décisions : Q9 reste ouverte (restaurer sans partage : **hors de cette tranche**). **Choix de la coordination** : le rejeu du diagnostic
  sur un espace déjà ouvert ne dépend pas de Q9.

**Tranches parallèles (vague 9).** r1-panne (CH-369), rd-4g (CH-370), ti-invitation (CH-371), doc-f (CH-372), deck-doc-g (CH-373),
x-e (CH-374), x-b4 (CH-375), atelier (CH-376) : fichiers deux à deux disjoints. Ne touche à aucun fichier attribué à une autre tranche
(liste dans `docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 9 »).

## 1. Geste et critère

**Geste.** Après une restauration, le partage était injoignable ; la DSI le rétablit. Claire rejoue, depuis l'espace ouvert, le diagnostic
des pièces (restaurées, présentes, manquantes, différentes) et lit la **date de la sauvegarde du partage à demander** à la DSI (la plus
ancienne date qui couvre les pièces manquantes). Le volet « fichier altéré » des documents n'est pas de cette tranche (zone SD en pause).

**Lignes.** EXT-B4 (partie sans Q9).

## 2. Fichiers attribués

- `src/backend/workspace/shared-documents-diagnostic.ts` ; `src/backend/workspace/manager.ts` (l. 280 à 300 environ seulement).
- `src/core/contracts/api/backup.ts` (ajout seul) ; `src/backend/modules/backup/index.ts` (gestionnaire).
- `src/renderer/features/backup/RestoreDiagnostic.tsx`, `RestoreBackupDialog.tsx` ; une insertion dans `BackupPage.tsx` au besoin.
- `docs/guide/02-espace-sauvegarde.md` (§ Restaurer).
- Essais neufs `mandat-x-b4*`. Entrées de `catalog.ts` etc. pour une méthode neuve : passages décrits.

## 3. Règles

- CTRL-5 avec SAV-FINALISATION (`backup/index.ts`) : vérifie le registre.
- Lecture seule : le rejeu n'écrit rien dans le partage ni dans la base.
- Partage encore injoignable : message distinct, rien d'autre.

## 4. Recette

Intégration : partage rendu injoignable puis rétabli (dossier simulé), pièces manquantes et différentes, date à demander ; compte sans droit
de sauvegarde : aucun geste. E2e : rejouer le diagnostic depuis la page Sauvegarde. Voisins : `mandat-x-b1*`, `mandat-s36a*`, `backup*`,
`restore*`, `sav-*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
