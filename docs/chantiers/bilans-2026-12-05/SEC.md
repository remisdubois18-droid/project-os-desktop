> Bilan de reprise du 2026-12-05 (D-282), rédigé par un relecteur indépendant en lecture seule pour la coordination ; repères [V] vérifié, [H] hypothèse, [P] proposition. *(Orchestrateur, D-282.)*

# Bilan de reprise — chantier SEC « Fuites restantes des modules »

Lecture seule : rien modifié, rien poussé, ni vitest ni construction lancés. Les essais cités sont **lus, pas rejoués**.

**Écarts avec la consigne (vérifiés)**
- `/home/user/wt-i72` est sur `integ-d274c` (`dc9159bc3`), 18 commits devant `origin/main` (`c08da9a7e`). Ces 18 commits ne touchent aucun fichier de la zone SEC ; les constats ci-dessous valent donc pour `origin/main`.
- **`SEC-PORTFOLIO-CIBLES` n'existe pas** comme chantier (aucune occurrence dans `docs/`). Seul existe l'essai `tests/integration/sec-portfolio-cibles.test.ts`.
- **Aucune ligne de fonction du registre n'a SEC pour responsable.** Les intégrations sont notées « aucune ligne propre (fiche SEC) » (registre l. 1412 et 1429).
- La branche `origin/claude/chantier-sec-fuites-modules` (`9eb7f277b`, 2026-10-25) a 4 commits absents de main, **fiche seule, aucun code** : SEC-2b intégrée, D-SEC-11 faite, note d'arrêt.
- Aucune autre branche non intégrée ne porte de correctif de la zone : les commits trouvés par `git log --all` sont de l'ancienne lignée d'octobre, et les branches `equipe-droits-*` non intégrées (`g1b-1`, `s3a-1b`, `s3a-2a`, `1b-r1`) ne touchent que `access/**`, `core/access/**` et un écran.

## 1. Objectif d'origine

Paul ne lit pas le projet Alpha, ou n'en lit qu'un type d'éléments. Que peut-il quand même apercevoir d'Alpha par le portefeuille, les extensions et les imports : un titre, un nombre, l'existence d'un élément ?

## 2. Fait (sur `origin/main`)

| Point fermé | Essai qui le prouve |
|---|---|
| `portfolio.targets` : la limite, la position et `query` ne révèlent plus rien (décision de lecture avant la coupe, `portfolio/service.ts` l. 648-688) | `sec-portfolio-cibles.test.ts` |
| `portfolio.overview` : la « dernière activité » ne cite plus un élément non lu ; un refus ou un événement de module non lu n'en devient plus la dernière activité | `sec-portfolio-activite.test.ts`, `coord-d268-relance3-portefeuille.test.ts` |
| Décideur de lecture « à blanc » égal à la décision réelle, copie illisible comprise | `sec-portfolio-lectures.test.ts`, `sec-lectures-copie-illisible.test.ts` |
| Totaux du portefeuille et charge partagée sur les seuls projets vus et éléments lus (anciens T1, T2, T4b) | `sec2a-portefeuille-totaux.test.ts` |
| `extensions.activity` : cibles, écritures et message libre neutres pour une exécution qui a touché du non lu ; cas de l'invité | `sec-extensions-activite.test.ts`, `sec-extensions-reprise.test.ts`, `sec2e-invite.test.ts` |
| `extensions.panels` : un lien vers un élément non lu invalide le panneau | `sec-extensions-panneaux.test.ts` |
| `extensions.get` / `inspect` : la portée d'un accord ne nomme plus un projet non lu | `sec-extensions-accords.test.ts` |
| `imports.preview` / `execute` : plus d'oracle d'existence ; un compte partiel ne crée rien (SEC-1, SEC-3) | `sec-imports-oracle.test.ts`, `acces-fuites-imports-apercu.test.ts` |
| Import d'un dossier de documents (SEC-4, SEC-7) et son écran | `sec-imports-documents.test.ts`, `sec2b-ecran-import-*.test.ts`, e2e `sec2b-import-dossier.spec.ts` |
| Nom de projet dans l'aperçu d'import (SEC-9) | `sec2f-nom-projet-liste.test.ts` |
| Journal de l'espace filtré, événements sans projet à l'administrateur seul (SEC-5) | `sec2c-journal.test.ts`, e2e `sec2c-journal.spec.ts` |
| Extensions à code fermées sous Windows et macOS (SEC-6), règle de plateforme unique | `sec2d-extensions-code-*.test.ts`, `tests/unit/sec2g-plateforme-hote.test.ts` |
| Demande D-SEC-5 (`history.list`) : un événement n'est rendu que si le compte lit ce dont il parle ; un import exige la lecture de tout le projet (`access/service.ts` l. 2913-2962, 3128) | `acces-historique-lecture.test.ts`, `equipe-droits-1a-historique.test.ts`, `coord-d268-*historique*.test.ts` |
| Résumés `extensions.run_failed` et `permission_granted` dans l'historique : événements sans projet, donc administrateur seul | même règle SEC-5 |
| Demande D-SEC-11 (lenteur du portefeuille) : faite par `uc08-BLANC` (`4b6057c5`) | note de la branche SEC, mesure non refaite |
| Passages CH-161 à CH-168 de COORD-FUITES-D268 : chantier clos ; CH-168 et CH-174/191 ont servi dans `backup/audit.ts` | `coord-d268-*.test.ts` |

