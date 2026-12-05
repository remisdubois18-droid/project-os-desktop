> Bilan de reprise du 2026-12-05 (D-282), rédigé par un relecteur indépendant en lecture seule pour la coordination. *(Orchestrateur, D-282.)*

# Bilan de reprise — chantier PIL (Pilotage et comptes rendus)

J'ai tout lu sur `origin/main` = `c08da9a7e`, par `git show origin/main:…`. L'arbre `/home/user/wt-i72` est sur `integ-d274c` (`dc9159bc3`), qui descend de `origin/main`. Je n'ai modifié aucun fichier, rien poussé, et je n'ai lancé ni vitest ni construction.

Repères : **[V]** vérifié dans le code ou les documents ; **[H]** hypothèse ; **[P]** proposition.

## 1. Objectif d'origine

- Rendre les écrans du pilotage justes selon les droits (REV-PI-1 à 5) :
  - le champ « personne » propose les comptes de l'équipe ;
  - les boutons sont absents quand on n'a pas le droit ;
  - « Mon travail » montre d'abord ce qui me concerne ;
  - décider un jalon, clôturer ou prendre une référence exige de voir tout le projet ;
  - une case « Valider » sur la ligne Phases.
- Sortir le compte rendu publié d'une réunion en Word ou PDF, avec le modèle de l'organisation, rangé avec la réunion (REV-RE-4).

## 2. Fait sur `origin/main` [V]

