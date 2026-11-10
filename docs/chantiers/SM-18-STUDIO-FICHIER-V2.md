# SM-18-STUDIO-FICHIER-V2 — Fichier de méthode v2 : exporter, importer avec aperçu, collisions (§27)

- **Branche** : `claude/sm-18-studio-fichier-v2` (depuis la tête de `claude/scr-integration`, **`c6d7dae2`** [V exécuté : `git log`, SM-10 à SM-16 intégrés, D-194]).
- **Identifiant de chantier** : `SM-18-STUDIO-FICHIER-V2` (lot SM-18 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-18 », critères (1) à (9) ; §3.2 (socle d'essais, critère (J)), §3.3 (bornes d'export), §3.4 (contrat `pack.ts`, `api/studio.ts`), §3.5 (file 943), §3.6 (droits) ; `STUDIO_TARGET_ARCHITECTURE.md` §9 ; ARB-I-24, ARB-R-18).
- **UC** : UC-13 (échange de méthodes par fichier), UC-12 (méthode vérifiée à l'import). Couverts **seulement sur preuve** (voir « Limites »).
- **Décisions** : D-133 (une méthode est une donnée), D-139 (Q-FORMAT : sens unique ; Q-RELAIS), D-145, D-193, D-194 (file 943 tenue par SM-18 après SM-16, clos). **Modèle réutilisé, non réécrit** : SM-16 (`domain/method-diff.ts`, `studio/diff.ts`, `ChangesView.tsx`).
- **Dépendances** : SM-16, SM-11, SM-13, SM-05 (tous intégrés).
- **Estimation** : 25 à 40 $ [H] (plan).

## Cartographie de départ ([V] lu à `c6d7dae2`)

- **Fichier de méthode** `src/core/studio/pack.ts` (139 lignes) : `METHOD_PACK_FORMAT_VERSION = 1` :30, `_MAX = 2` :32, 5 Mio :34. `MethodPackSchema` :36-45 (strict : `format`, `formatVersion` 1 ou 2, `exportedAt`, `author`, `software`, `checksum`, `method`, `dependencies`). `envelopeOf` :57 (2 pour une méthode au format 2). `buildPack` :61 : `checksum` = empreinte de **la définition seule** ; `dependencies: []`. `parsePack` :90 : JSON invalide :95 ; garde :98 ; **enveloppe plus récente : message « Ce pack a été créé par une version plus récente du logiciel (format n) »** :103-108 (pas la phrase d'ARB-I-24) ; schéma strict :109 ; **empreinte invalide : « Le pack a été modifié après son export (code de contrôle invalide) … »** :118-123 (pas la phrase attendue) ; **dépendances non vides refusées** :124-129 ; format de définition inconnu : phrase unique du lecteur :132 ; accord enveloppe-définition :137. **L'enveloppe 2 ne porte aujourd'hui que les membres de l'enveloppe 1** : ni `lineage`, ni `about`, ni note, ni `requires`, ni empreinte de toute l'enveloppe.
- **Serveur** `src/backend/modules/studio/packs.ts` (221 lignes) : `exportPack` :24 (le nom : `author: params.anonymous ? '' : s.actor.name` :46 — **le fichier v1 porte déjà le nom**) ; journal d'un export sans chemin (ARB-R-18) ; `readPackFileFor` :93 (ligne `METHOD_FORMAT_UNKNOWN` quand la phrase unique est rendue, **seul cas journalisé**) ; `installState` :118 (`absent`, `identical`, `conflict`, `reserved`) — **règle par clé et version seulement, aucune lecture de l'identité (`method_uid`)** ; `suggestKey` :163 ; `readPack` :171 (barre unique SM-04, simulation, versions déjà présentes, **aucun « Ce qui change »**) ; `importPack` :210 → `s.methods.importDefinition(def)` : **la ligne insérée ne porte ni `method_uid`, ni `release_note`, ni `applies_to`, ni filiation** (`core/methods.ts:742-811`). Ces colonnes viennent de `core.0014` ; le déclencheur `method_versions_immutable` interdit de les écrire **après** l'insertion d'une version publiée (`core/migrations.ts:443-454`).
- **Identité** : `method_uid` commun à toutes les versions d'une clé, absent des méthodes fournies, importées ou existantes (`entities.ts`, SM-11). Un uid ne sert qu'une clé (`core/methods.ts:360-370`).
- **Écran** `src/renderer/features/studio/PackDialogs.tsx` (288 lignes) : `ExportDialog` (case « Exporter sans mon nom » :63 ; texte :57-58 « …son auteur (sauf si vous cochez… »), `Preview` :84, `ImportDialog` :150. **Import partagé** : avec `methods.importDefinition` la définition lue est importée au premier niveau (répliquée, stu-T6) ; sans ce droit, `studio.importPack` (local) et l'avertissement « sur ce poste seulement » (:265-269). Aucun « Ce qui change » ; la clé de remplacement est proposée à la main.
- **Contrat** `src/core/contracts/api/studio.ts` : trois méthodes (`exportPack`, `readPack`, `importPack`), `PackPreview`, `PackInstallState`. Droits : `studio.exportPack` lecture, `studio.readPack` lecture, `studio.importPack` administrateur (`access/catalog.ts:289-291`) ; **la visibilité du bouton « Importer un fichier » est SM-12 (3), déjà intégrée** (`StudioPage.tsx:158`).
- **Réutilisables** : `previousVersion` et `compareWithPrevious` (`studio/diff.ts`), `diffMethods` (`domain/method-diff.ts`), `ChangesView` (états `loading`, `failed`, `first`, `ready`). Journal technique : `logTech`, code existant `METHOD_FORMAT_UNKNOWN`.
- **Essais qui touchent ce chemin** [V lu] : `tests/unit/sm13-fichier-methode.test.ts` (enveloppe 3 : « message existant, texte inchangé » ; v2 « relue à l'identique »), `tests/unit/studio-pack-editing.test.ts`, `tests/unit/extensions.test.ts`, `tests/integration/sm13-2t-fichier-methode.test.ts` (une ligne par refus de format inconnu), `tests/integration/studio.test.ts`, `stu-partage-import`, `sm04-garde-entree`, `stu-bibliotheque`, `sm12-galerie*`. Chacune de leurs assertions rendues fausses est relevée **ici**, avant sa retouche.
- **Autres lecteurs d'un fichier de méthode** : `extensions/service.ts:447`, `:799` (appel `studio.readPack` puis `studio.importPack` avec l'empreinte vue : **l'empreinte de l'aperçu doit rester celle que `importPack` recontrôle**), `:2251` (taille exacte par `buildPack`, auteur non indiqué), `:2327` (`studio.exportPack`).
- **Recherche dans les branches non intégrées** [V exécuté, `git log origin/claude/scr-integration..<branche> -- <fichiers du lot>` sur les branches de moins de cinq jours] : aucune branche active ne porte de commit sur `pack.ts`, `studio/packs.ts`, `PackDialogs.tsx` ou `api/studio.ts` (seuls ressortent des commits d'avant la base, SM-04 et `e70d7d68`, déjà intégrés par un autre historique). `sm-33` ne les touche pas. Aucune fonction du lot n'existe ailleurs.

## Forme proposée (réversible ; [D] décision citée, [P] proposition d'après le plan, sans règle métier inventée ; [O] point ouvert)

1. **Enveloppe 2 complète** [P] (membres de `STUDIO_TARGET_ARCHITECTURE.md` §9, avec **un écart dit** : le nom de la personne reste `author`, comme en enveloppe 1, au lieu d'un `exportedBy` : un seul membre, un seul lecteur) : `format`, `formatVersion: 2`, `exportedAt`, `author`, `software`, `requires` (`methodFormat`, `modules`), `method`, `methodChecksum` (= empreinte stockée de la version), `release` (`publishedAt`, `note`), `about.appliesTo`, `lineage` (`uid`, `derivedFrom`), `dependencies`, `checksum` (SHA-256 canonique **de toute l'enveloppe**, sans `checksum`). **Enveloppe 1 inchangée à l'octet** (une v1 s'exporte comme avant ; un poste « avant Studio » la lit).
2. **Dépendances** [P] : `{ kind: 'document_template', typeKey, sha256 }`, une par type de document ayant un modèle publié pour cette méthode dans l'espace qui exporte (le rattachement d'un modèle à un document attendu est SM-19 ; le champ `deliverable` y sera ajouté). À l'import : modèle présent avec la même empreinte : rien ; **aucun modèle de ce type** : « à vérifier », la méthode s'importe sans le modèle ; **modèle présent avec une autre empreinte** : bloquant (§22). Lecture seule de l'espace, jamais d'écriture.
3. **Ordre de l'import** (§9 de l'architecture) : taille ; JSON lisible ; garde d'entrée ; **version** (enveloppe ou `requires.methodFormat` plus récents : phrase d'ARB-I-24) ; empreinte de l'enveloppe ; définition par le lecteur ; modules exigés ; dépendances ; collisions ; zéro bloquant ; aperçu « Ce qui change » ; écriture en **une** transaction ; journal. Un refus n'écrit **rien**.
4. **Messages** : JSON illisible et empreinte invalide : « Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié. » ; enveloppe ou format plus récents : « Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié. » (le message d'enveloppe de `pack.ts:103-108` est remplacé : SM-13 le laissait à ce lot). Modules exigés inconnus de ce poste : « à vérifier » (la configuration est conservée telle quelle, règle d'EC-15), jamais bloquant.
5. **Collisions** [D] arch. §9, [P] pour le détail :
   - `builtin.` et `pret.` : comme aujourd'hui.
   - même clé, même version : même contenu → rien ; autre contenu, ou brouillon → refus, clé de remplacement proposée (comme aujourd'hui).
   - même clé, version absente, **même identité** : **nouvelle version** de la méthode existante.
   - même clé, version absente, **autre identité** : **autre méthode**, clé proposée ; sans clé de remplacement, refus.
   - identité absente d'un côté : règle actuelle (par clé et version).
   - même identité sous **une autre clé** de l'espace : refus, dit (rien n'est inventé pour renommer une méthode) [O].