Balayage général : `acces-fuites-balayage-complet.test.ts` n'admet plus que trois limites écrites (`KNOWN_LIMITS`, l. 332-340) : `links.list`, `portfolio.dependencies` (toutes deux décidées, R-48) et `imports.exportReport`.

## 3. Reste réel

**R1 — Le compte rendu CSV d'un import est écrit sans filtre.** Constat vérifié.
- En clair : Paul ne lit que les décisions d'Alpha. Il exporte le compte rendu d'un lot : le fichier porte la référence, le titre et le message de chaque ligne, risques et actions compris.
- Code : `imports/service.ts` l. 1634-1650, `reportCsv(this.get(id))` appelle le service directement. Le filtre du cas `imports.get` (`access/service.ts` l. 1902-1928) ne passe donc jamais.
- Essai existant : `acces-fuites-balayage-complet.test.ts` l. 339 et l. 594, qui **affirme** que la fuite existe encore. `ACCESS_NOTICES` l'écrit aussi comme limite.
- Gravité moyenne (titres et références). Taille petite : faire comme `portfolio/export-vsdx.ts`, qui lit par appel imbriqué.
- Ne dépend ni d'EQUIPE-DROITS ni de SD.

**R2 — Les lots d'import sont montrés à un lecteur partiel (ancien T6).** Constat par lecture du code ; aucun essai rouge n'existe.
- En clair : dans l'onglet Imports, Paul voit le lot « risques.xlsx », son type, « 12 créés », l'auteur et le motif libre d'annulation. Dans le détail, il voit les lignes sans élément telles quelles, dont « déjà présent » avec le nom du fichier : c'est la question restée ouverte après SEC-7.
- Code : `imports/service.ts` l. 1491-1541 (`toBatch`, `list`, `get`). Les filtres `access/service.ts` l. 1681-1693 et 1902-1928 ne neutralisent que les motifs d'annulation et les lignes liées à un élément non lu.
- Incohérence : l'historique exige déjà la lecture de tout le projet pour un événement d'import.
- Gravité faible à moyenne (métadonnées et texte libre). Taille petite à moyenne.
- Ne dépend pas d'EQUIPE-DROITS : la décision est demandée à blanc.

**R3 — Demande D-SEC-1 : `documents.importFile` en appel direct contourne SEC-4.** Constat vérifié, non construite.
- En clair : Paul, compte partiel qui peut créer un document, appelle directement l'import avec une provenance « import ». Il crée un document de même titre qu'un document caché, sans lot.
- Ce n'est **pas une lecture** : rien n'est révélé. C'est une règle contournée (doublon).
- Code : `documents/index.ts` l. 244-268 et `documents/service.ts` l. 3371-3412, sans aucune décision « compte partiel ». Sonde rouge gardée : `docs/chantiers/SEC/sondes-2026-10-23/sec2b-sonde-import-dossier.ts.txt`.
- Gravité faible. Zone de SD (en pause) ; place proposée par D-234 : le gestionnaire, après la garde des programmes.
- **Dépend d'EQUIPE-DROITS** : avec les droits simples, importer exigera la Modification sur toutes les rubriques, ce qui remplace la règle.

