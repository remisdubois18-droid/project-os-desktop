> **REMPLACÉ (2026-11-04).** Ce brouillon v0 est remplacé par la version 2 du contrôle : `docs/studio/phase0/COHERENCE_V2.md` (SM-01, réponses du propriétaire D-139). Conservé pour mémoire seulement ; ne pas s'en servir pour construire.

# Contrôle de cohérence de la Phase 0 (brouillon v0, 2026-11-03)

## Verdict

COHÉRENCE NON ATTEINTE (§59). Avant SM-05 et SM-08, il faut corriger les quatre documents et produire la maquette (SM-00c).

**Les trois incohérences bloquantes**
1. Deux questions « Migration » coexistent (B et C Q-ARC-3).
2. « Source DSI » (B) double « Méthode DSI » (C, D).
3. « À quels projets s'applique-t-elle ? » est stockée deux fois de façon incompatible : colonne `applies_to` en C, `meta.appliesTo` (v2) en D et E. C'est à trancher avant de poser « Format ».

**Les points importants**
- Le cas (d) (réouverture d'une étape passée) manque dans B.
- La garde de SM-02 est décrite différemment selon les documents.
- Brouillon archivé : B dit « colonne [H] », C et D disent « table, décision appliquée » ; le retour arrière de l'assistant est contradictoire.
- La règle sur les points lus par une condition diffère : C/D d'un côté, E de l'autre.
- « Livrable jamais vérifié » et « fourni » ont des définitions qui ne se recouvrent pas.
- Le mot de la carte porte trois noms, dont un en-tête de plus de 12 signes, et ses options divergent.
- Le bouton de publication a deux libellés (D et E).
- « Rétablir l'étape » est reporté en C mais rattaché à SM-05 en D.
- `at_least` n'est pas repris en D.
- Des consommateurs du schéma v1 ne sont pas attribués à SM-08.
- La question « Départ » attribue au propriétaire un choix d'ORCH et omet la migration à sens unique de SM-06.
- C garde un [O] droits et cite RC-2 à la mauvaise ligne.

**Exigences de la mission non couvertes**
- La maquette, non produite.
- Les preuves des études (§8, §9, §53) : aucun rapport d'inventaire ni étude UX en fichier, et les quatre documents ne sont pas encore dans le dépôt.
- Les vulnérabilités et le retard d'Electron.
- La méthode DSI, bloquée par sa source.
- La version réellement installée chez le propriétaire, inconnue.
- STU-5 b, sans lot.
- STUDIO_DEVELOPMENT_STATUS et STUDIO_ARCHITECTURE, pas encore créés.
- Les changements de comportement, à annoncer au propriétaire (§50).

**Questions au propriétaire.** Les 13 questions des quatre documents sont fusionnées en 8 : Format, Validations, Migration (trois cas, plus la réouverture), Rétroactif, Méthode DSI (la source d'abord), Durées, Départ (attribution corrigée), Mot carte (sans « Avancement »). « Archiver », « Droits » et « Livraison » ne sont pas posées, car il y a déjà décision ou report.

**Vérifications**
- [V lu] `core/phases.ts:358-361`, `:407`, `:426` ; `DraftEditor.tsx:166` ; `DECISIONS.md:141` ; `RECADRAGE_2026-10-25.md:15` ; `overlaps-lib.mjs:21-30` ; `phases-1.3.0.ts:272`, `:283`.
- [V exécuté] grep des consommateurs du schéma v1 ; décompte « étape » (36 fichiers dans `features/projects`) ; ls de `docs/studio` et de `studio-phase0`.
- Les coûts des options sont des hypothèses [H] tirées de D §5.3, ou de cette relecture.

**Lecture seule respectée.** `git status --porcelain` est identique avant et après : seules les deux fiches non suivies préexistantes (CAL, F3D) apparaissent. Aucun fichier n'a été écrit.

## Incohérences

- [BLOQUANT] Deux questions « Migration ». B garde la sienne (« why » : « elle ne vous est posée qu'une fois »). C garde Q-ARC-3 (§23.3 : « Seule question sur ce sujet »). Les notes se contredisent : B demande à C de retirer Q-ARC-3, C demande à B de retirer « Ajout étape ». Les options sont les mêmes en substance, mais l'ordre et les libellés diffèrent (B : prévenir puis « sans objet », interdire, revenir dans l'étape ; C : « sans objet », faire l'étape, refuser). Résolution : une seule question, fusionnée ci-dessous.
- [BLOQUANT] « Source DSI » (B) face à « Méthode DSI » (C Q-ARC-4, D §7 n° 5). B pose la source seule et réserve la forme à plus tard (« Méthode DSI » et « Livraison » seulement si une source est désignée). C et D fusionnent source et forme. Les deux options « methodo-projet » sont rédigées différemment. La note de C → B (« retirer Source DSI ») et la note de B → C (« poser Q-ARC-4 seulement si une source est désignée ») ne sont appliquées ni l'une ni l'autre. Résolution : une seule question « Méthode DSI », la source d'abord (choix de D).
- [BLOQUANT] « À quels projets s'applique-t-elle ? » est rangée à deux endroits incompatibles. C (§3.4, §4.2, §4.4 « pas de meta », §4.6) en fait une colonne `applies_to` de method_versions et un bloc `about` de l'enveloppe, hors de la définition : la méthode reste v1. D SM-08 (« meta v2 ne porte que appliesTo… Y répondre fait passer le brouillon en v2 »), D SM-20 (question 2 → meta.appliesTo), D §7 n° 1 et E E03 (page 2 : « Donnée : meta.appliesTo (format v2) » ; principe : « pages 2 et 5 à 8 → v2 ») la mettent dans la définition. Ni la note de C → D (« applies_to au lieu de meta.* ») ni celle de D → C (« dire que répondre « À quels projets ? » fait passer en v2 ») n'est appliquée. Le contrat de SM-08, la question « Format » et l'essai « copier une v1 donne une v1 » en dépendent. ORCH doit trancher avant de poser « Format » ; proposition : la forme de C, qui garde la v1.
- [IMPORTANT] Cas (d), réouverture d'une étape déjà passée. [V lu] `src/backend/modules/core/phases.ts:358-361` met « active » l'étape `def.phases[index + 1]` sans regarder son statut. D (SM-02, SM-21) et C (§9.2, [H]) traitent ce cas, et l'option recommandée de C promet que l'étape « reste validée ». B l'ignore : §1 point 7, §7 bloquant 2, §13 et sa question « Migration » (note de D → B non appliquée).
- [IMPORTANT] La garde temporaire de SM-02 est décrite de trois façons. C §9.3 : elle refuse si la clôture n'est pas dérogeable « et l'annonce « à vérifier » sinon ». D SM-02 : migration permise si la clôture est dérogeable, avertissements renvoyés à SM-21 (note de C → D non appliquée). E E16 : garde « bloquante », sans distinguer. De plus, C ne dit pas qu'une méthode sans bloc `closure` n'est jamais dérogeable (`def.closure?.derogable ?? false`, core/phases.ts:407, :426), comme B l'avait demandé.
- [IMPORTANT] Brouillon archivé : statut et mécanisme incohérents.
- Statut et support : B (§1 point 10, annexe A H6) parle d'une hypothèse [H] « Réversible : une colonne nulle par défaut ». C (§7, H-A3) et D (SM-06) parlent d'une « décision appliquée » et d'une table à part, `method_draft_archive`.
- Colonnes de cette table : C §7 prévoit un motif facultatif et les dates de création ; D SM-06 prévoit `origin` et aucun motif.
- Restauration quand la place est prise : C donne deux voies (version suivante, ou copie sous une clé neuve), D une seule (version mineure suivante).
- Retour arrière technique : E E03 [O] veut qu'il « reste un effacement », alors que C et D le suppriment (createDraft avec définition).
- E E12 [O] dit encore que le brouillon archivé « garde sa place clé@version », ce que la table rend faux. La phrase « restauré sous une autre version si la sienne est prise » manque dans E12 (note de C → E non appliquée).
- E §2.3 et §11.1 parlent encore d'une question « Archiver » de B, qui a été retirée.
- Exemple de E §2.6 et E12 : le brouillon 2.3 est archivé, et « Nouvelle version » propose pourtant 2.3. La restauration tomberait en collision ; il faut changer l'exemple ou montrer ce cas.
- [IMPORTANT] Règles qui lisent un point de validation.
- C (§5.4, §5.7) et D (SM-17, SM-19) interdisent seulement qu'un effet vise un point lu par une condition.
- E E08 interdit à toute règle qui lit un point de viser un point, quel qu'il soit.
- Conséquence : le modèle « Si le point P est refusé, alors P' est ajouté » est valide pour C (note de C → E : « reste valide ») et interdit par E. La note de E → C demandait l'inverse ; elle n'est pas appliquée non plus.
- E08 ne retire pas non plus « devient obligatoire / facultatif » pour un point (C §5.4 : include et exclude seulement).
C'est une sémantique figée par le format (C §4.1) : elle est à fixer avant SM-08.
- [IMPORTANT] « Livrable obligatoire sans étape » ou « jamais vérifié » a trois définitions.
- C §12 : l'étape ou le point n'existe pas, OU le point est « pour information », OU le type n'a pas d'état de catégorie done.
- D SM-19 : l'étape ou le point n'existe pas, plus un bloquant distinct pour un « type sans flux d'états ».
- E E09 : l'étape n'existe pas, plus une « sorte sans ⟦statuts⟧ ».
Deux cas ne sont bloquants que dans C : un document obligatoire rattaché à un point « pour information », et un type qui a un flux mais aucun état « done ». La note de C → D (SM-19) n'est appliquée qu'en partie.
- [IMPORTANT] Sens de « fourni ».
- C §4.4 tranche qu'un élément annulé ne fournit pas.
- E §11.3 (b) laisse ce choix au propriétaire. [V lu] Les prérequis de builtin.phases acceptent « validés ou abandonnés » (`phases-1.3.0.ts:272`, `:283`). E §11.3 (c) pose aussi le cas d'un élément archivé au tableau.
- La question « Validations » de C ne couvre ni l'un ni l'autre (note de E → C non appliquée). Elle écrit en plus « à l'état « Terminé » de son avancement », alors que « Terminé » et « Avancement » sont deux mots en collision (C §21, E §8).
- E E06 écrit « ⟦statut⟧ final », qui inclut l'état annulé, au lieu de « catégorie fait ».
- [IMPORTANT] La question sur le mot de la carte n'a ni le même nom ni les mêmes options d'un document à l'autre.
- Nom de la question : B « Mot carte ». D §7 n° 8 « Mot de l'avancement » (19 signes, plus que 12, et le mot est lui-même en collision). E (§2.3, §2.3.1, H-E1, §9, §11.1) et D (SM-05, SM-27) disent « Mot Étape ».
- Option « Avancement » : E §8 affirme qu'elle « n'était pas parmi les options posées », ce qui est faux depuis que B l'a ajoutée en option 3. D §3.5 (« le parcours E l'emploie, H-E1 : à reporter ») est périmé.
- Option retirée par B (contraire à la mission §4) mais encore citée par E : §2.3 (« l'option 2 garderait « Phase » »), §2.3.1 (colonne « Garder Phases / Étapes », sans colonne « Avancement ») et §9 point 6 (sélecteur « statu quo »).
- L'option « État » n'est pas confrontée à « État de la version » (H-E30, option 1 de B).
- [IMPORTANT] Bouton de publication (H-E19 / H-P17).
- D SM-07 le renomme « Publier la version ‹v› malgré ‹n› point(s) à vérifier ». Ce texte contient « (s) », que E §2.2 interdit, et il casserait le nom que visent 15 e2e (E, annexe C).
- E E11 garde « Publier définitivement la version ‹v› » ([V lu] `DraftEditor.tsx:166`) et ajoute une phrase au-dessus du bouton. La note de C → E (bouton « malgré n points ») n'est pas appliquée.
Un seul texte est à fixer avant SM-07.
- [IMPORTANT] « Rétablir l'étape … de la version 1.0 » : C §4.7 dit « Reporté ». D §2.2 le dit « Rattaché à SM-05 », avec un critère d'acceptation (SM-05, critère 3). E (E05 [O] et §11.4 « absents ») est périmé.
- [IMPORTANT] « Au moins X » : C (§5.3, H-A13) a choisi l'opérateur `at_least`. D ne l'a pas repris : SM-11 (« mécanisme choisi par la cible »), SM-17 et SM-19 (« si la cible garde la traduction en `in` »). Note de C → D non appliquée.
- [IMPORTANT] Consommateurs du schéma v1. C §4.2 liste `projectfile/verify.ts:344`, `studio/packs.ts:187`, `core/studio/pack.ts`, `packs/insert.ts:28` et `guided.ts`. Les « Fichiers » de D SM-08 ne les attribuent pas, alors que son critère 14 (« aucun appel hors du lecteur ») et la lecture v2 d'un .posprojet les touchent. [V exécuté, grep] Appels relevés : `validateMethodDefinition` en verify.ts:344, studio/packs.ts:187, core/studio/pack.ts:114, packs/insert.ts:28 ; `METHOD_FORMAT_VERSION` en guided.ts:636. Risque de HORS_ATTRIBUTION au moment C.
- [IMPORTANT] Question « Départ » (D).
- Attribution : elle attribue au propriétaire (« Votre décision du 3 novembre dit que le travail ne part qu'après… ») une phrase qui est dans la partie « [Lancé par ORCH] » de D-133 ([V lu] `DECISIONS.md:141`). C'est un choix d'ORCH. Même glissement dans la question de C sur la méthode DSI (« votre rappel du 3 novembre ») : ce rappel de CLAUDE.md est écrit par ORCH dans D-133.
- Elle dit « Rien de cela ne fixe la forme d'enregistrement ». Or SM-06, qui en fait partie, ajoute la migration à sens unique core.0014 : un espace mis à jour ne se rouvre plus avec la version précédente (B §2.4).
- Elle dit « Les mots affichés ne changent pas ». Or SM-06 remplace « Déprécier » par « Archiver ».
- Montant : « 210 à 350 $ », alors que §1 point 5 et §5.3 disent 212 à 348 $ ([V calculé] 212 à 348).
- [IMPORTANT] Droits.
- C (§11 « [O] Lecture de RC-2 à confirmer par ORCH », et §23.2) garde un point ouvert que B (H4), D (§7) et E (§2.4, §11.1) ont fermé. Note de B → C non appliquée.
- C cite RC-2 à RECADRAGE:16. [V lu] RC-2 est à la ligne 15 ; la ligne 16 est RC-3.
- E §11.4 rattache « Publier… absent sans droit » à SM-07, mais D SM-07 ne le contient pas. Note de E → D non appliquée.
- [IMPORTANT] D-60 (14).
- C §11 ne cite ni `domain/phases.ts:60`, ni la corbeille dans projectCount, ni la garantie `access/service.ts:155`. Note de B → C partielle.
- La phrase vue par un compte à lecture partielle est rédigée trois fois différemment. C §11 : « vérification incomplète : éléments non visibles ». D H-P16 : « Vérification incomplète : votre compte ne lit pas tous les éléments concernés. ». E E14 : « état selon les éléments que vous pouvez lire » et « rien de visible pour vous ».
- D SM-03 ne cite pas les affichages ExtensionsPage.tsx:182, MethodViewer.tsx:267 et StudioPage.tsx:115. Note de B → D non appliquée.
- [IMPORTANT] Maquette SM-00c.
- D SM-00c : « 17 écrans », fichier `docs/studio/maquette/index.html`, critères limités au §60.
- E §9 : 18 écrans (dont E18), fichier `parcours.html`. Il demande en plus les 20 étapes du §39, deux comptes (dont un en lecture seule), un sélecteur du mot de la carte, les deux variantes du Test A et une relecture.
- La note de E → D n'est appliquée qu'en partie. D n'écrit pas non plus « étape E PARTIELLE » dans STUDIO_DEVELOPMENT_STATUS.
- [MINEUR] Bornes : E (E03 page 3 « en cours de recalcul… 10 fois le jeu demanderait 300 », et §11.5) est périmé, car C §4.8 fixe 100 étapes avec un multiplicateur de 3. D §3.6 cite « cent étapes au plus (E03, page 3) », que E ne contient pas.
- [MINEUR] Collisions de vocabulaire.
- C §21 n'a pas de ligne « Avancement », pourtant demandée par B, D et E.
- B (§1 point 8 et §14, « neuf collisions ») n'a ni « Restaurer » ni « Terminé / fourni ». Note de E → B non appliquée.
- Étape d'exemple renommée : C §21 dit « Réception », E H-E28 dit « Bilan ».
- La question « Migration » de B prend « Clôture » comme nom d'étape d'exemple, contre C §21 et E H-E28.
- [MINEUR] Marques périmées.
- D §10 (« compte à refaire dans le cahier (à reporter) ») et D §3.6 (« fixé une seule fois dans la cible (à reporter) ») : c'est déjà fait. D §7 n° 1 dit encore « à corriger (notes) ».
- E §11.1 range « Livraison » parmi les questions déjà posées, alors que D la reporte au moment A de SM-25.
- Plusieurs lignes de E §11.4 marquées « absent du plan » sont désormais dans D (SM-20, SM-21 E18, SM-27, SM-00c).
- [MINEUR] Comptes.
- E §2.3.1 compte « 37 » fichiers dans features/projects, D SM-27 en compte 36 ; [V exécuté, grep] le bon nombre est 36.
- B (§10, §12) dit « au moins 24 e2e », alors que E (annexe C) et D (§3.2) en relèvent 31.
- C §17 dit la licence de zustand non lue, alors que `studio-phase0/comp/lic/zustand.txt` (MIT) existe [V lu].
- [MINEUR] Textes et actions sans lot.
- « Retour aux méthodes » (E H-E11).
- « Page ‹n› sur ‹m› » à la création d'un projet : E H-E3 tranche, D SM-27 laisse « selon l'inventaire ».
- Extension de « Dupliquer » aux règles : E → SM-17, absente de D.
- « Pour information » refusé à l'écran en fin d'étape : E → SM-10, absent de D SM-10, qui n'a que le contrôle de SM-08.
- Actions sur une version précise et noms versionnés (21 e2e, H-E29) : SM-09 ne les couvre qu'en partie.
- [MINEUR] Message de version future.
- C §4.2 l'écrit avec une apostrophe droite (« l'importer »), alors que E §2.2 exige `’` au signe près.
- E E17 ajoute « Rien n’a été modifié dans votre espace. » à chaque refus ; C §4.2 et D SM-08 (critère 4) ne l'ont pas.

## Exigences non couvertes

- §59 E, §61 : la maquette n'est pas produite (E §9) ; l'étape E est PARTIELLE. Le contrôle de cohérence du §59 ne peut donc porter que sur B, C, D et le cahier E. SM-00c doit produire la maquette, puis ce contrôle doit être refait avant SM-05 et SM-08.
- §8, §9, §53 : les preuves des études n'existent pas sous forme de fichiers. [V exécuté, ls] Le dossier `studio-phase0` ne contient ni les neuf rapports d'inventaire ni l'étude UX. On n'y trouve que les sondes, les bancs (perf, robust2), `comp/lic` (15 licences) et `comp/audit` (paquets candidats). Les quatre documents eux-mêmes ne sont pas dans le dépôt : `docs/studio/` ne contient que MISSION_STUDIO.md. SM-00a prévoit de « ranger » des fichiers qui n'existent pas. Il faut les extraire des sorties du workflow avant la fin de la session, sinon ils sont perdus. Aucune fiche par solution (§8) ni par composant (§9 : URL, version, obligations de redistribution) n'existe. Les pages UX n'ont jamais été chargées ([W]), et aucun lot ne complète l'étude.
- §6.3, §28, §46 : les vulnérabilités connues des dépendances ne sont pas relevées en Phase 0 (B §7 [O]) ; elles sont renvoyées au seul SM-25, en fin de chantier. Electron 44.7.0 est en retard sur les correctifs 44.10.1 de sa branche (B §7). Aucun lot ni aucune décision ne traite ce retard (note de B → D non appliquée).
- §38, §41, §58 n° 21, §19 (dernière phrase), §1 (« méthode de référence fournie ») : tout est bloqué par la source DSI. La parité des 19 versions fournies remplace provisoirement la non-régression. La méthode proposée par défaut reste builtin.simple (H-P13).
- §5 point 2, §43, §44 : on ne sait pas quelle version est réellement installée chez le propriétaire [O] (D SM-00b, §11). C'est la base de la mise à jour et du retour arrière. C'est un fait à lui demander en une ligne, en dehors des 8 questions de décision.
- §25 (« ne jamais perdre ») : STU-5 b reste sans lot. Après le passage d'un projet vers une copie de sa méthode, ses modèles documentaires ne servent plus (B §5, §7). C §9.5 [P] confie le sujet au module Documents, D SM-13b le dit « à cadrer » : aucun lot ni critère d'acceptation.
- §51, §52 : STUDIO_DEVELOPMENT_STATUS.md et STUDIO_ARCHITECTURE.md n'existent pas encore (prévus par SM-00a). Tant qu'ils manquent, une nouvelle session ne peut pas reprendre le chantier.
- §50 : des changements de comportement sont appliqués sans question. Ils sont réversibles, mais il faut les annoncer au propriétaire avec les questions :
- un brouillon abandonné est archivé (lecture d'ORCH de D-64 (1)) ;
- une méthode vide devient bloquante ;
- « Créer le projet » est déplacé et la création se fait en une seule fois ;
- la confirmation des alertes passe dans le bouton de publication ;
- le contrôle des présences devient une option ;
- projectCount ne compte plus la corbeille ;
- `closure.deciderRole` est lu ;
- l'écart au §7 (« 1 à N étapes ») est gardé : une méthode peut avoir 0 étape.
- §31, §32 : l'état actuel de l'accessibilité et de l'usage sur petit écran n'est pas inventorié (B §3, §14 [O]). Le premier contrôle n'a lieu qu'en SM-22 (vague 12) : les défauts seront découverts tard.
- §59 (« vérifier que ces quatre éléments sont cohérents ») : non atteint. Trois incohérences bloquantes et une quinzaine d'importantes restent à résoudre avant SM-05 et SM-08.

## Verdicts des relectures adversariales

- verite-code: Sur le code existant, les quatre documents sont en grande partie exacts. J'ai vérifié à la tête eecede93 : les nombres de fichiers et de lignes du Studio, les déclencheurs, les migrations non figées (meetings.0004, meetings.0005 et recordings.0010, contrôle exécuté sur les 104 migrations), `projectCount`, le `detail` des prérequis, `valueOf`, `phases: []`, l'absence de gestionnaire de fermeture et de journal technique, les 26 e2e du Studio (dont 25 lancés et réussis, journal relu) et les 19 méthodes fournies (aucune alerte `warning`, essai exécuté). J'ai rejoué P1 à P5 et M1 à M4 hors du dépôt : M1 donne bien 2027-03-01 → null, et P1 se confirme.

Plusieurs points restent faux, sous-estimés ou incohérents entre eux :
- **Défaut P1 sous-estimé.** P1 n'est qu'un cas d'un défaut plus large. Deux autres impasses de clôture sont prouvées par exécution : une phase ajoutée à la fin quand toutes les phases sont passées, et un simple réordonnancement des phases.
- **Questions au propriétaire trompeuses.** Q-ARC-4 promet le contraire du code pour le préfixe `pret.`. Q-PLAN-2 attribue les « jours calendaires » au propriétaire (R-11), ce qui est faux. Q-ARC-1 dit « déjà la règle » sans le prouver. La question « Étape » omet que « Statut » est déjà employé.
- **Contradictions internes.** Les bornes de §4.8 contredisent l'exigence « 10 fois le jeu du §33 ». Le plan contient des erreurs de calcul (28 lots et non 26, deux totaux différents, chemin critique à 294–480 $ et non 340–485 $). Des lots dits parallèles partagent `DraftEditor.tsx`.
- **Justification de performance fausse.** Elle est contredite par les mesures de l'inventaire lui-même.
- **Étape E non livrée.** Elle exige une « maquette fonctionnelle » ; STUDIO_PARCOURS.md n'est qu'un cahier, et son Test A compte 9 actions là où il en faut 10.

Lecture seule respectée : `git status --porcelain` est identique avant et après (deux fiches non suivies, déjà présentes). Mes sondes sont dans /tmp/claude-0/-home-user-project-os-desktop/e9dd576e-a829-543a-98e2-9dc0c5d3b861/scratchpad/studio-phase0/relecture/. (28 problèmes)
- couverture-coherence: Relecture adversariale de la couverture (§1 à §63) et de la cohérence des quatre documents. Dépôt laissé en lecture seule : tête eecede93, `git status` identique avant et après (seules les deux fiches non suivies CAL et F3D, déjà présentes), aucun fichier écrit, aucun essai lancé. J'ai lu en entier docs/studio/MISSION_STUDIO.md et relu dans le code les points cités ci-dessous (method.ts, DraftEditor.tsx, NewProjectWizard.tsx, check-boundaries.mjs, documents/migrations.ts et service.ts, core/phases.ts, portfolio/service.ts, fiche CAL, RECADRAGE, REVUE). Les comptages viennent de grep.

Le rattachement de surface est complet : les 30 livrables du §58 (PLAN §8) et les 20 étapes du §39 (PLAN §9, PARCOURS §3.2) ont chacun une ligne. En dessous, plusieurs rattachements ne tiennent pas :
- l'étape 16 du §39 (comparer les deux projets) n'a aucun lot ;
- la maquette du §59 E n'est ni produite ni planifiée ;
- la couleur et les conditions d'entrée d'une étape (§7) n'ont aucun lot ;
- le modèle documentaire et la catégorie d'un livrable (§7) n'ont ni lot ni critère ;
- le Test A (§48) est mal compté, et son seuil (≤ 10) est plus faible que celui de la mission (moins d'une dizaine).

Deux défauts sont bloquants :
- les bornes de TARGET §4.8 refusent le jeu « ×10 » que la même section, et le critère 3 de SM-01, exigent d'accepter ;
- l'identifiant universel et la filiation sont des champs v2, ce qui rend fausse la prémisse de la question Format (Q-ARC-1). Or cette question commande 17 lots.

Autres contradictions entre documents :
- « Étape » : le plan affirme qu'il tient dans une seule constante (faux : 147 fichiers source) ; le parcours applique déjà un mot, « L'avancement », qui ne figure pas parmi les options posées au propriétaire.
- « Archiver » : la question est posée comme un arbitrage, mais le plan l'applique sans réponse.
- Droits : REV-ST-2 contredit RC-2, les quatre documents le signalent, et aucun ne pose la question.
- Durées : la cible dit « pas ici », le plan et la fiche CAL disent « au Studio ».
- Création atomique du projet (SM-13) : elle passe la frontière du module des réunions.
- Nom de la clé `category` : il est interdit par la garde de SM-01, alors que chaque état en a besoin.
- Lecture qui écrit (SM-03) : la cible et le plan ne citent pas les mêmes points d'écriture, et un lecteur direct de `project_phases` est oublié.
- Format : le parcours ajoute un champ au format alors qu'il déclare n'y toucher en rien.
- Plusieurs écarts entre cible et plan : enregistrement automatique, nom de fichier au Journal, `archived_by`, réglage de la méthode par défaut.

Le tout donne 2 bloquants, 19 importants et 14 mineurs. (36 problèmes)
- regles-proprietaire: Les quatre documents ne peuvent pas partir en l'état. Toutes mes vérifications ont été faites en lecture seule sur eecede93, sans rien écrire dans le dépôt.

**Ce qui tient.** Je n'ai trouvé aucune réintroduction d'Expression_Besoin. Rien ne crée de dépendance obligatoire à un réseau, un cloud ou une IA. Aucune fonction n'est supprimée franchement (§49). La méthode DSI y est bien une donnée, et le propriétaire valide l'oracle.

**Ce qui bloque l'envoi.**
1. Il y a trop de questions : 10 distinctes, plus la question d'une ligne sur le départ de la vague 1, pour un plafond de 8. Elles contiennent un doublon et trois questions DSI qui se recoupent. Deux d'entre elles, « Archiver » et « Mot Étape », sont déjà tranchées en grande partie par la mission (§4, §16, §23) et par D-64 (1).
2. La question « Méthode DSI » décrit faussement l'option recommandée, et elle propose une option (« installée d'office ») contraire à D-133 et à CLAUDE.md.

**Ce qui est important.**
- **Attributions erronées.** Des propositions d'ORCH sont présentées comme validées par le propriétaire : le glossaire A1, la phrase « étapes de la méthode » de D-64 (3), et le point A7.
- **Réponses appliquées avant d'être reçues.** La question « Archiver » est posée en B, mais C et D appliquent déjà la réponse sans l'attendre.
- **Règles métier tranchées sans le propriétaire.** Elles sont même contradictoires : un document obligatoire dans une étape sans point de validation, la règle de contradiction, et la définition de « fourni ». Le moteur les recalcule à chaque lecture, donc toute correction future changerait en silence les projets déjà sur une version publiée (§23).
- **Effet rétroactif sur le relais.** SM-01 refuserait des fichiers de projet déjà échangés, ce qui bloquerait « Reprendre » (D-61).
- **Collision avec le Kanban.** Le mot « terminé » utilisé pour un document fourni se confond avec la case « Terminé » du Kanban (D-66). Les règles automatiques ne jouent que sur les cartes sans étapes, et peuvent cocher cette case.
- **Boutons grisés.** Le cahier E01 affiche des boutons grisés « réservé aux administrateurs », contre REV-ST-3 (b).
- **Nouveau mot, nouvelle collision.** « L’avancement » est déjà le nom de l'indicateur du tableau de bord.
- **Question « Durées » orientée** contre l'option qui suit D-132 (2).
- **Compte « 1 sur 3 fournis ».** Il n'est pas soumis à D-60 (14).

**Mineurs.** Viennent ensuite des collisions de vocabulaire, des exemples tirés de la DSI, le seuil du Test A assoupli, l'adoption de bibliothèques présentée comme un choix fait, et quelques renvois cassés. (27 problèmes)
- faisabilite-decoupage: Faisabilité et découpage RÉFUTÉS en l'état : le plan (STUDIO_IMPLEMENTATION_PLAN.md) ne peut pas partir tel quel. Il y a cinq problèmes bloquants.
(1) Le parallélisme des vagues 1 et 4 enfreint la file « une tranche à la fois » du registre sur core/** (REGISTRE_RESPONSABILITES.md:940). Les files UC08, SD et AP encore ouvertes sur access/service.ts (:932) et DraftEditor.tsx (:942) sont ignorées.
(2) SM-03 ignore un travail non intégré qui vise le même but dans le même fichier : uc08-LST, +403 lignes sur access/service.ts, branche claude/chantier-uc08-visibilite.
(3) La colonne `milestone_decisions.point_id` de SM-10 ferait juger « hostile » tout fichier .posprojet d'un projet qui a une décision de point (projectfile/verify.ts:55, :194-197).
(4) SM-08 omet des consommateurs du schéma v1 strict. Les blocs risques et finance revalident toute la définition en v1 (risks/config.ts:114, finance/config.ts:132). S'y ajoutent les copies L5-3, la constante METHOD_FORMAT_VERSION et les extensions. Une méthode v2 qui a un bloc risques ou finance deviendrait impubliable.
(5) Le contrat v2 est figé avant des réponses qui, selon leur propre texte, fixent le format : Q-ARC-2, « Rétroactif », « Migration », « Durées ».

Problèmes importants :
- Le changement de sens de « Étape » n'a aucun lot. H-P4 (« une seule constante ») est faux : le mot figure dans 70 fichiers d'interface, 46 fichiers du noyau et 129 fichiers d'essais.
- SM-06 (« Archiver » un brouillon au lieu de l'effacer) casse trois choses : le retour arrière de l'assistant, l'import d'une version dont un brouillon archivé occupe la place, et la reprise d'un .posprojet (verify.ts:315 dit « supprimez-la », ce qui ne sera plus possible).
- Les e2e touchés ne sont attribués à aucun lot : 9 fichiers e2e du Studio cliquent des onglets, alors que SM-05 promet « les 15 e2e restent verts ».
- L'essai des migrations figées ne contrôle pas que la liste est complète.
- Le retour arrière par `git revert` contredit la règle 11 pour les lots qui portent une migration.
- La « version précédente » n'est pas établie : 0.9.0 n'a jamais eu d'installateur (DELIVERY_PLAN.md:161).
- Il n'y a pas de procédure d'écarts expliqués pour la parité.
- Plusieurs inventaires ne sont prévus dans aucun lot : recovery-fields, f3b-garde-inventaire.
- SM-13 promet une transaction unique, mais elle traverse le module réunions, ce que les frontières entre modules interdisent.
- La définition stockée et le modèle interprété sont confondus : parseDefinition sert à la fois l'API et le moteur.
- F3D, absent du registre, est sur le chemin critique.
- Le risque de format DSI est découvert trop tard (SM-24, vague 9).
- Les sondes de la Phase 0 ne sont pas conservées.

Le reste tient :
- Sondes exécutées : les 19 méthodes fournies ne donnent aucune alerte « warning » à la simulation. Les durcissements de SM-01 ne les rendraient donc pas impubliables, et builtin.blank n'est pas vide.
- `.posprojet` lit le schéma dynamiquement : les nouvelles colonnes voyagent sans liste codée en dur.
- L'identifiant « SM-NN » n'est pas pris pour un chantier d'une lettre (overlaps-lib.mjs:89-96).
- Les chiffres de volume sont exacts.

Exécuté en lecture seule :
- `check-overlaps --statique` → « aucun chevauchement trouvé » sur la tête eecede93.
- Simulation en mémoire de la clôture de STU → deux constats RESPONSABLE_CLOS.
- Sonde vitest des 19 méthodes, hors dépôt (/tmp/claude-0/-home-user-project-os-desktop/e9dd576e-a829-543a-98e2-9dc0c5d3b861/scratchpad/studio-phase0/revue-faisab/).
- `git status --porcelain` identique avant et après : 2 fiches non suivies, déjà présentes. (26 problèmes)

## Questions proposées (non posées : à revoir à la mise en cohérence)

### Format

Les nouvelles fonctions du Studio (documents nommés, réunions attendues, plusieurs validations dans une étape, criticité du projet, règles « Si… alors… ») demandent une nouvelle forme d'enregistrement des méthodes. Exemple : Marie, sur un PC à jour, crée une méthode où l'analyse de risques devient obligatoire pour un projet critique, puis vous envoie un projet qui l'utilise. Votre PC a une version plus ancienne de Project OS. Que doit-il faire ?

*Pourquoi* : C'est la forme d'enregistrement de toutes les méthodes. Elle est figée dans chaque version publiée et voyage pendant des années dans les fichiers de projet et de méthode : le choix est difficile à défaire. Sans réponse, le lot du nouveau format ne peut pas partir, ni les lots qui en dépendent.

- **Refuser clairement et demander la mise à jour (Recommandé)** — Votre PC affiche : « Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. » Rien n'est abîmé. Une méthode qui n'emploie aucune nouvelle fonction garde l'ancienne forme et reste lisible partout. Une sauvegarde ou un espace copié vers un PC plus ancien est refusé en entier. Limite : un PC resté sur la version actuelle refuse avec son propre message. Coût : un contrôle et deux essais, compris dans le lot du nouveau format (55 à 85 $ en tout) [H].
- **Ouvrir en ignorant ce qu'il ne comprend pas** — Votre PC ouvre le projet mais ne voit pas que l'analyse de risques est obligatoire : la validation passe sans prévenir personne. C'est plus souple, mais des obligations disparaissent sans bruit sur les anciens PC. Il faut aussi assouplir les contrôles actuels, qui refusent toute information inconnue : environ 10 à 20 $ de plus [H].

### Validations

Votre mission prévoit qu'un point de validation soit « pour information », « obligatoire » ou « bloquant ». Exemple : à la fin de l'étape « Réalisation », il y a la « Revue du budget » et la « Recette prononcée ». Quelle différence faites-vous entre « obligatoire » et « bloquant » ?

*Pourquoi* : C'est une règle métier que la mission nomme sans la définir. Elle est enregistrée avec chaque version publiée, et le moteur la relit à chaque ouverture d'un projet : après la livraison, elle ne pourra plus changer pour ces versions. Si vous voulez changer l'une des règles de la première option, dites-le. Par exemple, la méthode « par phases » fournie accepte aujourd'hui « validés ou abandonnés » : vous pouvez vouloir qu'un élément annulé compte. Sans réponse, le lot du nouveau format ne peut pas partir.

- **Obligatoire : il faut décider. Bloquant : tout doit être prêt (Recommandé)** — La « Revue du budget » (obligatoire) doit recevoir une décision avant le passage à l'étape suivante. Un document manquant est alors signalé, sans bloquer. La « Recette prononcée » (bloquante) ne passe pas tant qu'un document demandé manque, sauf exception justifiée si vous l'avez permise. Les jalons actuels deviennent « bloquants » : rien ne change pour les projets existants.

Ce choix fixe aussi ces règles :
- un document compte comme fourni quand l'élément qui le porte atteint un état final de réussite (par exemple « Validé ») ;
- un élément annulé ne compte pas ;
- cocher « Terminé » sur une carte du tableau Kanban, ou l'archiver, ne compte jamais ;
- un document obligatoire dans une étape sans point de validation est rappelé, sans bloquer ;
- une question rendue obligatoire par une règle est demandée au point suivant, sans empêcher d'enregistrer la fiche ;
- si deux règles se contredisent, « obligatoire » l'emporte et l'écran le dit.

Coût : dans le lot des points de validation (35 à 55 $) [H].
- **Les deux mots veulent dire la même chose** — Il n'y a que deux niveaux : « pour information » (n'arrête rien) ou « bloquant ». C'est plus simple, mais on ne peut pas exiger une décision sans exiger aussi que tout soit prêt. Les autres règles de la première option s'appliquent. Coût : environ 5 $ de moins [H].
- **Obligatoire : bloquant sans exception possible** — « Obligatoire » n'admet jamais d'exception justifiée ; « bloquant » l'admet toujours. Le réglage « exception permise » disparaît. C'est plus rigide pour la personne qui conçoit la méthode. Les autres règles de la première option s'appliquent. Même coût [H].

### Migration

Quand un projet passe volontairement à une nouvelle version de sa méthode, une grande étape peut se retrouver hors de son chemin. Exemple : le projet A est en « Réalisation », et la version 2 ajoute « Étude » avant « Réalisation ». Le même cas se produit quand la version déplace une étape pas encore faite avant l'étape en cours, ou ajoute « Bilan » à la fin d'un projet dont toutes les étapes sont passées. Aujourd'hui, rien n'est signalé, l'étape reste « à venir » pour toujours, et le projet ne peut plus être clôturé que par une exception justifiée, ou plus du tout si la méthode n'en permet pas. Que doit devenir cette étape ?

*Pourquoi* : C'est un changement de comportement métier, et le comportement actuel peut rendre un projet impossible à clôturer : c'est vérifié par des essais sur trois cas. Le choix crée, ou non, un nouvel état d'étape enregistré dans tous les projets, difficile à retirer ensuite. En attendant votre réponse, une protection provisoire refuse ces migrations quand la clôture n'admet pas d'exception. C'est la seule question posée sur ce sujet.

- **Prévenir, puis noter l'étape « sans objet » (Recommandé)** — Avant d'accepter, la personne lit « 1 étape ajoutée avant l'étape en cours : Étude ». Après la migration, « Étude » apparaît « sans objet pour ce projet », avec la date et le nom de la personne, sans fausse validation. Le projet continue et pourra être clôturé normalement. Une étape déjà validée et placée après l'étape en cours reste validée : aujourd'hui, elle serait rouverte. Rien n'est perdu. Coût : un nouvel état d'étape enregistré dans les projets, environ 10 à 20 $ dans le lot de migration (35 à 55 $ en tout) [H].
- **Le projet doit faire cette étape** — Le projet entre dans « Étude », ou y revient, et doit la valider avant de reprendre. Tout ce qui est fait reste. C'est plus strict, mais un projet presque fini peut devoir revenir en arrière et repasser des validations. Environ 10 à 20 $ [H].
- **Refuser cette migration** — Le projet reste sur sa version tant que la nouvelle version change son chemin de cette façon. Il n'y a aucun risque ni aucun état nouveau, mais ces projets ne profitent jamais de la nouvelle version. C'est le moins cher : environ 5 $ de plus que la protection déjà prévue [H].

### Rétroactif

Une règle « Si… alors… » peut rendre un document obligatoire après coup. Exemple : le projet passe de « Standard » à « Critique » alors que l'étape « Étude », où l'analyse de risques est demandée pour les projets critiques, est déjà validée. Que doit faire Project OS ?

*Pourquoi* : C'est une règle métier non décidée. Elle fixe comment les règles « Si… alors… » agissent sur les étapes déjà passées, et elle est enregistrée avec la nouvelle forme des méthodes. Votre mission demande de ne jamais perdre les décisions ni l'historique. Sans réponse, l'affichage des obligations dans le lot des règles attend.

- **Ne pas toucher au passé, le rappeler au point suivant (Recommandé)** — La validation de l'Étude reste telle quelle, avec ce qui avait été vérifié ce jour-là. L'analyse de risques apparaît « manquante, devenue obligatoire le 12 mars » et s'ajoute aux vérifications du prochain point de validation. Ce point ne passe qu'avec elle, ou par une exception justifiée si elle est permise. Coût : retrouver la date dans l'historique du projet, environ 10 à 20 $ [H].
- **Le signaler seulement** — Un message reste visible sur le projet, sans jamais rien bloquer. C'est plus souple, mais l'obligation peut être oubliée jusqu'à la clôture. Environ 5 à 10 $ [H].
- **Rouvrir l'étape déjà validée** — Le projet revient à l'Étude. C'est contraire au principe actuel : une décision enregistrée n'est jamais modifiée ni annulée. Il faudrait revoir ce principe : c'est un travail important, plusieurs dizaines de dollars [H].

### Méthode DSI

Votre mission veut que la méthode DSI devienne une méthode parmi d'autres, fournie avec Project OS et reprise à l'identique. Project OS ne la contient pas, et aucune source officielle n'est désignée : il n'existe qu'un brouillon de pack « réunions de projet », jamais validé. D'où doit venir cette méthode, et sous quelle forme Project OS doit-il la fournir ?

*Pourquoi* : C'est une règle métier. Sans source désignée par vous, toute méthode DSI serait une reconstruction approximative, ce que votre mission interdit. La forme choisie fixe comment ses projets voyagent entre PC et comment elle évolue : c'est difficile à défaire. Une méthode installée d'office dans chaque espace n'est pas proposée, car les consignes du projet veulent la méthodologie Exempleville en pack facultatif. L'ancienne archive FPD n'est pas proposée non plus : elle contient un mot de passe administrateur par défaut, et on n'en tire pas de règles sans votre désignation expresse.

- **Vos documents officiels, en fichier de méthode (Recommandé)** — Vous fournissez les documents officiels : étapes, validations, documents obligatoires selon la criticité, réunions et modèles. La méthode devient un fichier livré à côté de Project OS, qu'on ajoute à l'espace quand on le souhaite. Elle reste facultative et reçoit de nouvelles versions sans mise à jour du logiciel. Ses projets passent d'un PC à l'autre sans difficulté. Rien n'est inventé, et l'essai « mêmes résultats qu'avant » devient possible. Coût : 34 à 68 $ [H], plus votre temps de relecture des exemples de référence.
- **La compétence « methodo-projet », relue règle par règle** — Votre environnement contient une compétence « methodo-projet » (« méthodologie projet IT en 10 phases de la DSI »). Personne ne l'a lue pour le Studio. Si vous la désignez, elle est lue comme un document, jamais exécutée. Chaque étape, validation, document et réunion qui en est tiré vous est soumis un par un. Le livrable « Expression du besoin », retiré, ne revient pas. Même forme et même coût que l'option 1 [H], avec davantage de relectures pour vous.
- **Vos documents, mais intégrée au logiciel** — La source est la même que dans l'option 1, mais la méthode rejoint les huit « Méthodes prêtes à l'emploi », dans le logiciel lui-même. Toute correction demande alors une nouvelle version de Project OS. On peut la copier, mais pas lui donner une nouvelle version. Un projet qui l'utilise est refusé par un PC dont le logiciel n'a pas exactement la même. Même coût [H].
- **Reporter la méthode DSI** — Le Studio est construit pour n'importe quelle méthode et n'attend pas. La reprise de la méthode DSI et l'essai « mêmes résultats qu'avant » restent en attente. La méthode proposée par défaut reste la « Méthode simple ». Aucun coût maintenant : les 34 à 68 $ sont reportés [H].

### Durées

Dans une méthode, la durée prévue d'une étape (par exemple « Étude : 20 jours ») sert à proposer une date de fin d'étape. Doit-elle compter les jours de travail ou les jours du calendrier ? Le même choix décide si l'on ajoute aux formules des calculs « en jours de travail », par exemple « date de début + 10 jours de travail ». Exemple : une étape « Étude : 20 jours » commence le lundi 2 novembre. En jours du calendrier, la date proposée est le dimanche 22 novembre. En jours de travail, elle tombe fin novembre.

*Pourquoi* : Aujourd'hui, Project OS compte cette durée en jours du calendrier : c'est un choix technique fait pendant le développement, pas votre décision. Le 3 novembre, vous avez dit : « Partout dans le produit on compte que les jours de travail ». La date proposée n'est enregistrée que si quelqu'un l'accepte. Le calendrier (jours fériés, jours travaillés de chacun) est celui de la question déjà posée sur les jours de travail.

- **Jours de travail pour les nouvelles versions (Recommandé)** — Toute version de méthode publiée après la livraison compte en jours de travail, et les formules peuvent compter en jours de travail. Les versions déjà publiées gardent les jours du calendrier pour leurs dates proposées. C'est un écart partiel à votre phrase « partout », limité aux projets restés sur une ancienne version. Un projet qui change de version voit ses dates proposées recalculées, et l'écran le dit. Coût : 12 à 22 $ [H].
- **Tout en jours de travail** — Toutes les versions, anciennes comprises, proposent leurs dates en jours de travail. Seule la date proposée change : aucune date déjà fixée ne bouge. C'est conforme à la lettre de « partout ». En revanche, le sens d'une durée écrite dans une version déjà publiée change (20 jours deviennent 20 jours de travail) ; l'écran le dit une fois. Coût : 15 à 25 $ [H].
- **Choix dans chaque méthode** — La personne qui écrit la méthode choisit « jours de travail » ou « jours du calendrier ». C'est plus souple, mais c'est un réglage de plus à comprendre. Coût : 15 à 28 $ [H].
- **Garder les jours du calendrier** — Rien ne change, ni dans les durées ni dans les formules. Coût : 0 $. Mais cela contredit votre phrase « partout… les jours de travail ».

### Départ

Peut-on commencer la préparation et la correction des défauts du Studio avant d'avoir vos réponses aux autres questions ?

*Pourquoi* : Lors du lancement, la coordination s'est engagée à ne lancer aucun lot avant vos réponses aux questions structurantes. Elle ne lève pas cet engagement sans vous. Ce qui partirait ne fixe ni la forme des méthodes ni une règle de travail, mais ajoute une mise à jour de la base qu'on ne peut pas défaire. Les montants sont des estimations.

- **Commencer ce qui ne dépend d'aucune réponse (Recommandé)** — Environ 212 à 348 $ de travail peuvent partir tout de suite [H] :
- le suivi des chantiers ;
- le relevé de ce que donnent aujourd'hui les méthodes fournies ;
- la maquette cliquable ;
- la correction de trois défauts prouvés : une date prévue perdue quand on annule un changement de version, un projet impossible à clôturer après un changement de version, une méthode impossible à suivre qui peut être publiée ;
- le journal technique ;
- la frise des étapes ;
- « Archiver » à la place de « Déprécier », un brouillon abandonné devenant restaurable ;
- la galerie de méthodes.
Conséquence : ces lots mettent à jour la base, et un espace mis à jour ne se rouvre plus avec la version précédente de Project OS. La nouvelle forme des méthodes, les validations et les règles attendent vos réponses ; le mot des cartes ne change pas avant votre réponse.
- **Seulement la préparation** — Seul le travail sans code part : suivi des chantiers, relevé des méthodes actuelles, maquette cliquable. Environ 32 à 63 $ [H]. Les défauts prouvés restent plus longtemps dans le logiciel, alors que leur correction ne dépend d'aucune réponse.
- **Attendre toutes les réponses** — Rien ne part avant vos réponses. C'est le plus simple à suivre, mais tout le Studio prend du retard d'autant, défauts compris. 0 $ maintenant.

### Mot carte

Votre mission appelle « Étape » les grandes étapes d'un projet (Demande → Étude → Réalisation…). Aujourd'hui, l'écran appelle déjà « Étapes » autre chose : la suite des états d'une carte (À faire → En cours → Fait). Il faut un autre mot pour les états d'une carte. Lequel ?

*Pourquoi* : Le mot actuel « Étapes » pour les cartes a été proposé par la coordination : vous ne l'avez jamais relu. Il apparaît sur presque tous les écrans et dans des centaines de fichiers d'essai, et le changer deux fois coûterait deux fois. « Avancement », un temps envisagé, n'est pas proposé : c'est déjà le nom de l'indicateur du tableau de bord (le pourcentage du projet).

- **« Statut » (Recommandé)** — C'est déjà le mot de la fiche d'une carte : le volet « Statut », la ligne d'historique « Statut : À faire → En cours », la colonne « Statut » des listes. On l'étend aux autres textes, par exemple « déplacer une carte ne change jamais son statut ». « Statut » nomme aussi l'état d'une version de méthode (Brouillon, Publiée) et celui des versions d'un document : ces colonnes deviendraient « État de la version ». Aucune donnée ne change. Coût : un lot de textes à l'écran et d'essais, 25 à 45 $ [H].
- **« État »** — Même changement avec un autre mot. « État » sert déjà dans les réglages détaillés (« Catégorie d'état ») et à la migration (« États qui disparaissent »). Il faudrait alors un autre mot pour les colonnes des versions, par exemple « Situation de la version ». Même coût [H].