6. **Écriture** [P] : une enveloppe 1, ou une enveloppe 2 sans identité, s'écrit par `methods.importDefinition` comme aujourd'hui (v1 à l'identique, critère (6)). Une enveloppe 2 avec identité s'écrit par **un `INSERT` de `studio/packs.ts`** qui porte `method_uid`, `release_note`, `applies_to` et la filiation, **car le déclencheur d'immuabilité interdit de les poser après coup** et que `methods.importDefinition` (file 942, tenue par SM-17 et SM-33) ne les reçoit pas. Mêmes gardes que `importDefinition` : bornes, barre unique, clés réservées. **Écart dit** : cette écriture est locale (`studio.importPack`), non répliquée ; l'écran le dit (Demande D1).
7. **Aperçu** : `PackPreview` reçoit des membres **facultatifs** (`envelope`, `note`, `appliesTo`, `sameMethod`, `changes`, `previous`, `warnings`) ; aucune méthode d'API neuve. « Ce qui change » est calculé par `diffMethods` contre la version précédente de la même méthode (`previousVersion`, SM-16) et rendu par `ChangesView`.
8. **Journal technique (J)** [P] : `METHOD_FORMAT_UNKNOWN` prolongé à l'enveloppe plus récente (même phrase) ; code neuf `METHOD_IMPORT_REFUSED` (méthode d'API et nombre de problèmes, **jamais** chemin, nom, titre ou valeur) pour les autres refus tirés du contenu du fichier. Jamais deux lignes pour un refus.
9. **Texte d'export** : « Le fichier porte le nom de la personne qui exporte, la date et le nom du logiciel. Cochez « Exporter sans mon nom » pour laisser ce nom vide. Un nom écrit dans la méthode elle-même y reste. » Aucune phrase ne promet « aucun nom » ni n'écrit « v1 : la méthode seule ».