**Devenu sans objet pour SEC, porté par EQUIPE-DROITS**
- **SEC-3r** (import par domaine) : point 18 de l'inventaire d'EQUIPE-DROITS, remplacé par les droits simples (D-275).
- **Demande D-SEC-3** (ouvrir le portefeuille à Léa, qui n'a qu'un projet) : le catalogue ne le fait pas (`catalog.ts` l. 486-494), et les droits simples tranchent l'inverse (« un profil partiel n'ouvre rien hors des projets », `droits-simples-2026-12-01.md` § 7.2 cas 13).
- `listsProject` qui ne vérifie pas « Lister les projets » (`access/service.ts` l. 3540-3543) : hors zone.

**Portée réelle de R1 et R2 (hypothèse à garder en tête).** Avec les droits simples, la Lecture porte sur tout le projet. Il ne restera comme lecteurs partiels que les invités d'une réunion et les copies reçues, qui n'ont pas le groupe Imports, et les rôles libres d'avant jusqu'à leur retrait (tranche S7). R1 et R2 touchent donc surtout ces rôles libres. D-267 demande pourtant de fermer une fuite tout de suite.

**Dette sans fuite (ne bloque pas la clôture)**
- Commentaires devenus faux dans `access/service.ts` (l. 1627-1632 « sonde PD », vers l. 2128 oracle d'import).
- Trois copies de `reads.ts` (demande D-SEC-4).
- Raccourci de performance d'`extensions.activity`, jamais posé.
- ADR-N1 à corriger.
- Essai d'écran du bandeau neutre des extensions absent.
- Rien de SEC n'attend la synchronisation, sauf R3 (zone SD).

## 4. Décisions du propriétaire

Aucune n'est indispensable ; la coordination peut tout trancher au plus strict (D-267).

**Q1 — lots d'import (R2), tranchable par la coordination.** « Paul ne lit que les décisions d'Alpha. Marc a importé risques.xlsx, puis l'a annulé avec le motif "doublon avec RSQ-4". Paul voit-il ce lot ? »
1. **Non : un lot n'est montré qu'à qui lit tout le projet (recommandé, le plus strict, même règle que l'historique).** Conséquence à dire : un compte partiel ne revoit plus, dans la liste, le lot qu'il a lui-même lancé (SEC-3 lui permet de mettre à jour ce qu'il lit). Il garde la réponse de l'import. L'exception « son propre lot » demanderait l'identifiant du compte, or le lot ne garde que le nom (`created_by`).
2. Il voit le lot, nom de fichier, motif et lignes sans élément neutralisés.
3. Inchangé.

Le choix 1 ferme aussi la question restée ouverte après SEC-7.

**Q2 — demande D-SEC-1 (R3), tranchable par la coordination.**
1. **La transférer à EQUIPE-DROITS (recommandé)** : la règle d'import des droits simples la remplace, et ce n'est pas une lecture.
2. La construire maintenant par un passage borné chez SD.

**Rien à demander** : SEC-3r et D-SEC-3 sont déjà tranchés par D-275 et D-276 ; le dire au propriétaire suffit. L'« interprétation à confirmer » de SEC-1 a été couverte par ses réponses SEC-3 et SEC-4.

## 5. Tranches proposées

**SEC-4a — lots d'import (R1 et R2).** Une session, deux commits ; prête.
- Fichiers : `src/backend/modules/imports/index.ts` (gestionnaire `imports.exportReport`, l. 38) ; `src/backend/modules/imports/service.ts` (seulement `exportReport` l. 1634-1650 et `toBatch`/`list`/`get` l. 1491-1541) ; nouveaux `tests/integration/sec4a-imports-rapport.test.ts` et `sec4a-imports-lots.test.ts` ; témoin `tests/integration/acces-fuites-balayage-complet.test.ts` (retrait de la ligne 339, assertion l. 594 adaptée et annoncée).
- Essais rouges d'abord : Dora (ne lit que les décisions, groupe Imports) exporte le compte rendu, le fichier contient « Action SECRET » ; Dora appelle `imports.list` et `imports.get`, elle reçoit le nom du fichier, les nombres et le motif d'un lot de risques.
- Témoins : lecteur de tout et mode individuel reçoivent une réponse identique, octet pour octet.
- Mutations : remettre `this.get(id)` direct ; retirer la garde de `list` ; retirer celle de `get` ; accorder par une cible d'espace (piège « copie partielle » de `reach.ts`) ; inverser le témoin « lit tout ».
- Vérifications : typecheck, `lint:boundaries`, `lint:overlaps`, essais `sec-imports-*`, `sec2b-*`, `acces-fuites-*`, `imports.test.ts`, `access-review-r3`, puis suite complète.
- Niveau 3 (Fable), critère sécurité, avec un relecteur adverse.
- Dépendances : choix Q1. Aucune sur EQUIPE-DROITS ; lui annoncer (P-6) que ces essais emploient des rôles libres, à recaler quand S7 les retirera.

**SEC-4b — demande D-SEC-1 (R3).** En parallèle, seulement si Q2 = choix 2.
- Fichiers : `src/backend/modules/documents/index.ts` (gestionnaire `documents.importFile`, après la garde des programmes, avant toute lecture) ; nouvel essai `tests/integration/sec4b-import-direct.test.ts`, tiré de la sonde `sec2b-sonde-import-dossier.ts.txt` (3 rouges, 3 témoins).
- Mutations : garde retirée ; garde placée après la lecture de la source.
- Niveau 3 ; passage borné annoncé à SD.
- Dépendances : SD en pause, et la règle d'import d'EQUIPE-DROITS, qui la rendra peut-être inutile.

**SEC-4c — clôture documentaire.** Coordination, sans code.
- Reporter dans la fiche les notes des 4 commits de la branche SEC.
- Écrire D-SEC-3 et SEC-3r « sans objet (D-275) ».
- Transmettre à EQUIPE-DROITS les commentaires faux d'`access/service.ts` (fichier occupé par ses tranches) et la phrase « rapport d'import » d'`ACCESS_NOTICES`.
- Mettre à jour STATUS (UC-08).

## 6. Clôture

**Proposition : oui, SEC peut être clos après SEC-4a et les choix Q1 et Q2.** D-SEC-1 transférée ne le bloque pas.

- **Lignes de fonctions à passer à « intégré » : aucune**, SEC n'en possède pas. *Proposition* : si la coordination veut une trace, créer une ligne unique pour les lots d'import à l'intégration de SEC-4a.
- **Registre** :
  - l. 91, SEC passe d'« actif » à « clos » ; la mention « SM-34 : non fermée, décision de clôture à ORCH » tombe.
  - Zone C-3 à libérer vers COORD ou vers les titulaires d'origine : `{extensions,portfolio,imports}/**`, `src/core/extensions/**`, `backup/audit.ts`. *Hypothèse non vérifiée* : sinon `lint:overlaps` garderait des attributions doubles avec N, R, DATA, ODB et K.
  - Entrées où SEC est titulaire à réexaminer : CH-112, CH-133, CH-137, CH-158, CH-236, CH-237, CH-263, CH-273, CH-280, CH-283, CH-292, CH-302. CH-133 dit lui-même passer à « résolu » à la clôture.
- **Branche** `claude/chantier-sec-fuites-modules` : supprimable une fois les notes de fiche reprises.

**Fichiers lus**
- `/home/user/wt-i72/docs/chantiers/SEC-fuites-modules.md`
- `/home/user/wt-i72/docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`
- `/home/user/wt-i72/docs/chantiers/EQUIPE-DROITS.md`
- `/home/user/wt-i72/docs/conception/droits-simples-2026-12-01.md`
- `/home/user/wt-i72/docs/DECISIONS.md` (l. 480-492)
- `/home/user/wt-i72/src/backend/modules/imports/service.ts`
- `/home/user/wt-i72/src/backend/modules/imports/index.ts`
- `/home/user/wt-i72/src/backend/modules/portfolio/service.ts`
- `/home/user/wt-i72/src/backend/modules/portfolio/export-vsdx.ts`
- `/home/user/wt-i72/src/backend/modules/access/service.ts`
- `/home/user/wt-i72/src/backend/modules/documents/index.ts`
- `/home/user/wt-i72/src/core/access/catalog.ts`
- `/home/user/wt-i72/tests/integration/acces-fuites-balayage-complet.test.ts`