| Point | État | Preuves | Fait par |
|---|---|---|---|
| **PIL-P** (REV-PI-3, champ personne) | intégré `b9912490` | `src/renderer/components/PersonInput.tsx`, `people-context.tsx`, `FieldInput.tsx` l. 125 ; essais `tests/unit-web/pil-champ-personne.test.ts`, `tests/e2e/pil-champ-personne.spec.ts`. La ligne `UC16.personne-comptes` a été transférée à RES-PERS (D-253), « intégré ». | PIL, puis RES-PERS |
| **PIL-M** (REV-PI-5 c, « Mon travail ») | intégré `1bd09f37` | `my-work/data.ts` (`designatedOn` l. 17 et 306-310, `nextScopeMemory` l. 160), `MyWorkPage.tsx` l. 377-395 (« Ce qui me concerne » / « Tous mes projets ») ; essais `pil-mon-travail-moi.test.ts`, `pil-mon-travail.spec.ts` | PIL |
| **PIL-B** (REV-PI-5 a et b, boutons absents) | intégré `74ac6b82` | Notes « vous n'avez pas le droit… » dans `PhasesTab`, `ClosurePanel`, `BaselinesTab`, `WorkloadTab`, `WorkloadPanel`. Référence de simple constat figée par `tests/integration/pil-reference-constat.test.ts`. Autres essais : `pil-boutons-droits` (unit-web et e2e), `pil-cible-projet` (intégration). | PIL |
| **PIL-B7** (rangement du code des droits) | intégré, entré avec PIL-V `28891d29` | Commit `5e1d2429b` ; `src/renderer/components/pilot-rights.tsx`, repris aussi par `PeopleList`, `ResourcesTab`, `KanbanView`… | PIL |
| **PIL-V** (REV-PI-5 d, voir tout le projet) | intégré `28891d29` | `FULL_VIEW_WRITES` dans `src/backend/modules/access/service.ts` l. 628-635, refus l. 1282-1287, aperçu l. 5612 ; essais `pil-voir-tout` (intégration et e2e) | PIL |
| PIL-V2 (changer la méthode d'un projet exige de tout voir) | intégré | Commit `80aa03278` | P0-INT |
| Fonction « lit chaque élément » devenue l'aide unique | intégré | Commit `afd5a50c9` | EQUIPE-DROITS, étape 2 |
| **REV-PI-1** (case « Valider » sur Phases) | **non fait par PIL, dépassé** | D-275 (2026-12-01) arrête la grille fine : trois droits seulement (Lecture, Modification, Suppression), par rubrique. La place `phases:validate` existe dans `src/core/access/domains.ts` l. 170, mais rien n'y est branché (G0/G1a). La conception S0 (`docs/conception/droits-simples-2026-12-01.md` l. 148, 358-359, 889-890) range « décider un jalon » dans Modification, et clôturer/rouvrir chez le propriétaire et l'administrateur. | EQUIPE-DROITS (S0) |
| REV-PI-2 (totaux du portefeuille) | hors PIL, intégré | SEC-2a ; `STATUS.md`, ligne UC-21 | SEC |
| REV-PI-4 (méthodes prêtes) | hors PIL, intégré | `UC04.methodes-pretes` | STU |
| **REV-RE-4** (compte rendu en fichier) | **en partie** | Fait : `meetings.exportMinutes` (`src/core/contracts/api/meetings.ts` l. 483-490, `format: 'html' \| 'docx'`), `src/backend/modules/meetings/minutes-export.ts`, choix du format dans `MinutesPanel.tsx` l. 187-208. Les courriels (BAO-9, CONN-M365-2) joignent ce même fichier. **Manque** : le modèle de l'organisation, l'ODT et le PDF. | SCR-A5 (HTML, pièce jointe, chemin choisi), SCR-A5b (une pièce par version), SCR-A6 (Word simple), CH-154 |

- **Essais** : tous les essais `pil-*` sont présents, aucun n'est désactivé (`skip`, `fixme`, `fails`). La coordination a fait la vérification complète g90 sur `d09d50d33`, parent de `c08da9a7e` : vitest 24 973 réussis, 0 échec ; e2e 830 réussis, 0 échec. Ce résultat vient de la coordination ; je ne l'ai pas rejoué.
- **Branches non intégrées** :
  - `origin/claude/chantier-pil-pilotage-cr` a 4 commits absents de main. Ils ne touchent que la fiche (22 lignes, dont la note de PAUSE du 2026-10-25). Cette note dit « PIL-V2 non commencée », ce qui est faux aujourd'hui.
  - Je n'ai trouvé aucun code de modèle de compte rendu sur aucune branche distante (recherche de `createMinutesFile`, `minutesSources`, `usage: 'minutes'`).

## 3. Reste réel

### A. À faire par PIL ou son successeur

**A1. Compte rendu avec le modèle de l'organisation, en Word, ODT ou PDF** (UC-32, UC-23, UC-25).

Vérifié absent :
- `src/core/documents/sources.ts` n'a aucune source « réunion ».
- Publier un modèle exige qu'il soit rattaché à une méthode et un type (`requireAssociation`, `documents/service.ts` l. 1130 et 2076).
- Le modèle fourni `generique.compte_rendu` (`library.ts` l. 50) tire ses lignes des éléments du projet, pas de la réunion.
- L'étape 3 de BAO-16 (PDF simple) a été retirée par le propriétaire (D-259 : « garder avec modèle »).

Taille estimée [H] : 800 à 1 100 lignes de code, 700 à 900 lignes d'essais, 18 à 26 h.

Risques [V] :
- `documents/service.ts` fait 5 333 lignes et appartient à la zone SD, en pause : il faut un passage limité.
- La table `document_templates` est copiée d'un PC à l'autre (`documents/index.ts` l. 421). **Une colonne nouvelle, comme l'« usage » prévu par la fiche §4.6, toucherait la synchronisation (SD) et devrait attendre.**
- Fuite possible si un modèle de compte rendu pouvait lire des éléments du projet : il faut une liste de sources fermée.
- Pas de PDF sans LibreOffice (écart EC-05).
- La §4.6 v2.1 de la fiche a été écrite sur une tête ancienne (`976bcdce`) et est périmée : SCR-A5/A6 ont déjà fait le rangement en pièce jointe, l'export vers un chemin et l'unicité par version.

**A2. Guide et commentaires (D-PIL-6).**
- `docs/guide/05-phases-jalons.md` l. 186-188 dit « les suivantes s'appuient sur une demande de changement approuvée ». C'est faux : l'essai `pil-reference-constat` prouve qu'une référence de simple constat reste permise. Le même texte faux est dans l'en-tête de `src/renderer/features/projects/BaselinesTab.tsx` l. 2-3.
- Le chapitre 5 ne dit rien des boutons absents avec une note, ni de la règle « voir tout le projet ».
- Le chapitre 1 (l. 86-96) ne décrit pas « Ce qui me concerne » par défaut.
- Petit travail, risque faible.

### B. Touche les droits : attend EQUIPE-DROITS
- **B1.** REV-PI-1 : se règle dans la conception S0.
- **B2.** Textes définitifs des notes de PIL-B (D-PIL-1) : point n° 21 de la fiche EQUIPE-DROITS.
- **B3. Écart vérifié avec D-275 (1).** `readsWholeProject` sans option compte la lecture dérivée « invité » (`access/service.ts` l. 2402-2415, `derived = true`, `itemReader`). Pour PIL-V, une invitation à une réunion peut donc compter pour « lire tout le projet », alors que D-275 dit qu'elle ne compte jamais (conception S0 l. 120). Le cas est rare : un lecteur partiel dont les éléments manquants ont tous été produits par la réunion. À aligner par EQUIPE-DROITS.
- **B4.** D-PIL-10 : `phases.assignRole` accepte un compte désactivé (`src/backend/modules/core/phases.ts` l. 406-408). Le rôle est seulement informatif, sans droit.
- **B5.** REGEN-P : rangé dans les « Étapes suivantes » d'EQUIPE-DROITS.
- **B6.** L'en-tête de `src/core/access/designation.ts` l. 3-4 dit « sans appelant à ce jour », faux depuis PIL-M (constat F-10). Zone accès.

### C. Touche la synchronisation : attend SD
- **C1.** D-PIL-12 : sur le PC, l'invité ne reçoit pas les pièces jointes, donc pas le fichier du compte rendu (`access/reach.ts` l. 101-110 ; `core/meetings/guest.ts` l. 99 ne copie que les métadonnées). Pourtant REV-RE-4 décide que Paul, invité avec son compte, le reçoit.
- **C2.** Copie entre PC d'une marque « modèle de compte rendu », si on choisit d'ajouter une colonne.

### D. Rangement, par la coordination, sans session
- La ligne PIL du registre est périmée : elle dit « fiche sans Fichiers attribués », or la fiche les a (l. 20-39).
- `UC16.personne-comptes` dit « PIL (chantier clos) » alors que PIL est « actif ».
- File l. 1207 : marquer `pil-PIL-B7` intégrée (`28891d29`). Files l. 1192 et annonce l. 823 : marquer `pil-PIL-V2` faite par P0-INT (`80aa03278`).
- Note de pause de la branche PIL : à verser à la fiche ou à abandonner.

## 4. Décisions du propriétaire

Aucune ne bloque la fin de PIL.

**Q1, facultative, au propriétaire.** « Sophie est "décideur" de la décision "Choix du prestataire" du projet Alpha et "responsable" du risque "Retard de livraison". Aujourd'hui, "Ce qui me concerne" ne lui montre que ses actions et ses réunions. »
- (a) **Recommandé** : tout élément où son nom est dans un champ « personne ». C'est le sens de « me concerne », la règle de la grille qui limitait aux actions est arrêtée par D-275, et elle ne voit rien de plus que ce qu'elle lit déjà.
- (b) Garder les actions et les réunions seulement (état actuel).
- (c) Actions, réunions et décisions seulement.

Sans réponse, la coordination garde (b) : aucun changement.

**La coordination peut trancher seule, au plus prudent :**
- **C-a.** Le Word et le HTML « sans modèle » restent à côté du modèle. Rien ne disparaît et les courriels sont inchangés. Exemple : Marc exporte toujours le Word simple ; Léa choisit « CR Structure ».
- **C-b.** S'il y a plusieurs modèles, on choisit à chaque création ; le dernier publié est présélectionné et un modèle neutre est fourni. Pas de modèle rattaché à un type de réunion.
- **C-c.** PDF seulement par LibreOffice installé ; sinon Word et ODT, avec un message. C'est la suite du « pas de PDF simple sans modèle » de D-259.
- **C-d.** La marque « modèle de compte rendu » ne change aucune table copiée entre PC : elle est déduite des correspondances du modèle. Sinon, on attend SD.
- **C-e.** Le point ouvert de PIL-V (« fiche + éléments », dates prévues et prérequis non exigés) devient sans objet avec D-275 : la Lecture vaut pour tout le projet.

**À poser par EQUIPE-DROITS, pas par PIL :** « Paul a Modification sur "Projet et étapes" du projet Alpha : peut-il décider un jalon, et clôturer le projet ? » La conception S0 l'a déjà.

## 5. Tranches proposées [P]

| Tranche | Niveau | Dépend de | Taille |
|---|---|---|---|
| Rangement du registre (§3 D) | coordination | — | — |
| PIL-DOC | 2 (Sonnet) | — | 1 à 2 h |
| PIL-CR-0 | 1 (Opus) | — | 3 à 5 h |
| PIL-CR-1 | 1 (Opus) | PIL-CR-0 | 10 à 14 h, 2 cycles |
| PIL-CR-2 | 2 (Sonnet) | PIL-CR-1 | 6 à 8 h, 1 à 2 cycles |
| PIL-M2 | 2 (Sonnet) | Q1 = (a) seulement | ~2 h |

PIL-DOC et PIL-CR-0 peuvent partir en parallèle.

**PIL-DOC — guide et commentaires (UC-19, UC-20, UC-22, UC-15).**
- Fichiers : `docs/guide/05-phases-jalons.md`, `docs/guide/01-installer-demarrer.md`, `src/renderer/features/projects/BaselinesTab.tsx` (commentaire l. 1-5 seulement), journal de la fiche PIL.
- Essai rouge d'abord : `tests/unit/pil-guide-constat.test.ts`. La phrase fausse doit être absente du chapitre 5 et de l'en-tête de `BaselinesTab.tsx`.
- Vérifications : `node docs/guide/verifier-guide.mjs`, typecheck.
- Ordre : voir la file `docs/guide/**`, que la conception S0 d'EQUIPE-DROITS pourra aussi toucher.

**PIL-CR-0 — contrat v3, écrit par la coordination.**
- Contenu :
  - `meetings.exportMinutes` reçoit `templateId?` et `format` passe à `html | docx | odt | pdf` (odt et pdf seulement avec un modèle). Les appels actuels restent compatibles, y compris ceux des courriels.
  - Nom du fichier : `CR-<référence>-v<n>-<modèle>.<ext>`, une pièce par version, format et modèle.
  - Sources fermées : `cr.*`, `reunion.*`, `project.name|code`, `generation.*`, liste `cr.sections`.
  - Un modèle de compte rendu peut être publié sans rattachement à une méthode ; les sources `cr.*` sont interdites ailleurs.
  - Le rendu se fait dans le module documents, par un service interne. Précédent : `session.service(PEOPLE_DIRECTORY_SERVICE, …)`, qui évite toute clé de catalogue nouvelle, donc tout passage sur les droits.
  - Aucune migration sur une table copiée entre PC.
- Fichiers : `src/core/contracts/api/meetings.ts`, `src/core/contracts/api/documents.ts` (si besoin), `docs/CONTRACTS.md`, une fiche neuve de compte rendu (ou la §4.6 de la fiche PIL réécrite).
- Essai rouge d'abord : `tests/unit/pil-cr-contrat.test.ts` (odt sans modèle refusé ; anciens appels inchangés).
- Vérifications : typecheck, `lint:boundaries`, `check-overlaps`, relecture indépendante.

**PIL-CR-1 — moteur.**
- Fichiers : `src/core/documents/minutes-sources.ts` (nouveau), `src/core/documents/library-minutes.ts` (nouveau) et une ligne dans `library.ts`. Passages limités sur `src/backend/modules/documents/service.ts` (publication sans rattachement pour ce seul modèle, validation, rendu, conversion PDF par le convertisseur existant) et `documents/index.ts`.
- Essais rouges d'abord :
  - `tests/unit/pil-cr-sources.test.ts` : source d'élément refusée ; `cr.*` refusée dans un modèle ordinaire ; participants pris dans la version publiée ; texte sur plusieurs lignes.
  - `tests/integration/pil-cr-rendu.test.ts` : fichier rempli depuis la version 2, pas le brouillon ni la version 1 ; DOCX et ODT relus ; PDF sans LibreOffice refusé (`UNSUPPORTED`) ; compte qui ne lit pas la réunion refusé ; modèle DOCM refusé.
- Vérifications : `npm run check` ; essais témoins `documents*`, `scr-a5*`, `scr-a6*` et `minutes-*` verts ; `migrations-frozen` inchangé ; essai de mutation.
- Ce qui attend : la variante « colonne nouvelle » attendrait SD.

**PIL-CR-2 — écran et branchement.**
- Fichiers : `src/backend/modules/meetings/minutes-export.ts`, `src/renderer/features/meetings/MinutesPanel.tsx`, `src/renderer/features/documents/TemplatesPage.tsx` (import d'un modèle de compte rendu, aperçu sur une réunion), `docs/guide/08-documents-modeles.md`, `docs/guide/09-reunions-enregistrements.md`.
- Essais rouges d'abord : `tests/integration/pil-cr-export.test.ts`, `tests/unit-web/pil-cr-panneau.test.ts`, `tests/e2e/pil-cr-modele.spec.ts`. Parcours : Léa importe le modèle, publie, crée le Word avec le modèle et l'exporte ; PDF seulement si LibreOffice est présent.
- Essais témoins à garder verts sans adaptation : `scr-a5-export`, `scr-a5b-doublon`, `scr-a6-docx`, `bao9-*`, `conn-m365-*`.

**PIL-M2 — seulement si Q1 = (a).**
- Fichier : `src/renderer/features/my-work/data.ts`.
- Essai : extension de `pil-mon-travail-moi`.

## 6. Clôture

PIL **ne peut pas être clos comme « tout fait ailleurs »** : le compte rendu avec modèle (REV-RE-4) n'est construit nulle part, et le propriétaire l'a reconfirmé (D-259).

Deux voies :
1. **Recommandée [P] : clore PIL maintenant.**
   - Transférer `UC32.compte-rendu-fichier` (« prévu ») à un chantier neuf, avec une fiche neuve écrite sur le code actuel. Sinon le contrôle du registre lève une erreur bloquante (`RESPONSABLE_CLOS`, `scripts/controle/overlaps-lib.mjs` l. 467-468).
   - Inscrire B1 à B6 chez EQUIPE-DROITS et C1 chez SD.
   - Faire le rangement de §3 D, puis écrire la décision de clôture, que SM-34 n'avait pas trouvée.
2. Garder PIL actif jusqu'à l'intégration de PIL-CR-2 et de PIL-DOC.

**Lignes du registre :**
- **Déjà « intégré »**, rien à passer : `UC15.mon-travail-me-concerne`, `UC20.boutons-pilotage-droits`, `UC20.voir-tout-pilotage`. `UC16.personne-comptes` est déjà chez RES-PERS, « intégré ».
- **Après les tranches** : `UC32.compte-rendu-fichier` passe à « intégré » seulement si l'on sort d'abord la remise à l'invité dans une ligne à part (chez SD et EQUIPE-DROITS, « prévu »). Sinon ce serait faux, comme le dit le risque R-7 de la fiche.

Fichiers principaux :
- `/home/user/wt-i72/docs/chantiers/PIL-pilotage-comptes-rendus.md` (lu sur `origin/main`)
- `/home/user/wt-i72/docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` (l. 94, 570-572, 733-737, 1192, 1207)
- `/home/user/wt-i72/docs/DECISIONS.md` (D-253, D-259, D-275)
- `/home/user/wt-i72/docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (l. 410-411)
- `/home/user/wt-i72/docs/conception/droits-simples-2026-12-01.md`