## Critères du plan, un par un

| Critère | Essai qui le prouve | À l'écriture |
|---|---|---|
| (1) Export importé dans un espace vide : même empreinte | `sm18-enveloppe` (pur), `sm18-import` (deux espaces) | rouge attendu (enveloppe 2 sans identité) |
| (2) Fichier abîmé ou modifié : phrase, rien écrit | `sm18-enveloppe`, `sm18-import` | rouge attendu (autre phrase) |
| (3) Version future : phrase d'ARB-I-24 | `sm18-enveloppe`, `sm18-import`, `sm13-2t` | rouge attendu (autre phrase) |
| (4) Un essai par collision | `sm18-collisions` (pur), `sm18-import` (espace réel) | rouge attendu (identité ignorée) |
| (5) Aperçu avant toute écriture | `sm18-import` (comptes de lignes avant et après), `sm18-pack-ecrans` | rouge attendu (aucun « Ce qui change ») |
| (6) Fichier v1 de l'espace « avant Studio » importé à l'identique | `sm18-import` (19 méthodes, empreintes comparées) | témoin, mutation écrite |
| (7) Droits de SM-12 (3) ; « sur ce poste seulement » | `sm18-import` (droits), `sm18-pack-ecrans` | témoin, mutation écrite |
| (8) (J) sur un import refusé | `sm18-import` (journal, injection SM-05) | rouge attendu (aucune ligne) |
| (9) Texte d'export | `sm18-pack-ecrans`, `e-methode-mots` | rouge attendu |
| Un refus n'écrit rien | `sm18-import` (lignes de méthodes, d'historique) | rouge attendu |
| Dépendances : autre empreinte bloquante, absente « à vérifier » | `sm18-enveloppe`, `sm18-import` | rouge attendu |

