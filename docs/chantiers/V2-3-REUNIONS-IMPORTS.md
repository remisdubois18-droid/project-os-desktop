# V2-3 — Réunions, imports et connecteurs livrés (vague 2 de l’audit avant diffusion, D-216)

Statut : clos sur la branche, soumis à l’intégration d’ORCH. Branche `claude/v2-3-reunions-imports`, créée depuis la tête extraite `claude/orchestration-base` (cf5921e). Rien n’a été vu par une personne ni exécuté sous Windows.

## Étape 0 — liste reçue et fichiers attribués

Liste : 9 éléments (constats de la revue adverse d’ORCH 1 à 4 ; Demandes AUD-4-D1, D2, D3, D5 ; D-4 d’AUD-8 côté connecteurs).
Fichiers attribués : `src/core/meetings/**`, `src/core/imports/**`, `src/core/connectors/**`, les modules backend et écrans correspondants (hors enregistrements, transcription, `SyncPanel.tsx`), leurs essais ; passages accordés : `tests/unit/formats-pieces.test.ts`, `access/service.ts` et `backup/audit.ts` (texte « alertes à vérifier » seulement). `src/core/domain/text.ts` n’est pas touché. Aucun contrat, aucune migration, aucune fonction neuve.

## Journal

| N° | Élément | Reproduit | Essai | Commit | Mutation |
|---|---|---|---|---|---|
| 1 | Essais neufs non latins sans suite latine commune | Oui (la mutation `[^a-z0-9]` laissait tout vert) | Titres « Задача 1 » / « Другая 1 », « Tâche Задача » / « Tâche Другая » ; colonnes « Réf … », « Колонка 1 » (`aud-4-imports-ecritures`, `aud-4-connecteurs-colonnes`) | 40a12e4 | Classe Unicode remplacée par `a-z0-9` : 4 essais sur 5 rouges ; correctif rétabli : 5 verts. Aucun code changé : l’essai « rouge d’abord » est la mutation. |
| 2 | Clé d’en-tête mémorisée et NFC | Oui (sonde et essai rouge : 2 essais) | `imports-saved-mappings` (3 essais neufs : ancienne règle, règle actuelle, « й » composé / décomposé) | a4b084a | NFC retiré : 1 rouge ; repli sur l’ancienne clé retiré : 1 rouge. Correctif : `normalize('NFC')`, `legacyLabelKey`, repli dans `applySavedMapping` (les en-têtes retrouvés ne sont plus signalés absents). Aucune migration. |
| 3 | Quatre apostrophes droites « s’arrête » | Oui | `formats-pieces` (3 assertions mises à jour, rendus exacts), `aud-4-mots` (4 tolérances retirées) | 088a0d8 | Source rétablie à l’ancien texte : 5 rouges. |
| 4 | Commentaire `pending-rows.ts:43` | Oui | Aucun possible : l’essai de balayage exclut les commentaires | de6b5f6 | Sans objet (commentaire). |
| 5 | AUD-4-D1 : « (n élément(s)) » de `mspdi.ts` | Oui | `formats-pieces` : « (3 éléments) » ; tolérance retirée de `aud-4-mots` | ff89d13 | Source rétablie : 3 rouges. Le singulier est **inatteignable** : la liste d’un seul nom ne peut pas dépasser la limite (le nom est déjà coupé à la limite avant la liste) ; `plural` le rendrait « (1 élément) ». |
| 6 | AUD-4-D2 : « malgré n alerte(s) à vérifier » | Oui | `v2-3-alertes-resume` ; `meetings-edge` (« 1 alerte ») et `acces-fuites-historique` (« alerte » / « alertes ») | 8726572 | Source rétablie : 7 rouges. Un seul texte `acceptedAlertsSuffix` (réunions) et `withoutAcceptedAlertsSuffix` (relecture par `access/service.ts` et `backup/audit.ts`, sans analyse du texte à la main). Les résumés **déjà écrits** avec l’ancien libellé restent relus. |
| 7 | AUD-4-D3 : texte non latin ramené à vide | Oui | `v2-3-similarite-non-latine` (similarité 1 pour un même libellé en cyrillique, grec, arabe ; 0 sans mot commun) | 225f5bb | Découpe remise à `a-z0-9` : 3 rouges. `normalizeLabel` du noyau et `tokens` intacts. |
| 8 | AUD-4-D5 : « (CLÉ) » au bout des messages ODB et Access | Oui (4 lignes) | 34 assertions `toThrow(/CLÉ/)` réécrites en `details.reason` (`imports-odb`, `imports-access`, unit et intégration) ; 4 tolérances retirées de `aud-4-mots` | cf83d52 | Source rétablie : 26 rouges. |
| 9 | D-4 d’AUD-8 : « événement(s) », « ligne(s) », « changement(s) » côté connecteurs | **Non** | Balayage des chaînes de `src/core/connectors`, `src/backend/modules/connectors`, `src/renderer/features/connectors` : aucun « x(s) » ; `service.ts:693, 703, 704, 1738` et `caldav.ts:239` utilisent déjà `plural` (déjà corrigé par AUD-4 et AUD-8). Seul `SyncPanel.tsx:225` reste cité : hors lot (V2-7). | — | — |

