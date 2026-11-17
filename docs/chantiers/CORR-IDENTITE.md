# Correction IDENTITE — Identité et droits des copies

- **Branche** : `codex/corrections-identite`
- **UC** : UC-36, UC-42
- **État** : livré localement ; revue et intégration de l’assemblage en attente
- **Mission** : corriger SEC-001, UX-004 du registre d’audit indépendant, demande explicite du propriétaire après audit.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/access/**` — uniquement hors du partage de projet (ajouts de P1a : `sharing.ts`, rôles Lecture/Modification/Propriétaire, onglet Partage, case « Lit tout l'espace ») ; passage accordé à P1a le 2026-10-25 par ORCH (P-6) ; IDENTITE sans session ni branche poussée, aucun commit non intégré ; à prévenir à la reprise
- `src/core/access/**` — uniquement hors du partage de projet (ajouts de P1a ; passage accordé à P1a le 2026-10-25 par ORCH, P-6 ; IDENTITE sans session ni branche poussée ; à prévenir à la reprise)
  - partage du 2026-10-20 : `src/core/access/catalog.ts` est partagé, une tranche à la fois, avec les sessions de domaine (AP, SD, UC08, CF) selon la table « Fichiers partagés entre sessions » du registre ; `src/core/access/{designation,partial-write}.ts` sont à UC08 — uniquement hors du partage de projet (ajouts de P1a : `sharing.ts`, rôles Lecture/Modification/Propriétaire, onglet Partage, case « Lit tout l'espace ») ; passage accordé à P1a le 2026-10-25 par ORCH (P-6) ; IDENTITE sans session ni branche poussée, aucun commit non intégré ; à prévenir à la reprise
- `src/backend/app/vault.ts`
- `src/renderer/features/access/**` — uniquement hors du partage de projet (ajouts de P1a : `sharing.ts`, rôles Lecture/Modification/Propriétaire, onglet Partage, case « Lit tout l'espace ») ; passage accordé à P1a le 2026-10-25 par ORCH (P-6) ; IDENTITE sans session ni branche poussée, aucun commit non intégré ; à prévenir à la reprise
- `src/renderer/features/my-work/**`
- `src/renderer/components/permissions.ts`
- `tests/unit/audit-identity*.test.ts`
- `tests/integration/audit-identity*.test.ts`
- `tests/unit-web/audit-identity*.test.ts`
- `tests/e2e/audit-identity*.spec.ts`
- `docs/chantiers/CORR-IDENTITE.md`

## Contrats et limites

Réutiliser les services et protections existants. La coordination conserve les contrats publics `src/core/contracts/**`, `src/backend/modules/types.ts`, `src/backend/app/backend-app.ts`, main/preload et dépendances. Proposer toute évolution de port avant de modifier ses appelants. Aucun accès aux profils personnels, aucune publication ; les sources et preuves de l’audit initial restent immuables.

## Validation

Reproductions indépendantes du dossier d’audit, cas nominaux témoins et tests ciblés de non-régression ; typage puis campagne de l’assemblage par la coordination. Pas de suppression d’assertion ou de protection. Les essais Windows matériels restent distincts.

## Journal

2026-10-12 — Attribution proposée avant code. Sources antérieures : révision 6d2fb072 ; aucune autre branche applicative concurrente hors ascendance identifiée par la revue indépendante.

2026-10-12 — Lancement autorisé après revue indépendante : aucun chevauchement trouvé ; attribution statique vérifiée. Les corrections ne sont pas encore intégrées ni validées.

## Livraison locale du 12 octobre 2026 — SEC-001 et UX-004

SEC-001 : la protection d'un compte ne dépend plus de la seule présence de son vérificateur dans le coffre actif. Le module access garde un marqueur non secret dans la table de poste existante `access_station_settings`. `VaultManager` conserve aussi l'inventaire du poste dans `account-code-protections.json` sous `settingsDir` : identifiants des clés, retraits autorisés et sources inventoriées, jamais codes ni empreintes. Ce second inventaire protège une bascule faite avant l'ouverture d'un ancien espace. Le fichier est privé (0600) et remplacé atomiquement ; un registre illisible ne devient pas un registre vide.

Les codes existants sont inventoriés à partir du coffre disponible ; un ancien coffre verrouillé qui n'a jamais été inventorié doit être déverrouillé avant retrait. Un inventaire inconnu ou illisible refuse la bascule, tout en laissant consulter le statut. Un coffre déjà inventorié peut être retiré verrouillé, car toutes les nouvelles poses de codes passent par le registre. Un coffre neuf ou vide ne permet plus de choisir le propriétaire protégé, de poser librement un nouveau code, de supprimer la protection, ni d'utiliser un choix propriétaire mémorisé pour administrer. La reprise emploie le coffre d'origine ou un autre gestionnaire utilisable. Un retrait autorisé est reconnu par les autres copies locales du même espace : la métadonnée interne `access/pin-cleared.<id>` est lue via le coffre restreint d'access, jamais enregistrée comme secret.

UX-004 : l'aperçu des droits connaît les projets détenus en copie grâce au port `stationCopies` existant. Il réutilise la liste positive des lectures de copie et refuse les autres capacités sur cette copie, y compris lorsqu'un rôle global accorde davantage sur les projets réels. « Mon travail » demande cet aperçu propre à une copie et conserve les autres projets si la lecture des droits d'un projet échoue. Les copies et leurs totaux restent explicitement partiels. Le projet réel prime toujours si son identifiant existe aussi dans les copies.

À la demande de coordination, le catalogue précise également la lecture `documents.exportOfficeFile` (même cible document que `documents.exportPdf`), pour le contrat de l'autre lot. La documentation du contrat access (`hasCode`, `missing-verifier`) et l'appelant `AllMeetingsPage` restent à la coordination.

### Vérifications et preuves

Les commandes sont journalisées dans `/workspace/corrections-project-os-2026-10-12/preuves/identity-*.log` avec leurs métadonnées JSON. Les profils sont temporaires ; aucun coffre ni espace personnel n'a été utilisé.

- Les nouveaux tests `tests/integration/audit-identity-vault.test.ts` couvrent OS simulé et POSVAULT réel, politiques de code désactivée/activée, réouverture, propriétaire resté choisi, reprise par coffre d'origine, autre gestionnaire, migration avant statut, migration d'ancien POSVAULT verrouillé avec espace ouvert et fermé, migration OS avant ouverture, registre illisible et retrait autorisé sur un marqueur local ancien.
- `tests/unit-web/audit-identity-copies.test.ts` exécute le chargeur réel de Mon travail et le backend réel sur SQLite, reliés par l'API : projet réel et copie dans le même espace, lecteur limité et administrateur, retard visible dans les deux projets, absence d'appels refusés parasites, refus des écritures et d'un projet inconnu, priorité au projet réel et erreur de lecture limitée au projet concerné. Le helper backend est importé dynamiquement par Vitest pour garder séparés les programmes TypeScript Node et DOM.
- Campagne finale ciblée `identity-delivery-tests` : **119 tests réussis dans 15 fichiers, 0 échec, 0 ignoré**, 42,697 s pour la commande.
- Typage (`identity-delivery-types`) et frontières (`identity-delivery-boundaries`) réussis.
- Campagne élargie intermédiaire : 129 réussites et 1 échec conservé (`identity-complete-tests`). Le témoin historique `tests/unit/vault-migration.test.ts:103` attend encore une création de coffre malgré un fichier historique illisible ; la coordination adapte ce témoin à la nouvelle exigence d'inventaire, avec conservation du fichier et statut toujours lisible. Le test n'est ni supprimé ni désactivé dans cette branche.

### Limites

Le contrôle demeure local et ne protège pas contre la modification directe des fichiers du profil et de l'espace. Une protection et son coffre déjà effacés avant la première exécution du correctif ne peuvent pas être reconstitués : l'ancien journal ne permet pas d'identifier de façon certaine le poste concerné. Un ancien coffre non inventorié dont le mot de passe est perdu ne peut pas être oublié pour rendre des comptes libres ; restaurer une sauvegarde utilisable du coffre est nécessaire. Les tests OS utilisent un double de magasin, pas le trousseau d'un poste Windows physique. La nouvelle campagne Electron et la revue de l'assemblage sont à effectuer par la coordination ; ces tests backend/chargeur ne constituent pas une validation visuelle Windows.

### 2026-10-12 — Adaptation COORD pour le lecteur Access facultatif

COORD ajoute la seule précision `imports.accessStatus` dans
`src/core/access/catalog.ts` : lecture du groupe imports, portée espace avec
`anyScope`, suivant le modèle documents.converterStatus. Aucun accès à un document
ni aucune permission d’import implicite n’est ajouté. Les autres règles restent
à IDENTITE. Ce chemin n’est pas modifié dans le prototype ONE en parallèle.

13 octobre 2026 — Sous-tâche COORD déléguée à cette session : plan pur ODB Linux
`src/backend/util/odb-isolation.ts` et `tests/unit/odb-isolation.test.ts` seulement,
dans un clone distinct après A/B. Les types du runtime vérifié sont convenus
avec ODB avant consommateurs. Aucun nouveau runner, spawn/timer/kill concurrent,
aucune modification produit ONE ni activation Windows.


2026-10-25 — ORCH (P-6, annoncé) : passage accordé à P1a sur `access/**` (partage simple d'un projet). IDENTITE n'a ni session ni branche poussée.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL3-FILTRES-COMPLETS** (D-63) pour `src/core/access/catalog.ts` et `tests/unit/access.test.ts` (deux lignes « toujours permises » du poste seulement), « uniquement » ce que `docs/chantiers/TL3-FILTRES-COMPLETS.md` écrit dans « Fichiers attribués » ; IDENTITE n'a ni session ni branche poussée.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à T4-ARCHIVER** (D-63, lot T4a : cartes ; le lot T4b suivra séparément) pour `src/core/access/catalog.ts` et `src/backend/app/recovery-fields.ts`, « uniquement » ce que `docs/chantiers/T4-ARCHIVER.md` écrit dans « Fichiers attribués » ; IDENTITE n'a ni session ni branche poussée.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F3B-PRET-CONFIRMATION** (D-63, suite de F3 ; D-87 du propriétaire : confirmation avant modification pendant un prêt, message de fin de prêt) pour `src/core/access/catalog.ts` (lignes « toujours permises » neuves seulement), « uniquement » ce que `docs/chantiers/F3B-PRET-CONFIRMATION.md` écrit dans « Fichiers attribués » ; IDENTITE n'a ni session ni branche poussée.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F1B-SIGNATURE-FICHIER** (D-63, suite de F1A, F2 et F3 ; D-87 (4), D-88 et D-94 du propriétaire : les fichiers du projet sont signés) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts` et `src/core/journal/action-labels.ts` (lignes neuves seulement), « uniquement » ce que `docs/chantiers/F1B-SIGNATURE-FICHIER.md` écrit dans « Fichiers attribués » (ajouts en fin de liste) ; IDENTITE n'a ni session ni branche poussée.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à T5-COPIER-MODELES** (D-63, D-100 ; lot T5a : copier une carte, choisir plusieurs cartes et agir ; le lot T5b suivra séparément) pour `src/core/access/catalog.ts` et `src/backend/modules/sync/recovery-fields.ts` (lignes neuves seulement), « uniquement » ce que `docs/chantiers/T5-COPIER-MODELES.md` écrit dans « Fichiers attribués » ; IDENTITE n'a ni session ni branche poussée.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T5-COPIER-MODELES, lot T5b** (D-63, D-100 ; collage de plusieurs lignes, modèles de carte, migration `boards.0008_card_templates`) pour `src/core/access/catalog.ts` et `src/backend/modules/sync/recovery-fields.ts` (lignes neuves seulement), « uniquement » ce que `docs/chantiers/T5-COPIER-MODELES.md` écrit dans « Fichiers attribués » pour T5b ; IDENTITE n'a ni session ni branche poussée.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T6-COLONNES, lot T6a** (D-63, D-100 ; replier, insérer, déplacer et glisser les colonnes, aucune migration) pour `src/core/access/catalog.ts` (lignes `board.*` neuves, lots T6b et T6c seulement), « uniquement » ce que `docs/chantiers/T6-COLONNES.md` écrit dans « Fichiers attribués » pour le lot T6a ; aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T7-LISTES-A-COCHER (lot T7c), T8-VUES (lots T8a à T8c) et T9-PROJETS-FAVORIS-COPIE (lot T9a)** (D-63, D-109) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que les fiches `docs/chantiers/T7-LISTES-A-COCHER.md`, `T8-VUES.md` et `T9-PROJETS-FAVORIS-COPIE.md` écrivent dans « Fichiers attribués » pour ces lots. Ordre pour les fichiers communs : T6 (lots T6b et T6c) d'abord, puis T7c, T8 et T9a dans l'ordre de leur intégration ; le guide 04 est écrit en dernier par chaque lot, après l'intégration de T6. Les lots T7a, T7b, T9b, T9c, T10, T11 et T12 ne sont PAS accordés par cette annonce. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T10-RECHERCHE-GLOBALE, lots T10a et T10b** (D-63, D-111 ; recherche globale dans les projets, cartes, réunions, commentaires, notes) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que `docs/chantiers/T10-RECHERCHE-GLOBALE.md` écrit dans « Fichiers attribués » pour ces lots. T6 est close (D-110). Le lot T10c (cases) n'est PAS accordé : il attend T7a. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T7-LISTES-A-COCHER, lots T7a puis T7b** (D-115 ; plusieurs listes à cocher, progression, responsable et échéance par case, conversion en carte ; migrations `checklists.0002_lists` et `checklists.0003_case_details`) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que `docs/chantiers/T7-LISTES-A-COCHER.md` écrit pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passage accordé à CORR-COURSE-COMPTE** (D-116) pour `src/renderer/components/permissions.ts` (uniquement l'épinglage du compte dans la lecture du droit et les aides d'appel), « uniquement » ce que `docs/chantiers/CORR-COURSE-COMPTE.md` écrit. Aucune session ne tourne pour IDENTITE.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T11-AUTOMATISATION-1, lot T11a** (D-119 ; socle d'événements, boutons de carte et de tableau) et à **T10-RECHERCHE-GLOBALE, lot T10c** (cases à cocher dans la recherche, aucune méthode neuve) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que les fiches `docs/chantiers/T11-AUTOMATISATION-1.md` et `T10-RECHERCHE-GLOBALE.md` écrivent pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T11-AUTOMATISATION-1, lots T11b puis T11c** et à **T9-PROJETS-FAVORIS-COPIE, lot T9b** (D-123) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que les fiches `docs/chantiers/T11-AUTOMATISATION-1.md` et `T9-PROJETS-FAVORIS-COPIE.md` écrivent pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T12-AUTOMATISATION-2 (lots T12a, T12b), T9-PROJETS-FAVORIS-COPIE (lot T9c) et T7-LISTES-A-COCHER (étape des rappels des cases)** (D-127) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que leurs fiches écrivent pour ces lots ; ajouts seulement. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T12-AUTOMATISATION-2, lot T12c** (D-131 ; commandes sur échéance, migration `rules.0003_due_markers`) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md` et les fichiers d'écran que la fiche liste pour ce lot, « uniquement » ce que `docs/chantiers/T12-AUTOMATISATION-2.md` écrit ; ajouts seulement. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passage accordé à F3D-RETOUR-LECTURE-SEULE** (D-137 ; copie rendue en lecture seule, D-132 (4), D-136) pour `src/renderer/features/my-work/data.ts` (exclusion de la copie rendue, D-136 Q3), « uniquement » ce que la fiche écrit.

2026-11-08 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-g** (D-170) pour `src/backend/modules/access/service.ts` (uniquement `workloadOfReadItems`, `sharedWorkloadOfReadItems` et leurs imports) (« uniquement » ce que le bloc « CAL-g » de la fiche CAL écrit).

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D233-DISQUE-SANS-LETTRE, étape 1, session 1b-α** (D-233 ; décision du propriétaire du 2026-11-15, section D-226, point 14, option (c), « en laissant le choix ») pour `src/core/access/catalog.ts` (trois entrées seulement : `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` ; droits `r` et `w`, jamais `always` ; `tests/unit/access.test.ts` non touché), « uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués ». Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts reçoit trois entrées par un passage étroit annoncé, avant les tranches en pause (précédent D-152). Se replacent après elle sur ce fichier : `cf-CF-Tb`, `uc08-RJ`, puis, « à leur tour », `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a` (UC08), `ap-T6` (rang peut-être sans objet : `AP-T6-REPONSES`, close, a déjà touché `catalog.ts`), `ap-T9`, `ap-T15`, `ap-T14` (AP), `sd-T3`, `sd-T3d`, `sd-T11`, `sd-T4`, `sd-T4p` (SD, à leur moment A), les tranches de CF qui s’y inscrivent, `SAV-2` (rang peut-être sans objet : il n’est pas utilisé par SAV-2, CAT-1 de sa fiche), `sec-SEC-2a-cat` et `pil-PIL-CR-2`. Rien d’autre de `src/core/access/**` n’est touché.

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D233-DISQUE-SANS-LETTRE, étape 1, session 1c** (avenant D-234 ; décision du propriétaire du 2026-11-16, point 17 (a) : « tout compte du poste ») pour `src/core/access/catalog.ts` (seulement les trois entrées déjà annoncées le 2026-11-16 pour D-233, `workspace.mounts`, `workspace.allowMount` et `workspace.forgetMount`, qui reçoivent la marque `anyAccount` (lecture d’ORCH de cette réponse, réversible, à confirmer : tout compte actif choisi sur ce poste ; retrait et liste ouverts de même), et une phrase du commentaire du champ `anyAccount` ; jamais `always` : plafond 85 de `tests/unit/access.test.ts` inchangé, fichier non touché) et `src/backend/modules/access/service.ts` (attribution d’IDENTITE « hors du partage de projet » : seulement un cas `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` dans le `switch` des résultats objets de `filterResult`, l. 1205-1239 à `944221f7`, qui appelle la règle des fichiers sources de `check` (l. 1075-1078), extraite en une seule méthode sans changer son comportement, et leurs importations : le titre d’un document ou le nom d’un modèle n’est rendu qu’au compte que cette règle laisse lire le dossier ; rien d’autre), « uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués », session 1c. La session part de `99f011aa`, en deux parties (serveur, puis écran), et elle est intégrée au même moment C que 1b-α et 1b-β. Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts : les trois entrées workspace.mounts, workspace.allowMount et workspace.forgetMount reçoivent la marque anyAccount, par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). Le chantier en pause « grille des droits » (UC08) n'est pas touché ; access/service.ts : la règle des fichiers sources de check est extraite en une seule méthode, sans changer son comportement, et un cas pour workspace.mounts, workspace.allowMount et workspace.forgetMount est ajouté à filterResult, qui l'appelle (titre d'un document ou nom d'un modèle rendu au seul compte que cette règle laisse lire le dossier), par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). Rangs inchangés : les tranches nommées dans l’annonce du 2026-11-16 (D-233) se replacent après elle.

2026-11-16 — **Annonce d’ORCH (P-6) : passage étroit accordé au correctif d’ORCH `D235-COURSE-DROITS`** (D-235 ; course trouvée par la vérification complète de `8d3602eb`, parcours `corr-course-compte`) pour `src/renderer/components/permissions.ts` (fonction `decisionFor` seulement, et son commentaire : le droit est lu sous le même compte que celui qui épingle l’appel, ou l’appel n’a pas lieu) et ses essais (`tests/unit-web/` ou `tests/integration/`, fichier neuf `d235-course-droits*`) ; ligne `UC36.comptes-droits` (IDENTITE) : aucune branche d’IDENTITE ne touche ce fichier (relevé par base commune, 2026-11-16) ; aucune autre fonction du fichier ni aucun fichier d’`access/**` modifié ; branche `claude/d235-course-droits`, depuis `92adf314`.

2026-11-16 — **Annonce d’ORCH (P-6), élargissement : passage étroit de `D235-COURSE-DROITS`** (D-236 ; relecture adverse : l’annonce précédente ne couvrait que `decisionFor`). Le correctif touche, en plus : dans `src/renderer/components/permissions.ts`, l’aide nouvelle `capabilitiesFor` (l’aperçu `access.myPermissions` n’est rendu que s’il nomme le compte attendu ; strict en équipe) et `readProjectRights` ; une ligne et son importation dans `src/renderer/features/projects/views/use-open-repeats.ts`, `use-due-repeat.ts` (lignes CAL, closes), `use-automations.ts` (`readRights` rend le compte, l’appel de chargement est épinglé), `src/renderer/features/imports/DocumentsImport.tsx` (zone SD en pause), `src/renderer/features/backup/index.tsx` (SAV), `src/renderer/features/access/MembersPage.tsx` et `SharingTab.tsx` (UC36), `src/renderer/features/studio/StudioPage.tsx` (COORD) ; le champ `account` ajouté aux simulations de 13 essais d’écran (aucune assertion affaiblie) et une expression de `tests/unit-web/sm11-versions-ecrans.test.ts`. Base `23e06b32` ; intégré localement en `2bfa7aca`. Reste ouvert, non traité : écrans montés derrière un droit lu par leur parent.

2026-11-17 — **Annonce d'ORCH (P-6), passage étroit, suite de `D235-COURSE-DROITS`** : dans `src/renderer/features/access/MembersPage.tsx`, le catalogue des droits (appel épinglé au compte du statut) est relu quand le compte du statut change (fonction `catalogQueryKey` : équipe, droit de gérer, compte) ; avant, un catalogue refusé parce que le compte avait changé entre les deux lectures (`account_changed`) laissait l'onglet « Rôles » vide jusqu'à la fermeture de la page ; son erreur est maintenant affichée dans l'onglet. Toujours aucune relecture sur une simple notification. Essai `tests/unit-web/members-catalogue-compte.test.ts` (4 cas) : rouge avant, vert après ; mutation « compte retiré de la clé » tuée. Parcours `access`, `access-consequences`, `access-consequences-reach`, `corr-course-compte`, `copie-partielle` verts. Limite écrite : la course elle-même n'est pas rejouée à l'écran (pas de DOM dans les essais rapides).

2026-11-17 — **Clos (D-248)** : corrections présentes dans la tête et couvertes par la vérification complète de D-240 (essai `audit-identity-vault`) ; l’en-tête « livré localement ; revue et intégration de l’assemblage en attente » est périmé.