## Fichiers attribués (liste FERMÉE ; tout autre fichier = Demande)

- **Fichier de méthode** (file 943) : `src/core/studio/pack.ts` ; `src/backend/modules/studio/packs.ts` ; `src/renderer/features/studio/PackDialogs.tsx` ; **neuf** `src/core/studio/pack-import.ts` (collisions, dépendances, messages : fonctions pures, sans module serveur ni écran).
- **Vérification** : `src/core/domain/method-validation.ts` — **seulement si nécessaire** ; aucun besoin attendu.
- **Contrat** (annoncé, additif, facultatif seulement) : `src/core/contracts/api/studio.ts` (`PackPreview` : membres facultatifs ; `PackInstallState` : intouché). **Aucune méthode d'API neuve** : `access/catalog.ts` (932) n'est pas touché.
- **Essais neufs** : `tests/unit/sm18-enveloppe.test.ts`, `tests/unit/sm18-collisions.test.ts`, `tests/integration/sm18-import.test.ts`, `tests/unit-web/sm18-pack-ecrans.test.ts`, `tests/e2e/sm18-fichier-v2.spec.ts`.
- **Essais existants** (titulaires clos, passage par ORCH) : **seulement** les assertions rendues fausses (messages d'enveloppe plus récente, d'empreinte invalide et de JSON illisible), chacune inscrite au journal avant sa retouche.
- **Documentation** : cette fiche ; un ADR neuf de `docs/ARCHITECTURE_DECISIONS.md` ; section « Échanger une méthode » du guide (`docs/guide/**`, Demande si un autre lot l'occupe).

**Non attribués — Demande** : `src/core/**` du noyau et `src/backend/modules/core/**` (file 942 : SM-17 et SM-33) ; `PhasesTab.tsx`, `ClosurePanel.tsx`, `StepDeliverables.tsx`, `obligations.ts` (SM-17) ; durées (SM-33) ; `DraftEditor.tsx` ; `access/catalog.ts` ; `domain/method-diff.ts`, `studio/diff.ts`, `ChangesView.tsx` (SM-16, clos : réutilisés sans modification) ; `extensions/**` ; `.claude/worktrees` (jamais commité).

**Jamais** : remplacer ou supprimer une version publiée ; écrire avant que tout soit validé ; promettre « aucun nom » ; écrire une règle propre à une organisation ; écrire une clé technique, un chemin ou un nom dans le journal technique ; `git revert` d'une migration ; ouvrir un module d'écran depuis un essai hors `tests/unit-web`.

## Journal

(Une ligne par étape : SHA, constats [V], rouges constatés avec leur raison, verts à l'écriture avec leur mutation, écarts à la fiche, preuve.)

2026-11-10 — **Étape 0**. Départ `c6d7dae2`, branche `claude/sm-18-studio-fichier-v2`. Fiche écrite sur le code réel (cartographie ci-dessus) **avant tout code**. Constats [V lu] : (a) `pack.ts:118-123` et `:103-108` ne rendent pas les phrases d'ARB-I-24 ; (b) l'enveloppe 2 n'a pas ses membres ; (c) `importDefinition` ne pose ni identité, ni note, ni filiation, et le déclencheur d'immuabilité (`core/migrations.ts:443-454`) interdit de les poser après coup : l'écriture d'une enveloppe 2 avec identité est un `INSERT` de `studio/packs.ts` (écart dit, Demande D1). Choix de la session [P] : `author` gardé comme nom de la personne en enveloppe 2 ; dépendances de modèle sans `deliverable` (SM-19) ; refus d'une identité déjà portée par une autre clé de l'espace.

## Limites prévues

- **Rien ne sera vu par une personne, rien essayé sous Windows.**
- **Un import d'enveloppe 2 avec identité est local** (non répliqué en équipe) tant que `methods.importDefinition` ne reçoit pas la provenance (Demande D1) ; l'écran le dit.
- **Les dépendances de modèle** ne sont écrites à l'export que pour les modèles déjà publiés dans l'espace ; le modèle lui-même n'est jamais transporté ni copié par ce lot (SM-19).
- **Un fichier v1** ne porte ni identité, ni note, ni « À quels projets », ni filiation : limite écrite d'ARB-I-24 (`STUDIO_TARGET_ARCHITECTURE.md` §9).
- **Une méthode de 1,75 à 10 Mio** reste lisible mais ne s'exporte pas (SM-04) ; inchangé.
- **Un poste sans ce lot** refuse une enveloppe 2 par son message « version plus récente » (R-ANCIEN) ; un fichier v1 s'y importe comme avant.
- **Même identité sous une autre clé** : refus, sans renommage proposé [O].

## Demandes au coordinateur

- **D1 — `methods.importDefinition`** (file 942, SM-17 / SM-33 ; contrat `api/core.ts`, SM-13 puis SM-28) : paramètre facultatif de provenance (identité, filiation, note de version, « À quels projets ») posé à l'insertion, pour que l'import d'une enveloppe 2 soit répliqué en équipe et ne duplique plus l'`INSERT` de `studio/packs.ts`. À inscrire au registre ; un lot ultérieur remplace alors l'écriture locale.
- **D2 — `docs/CONTRACTS.md`** : texte proposé en fin de lot.
- **D3 — `docs/guide/**`** : section « Échanger une méthode », si la file est libre.

## Règles de travail

Applique `CLAUDE.md`. Essais rouges d'abord, constatés pour la bonne raison, commités avant le code ; chaque vert à l'écriture a sa mutation annulée, notée au journal ; `npm run typecheck` à 0 erreur à chaque commit ; aucun essai hors `tests/unit-web` n'importe un module d'écran, ni un module qui importe React ou `api/client.ts`, pas même un type ; apostrophe ’, mots simples, aucune clé technique à l'écran, aucun « (s) » ; le texte d'export dit que le nom est inscrit ; un import invalide n'écrit rien ; ne commite jamais `.claude/worktrees` ; aucune règle métier inventée.