Remarque sur l’élément 8 : l’élément D5 cite aussi `documents-one.test.ts`, mais ce fichier ne contient aucune assertion sur un message d’ODB ou d’Access (recherche faite) : rien à y changer. Sur 55 essais d’`imports-odb` sautés dans ce conteneur (Debian 13), les assertions réécrites s’y trouvent pour partie : elles ont été relues mais **non exécutées**.

Les commits portent la numérotation V2-1 à V2-8 dans l’ordre de la liste (l’élément 9 n’a pas de commit).

## Passe de lecture

Même défaut cherché dans tout le domaine : `(s)` dans les chaînes (aucun reste hors `SyncPanel.tsx`), apostrophes droites (balayage `aud-4-mots` vert, sans tolérance), classes `a-z0-9` (restantes : clés techniques, identifiants, en-têtes réseau, `tokens` figé : voulues), clés techniques dans les messages (balayage vert, sans tolérance).

## Demandes et points ouverts

- **V2-3-D1 (hors lot : `tests/unit/text-normalisation.test.ts`)** : `tokens` de `similarity.ts` n’est plus utilisé en production ; il reste exporté tel quel car cet essai fige son comportement sur un corpus grec et japonais. Correctif proposé : une fois cet essai mis à jour par son responsable, supprimer `tokens` au profit de `comparisonTokens`.
- **V2-3-D2 (connecteur livré, descripteur)** : `src/core/connectors/descriptors/azure-devops-server.ts:42, 46` : le motif `[A-Za-z0-9À-ÿ_. \-]+` refuse un nom de projet ou un type d’élément non latin (cyrillique, grec…). Non corrigé : c’est une règle de validation d’un connecteur par famille (CF, en pause) ; correctif proposé : motif `[\p{L}\p{N}_. \-]` avec le drapeau `v` déjà exigé par le descripteur.
- **Limite connue** : le chinois et le japonais n’ont pas d’espaces ; la comparaison des réunions les traite comme un seul mot (identiques : alerte ; proches : pas d’alerte).
- **Limite connue (élément 2)** : le repli sur l’ancienne clé peut rapprocher deux en-têtes qui ne différaient que par un caractère non latin ; il ne joue que si la clé actuelle n’est pas trouvée.
- **Documents à reprendre par ORCH** (non touchés) : `docs/chantiers/AUD-4-REUNIONS-IMPORTS.md` (Demandes D1, D2, D3, D5 levées par V2-3 ; D3 : `normalizeLabel` du noyau reste à examiner par son responsable) ; recherche faite dans `docs/guide` et `docs/VERIFICATION_WINDOWS.md` : aucun des textes changés n’y est cité.

## Vérifications de fin

- `npm run typecheck` : 0 erreur à chaque commit.
- `npx vitest run` complet : 7 fichiers en échec, 22 essais (1460 fichiers verts, 15 576 essais verts). Tous **connus du conteneur** : `documents-one` (4), `integration/formats-pieces` (1, lecteur OneNote absent ; vérifié rouge à l’identique sur la tête extraite cf5921e), `unit/formats-pieces` (1, « ONE passe par le vrai lecteur asynchrone, qualifié seulement sur Linux x64 »), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Reste le fichier `imports-planning-bornes` (3 essais) : **échec causé par ce lot** (citations « élément(s) » de l’élément 5, que ma première recherche avait manquées), corrigé en V2-5 puis 10 essais verts sur ce fichier. Après cette correction, la suite complète n’a **pas** été relancée en entier (seulement les fichiers touchés).
- `node scripts/build.mjs` : réussi (`dist/`, 27 paquets regroupés).
- e2e : aucun fichier de `tests/e2e` ne cite un texte changé par ce lot (recherche faite) ; par prudence, `imports-profils.spec.ts` et `imports.spec.ts` (correspondances enregistrées) : 8 essais verts.
- **Non vu** : aucune personne n’a regardé un écran ; rien n’a été exécuté sous Windows. Les essais ODB sautés dans ce conteneur (plateforme) incluent des assertions réécrites en élément 8 : relues, non exécutées.
