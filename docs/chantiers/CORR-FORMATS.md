# Correction FORMATS — Fidélité et couverture

- **Branche** : `codex/corrections-formats`
- **UC** : UC-06, UC-16, UC-23, UC-24, UC-25, UC-26, UC-27, UC-28, UC-40
- **État** : actif
- **Mission** : FONC-001/002/003 et QA-004 limitée aux tests formats-matrix, formats-conversion et formats-libreoffice. Ne jamais déclarer un format couvert sans essai réel ; dépendances et contrats à COORD, parseurs existants réutilisés.
- **Intégration locale** : Correctifs de fidélité des formats et lecteur ICS ponctuel, hors ONE import/aperçu et XLSB export intégrés dans 88be8801 le 13 octobre 2026 ; qualification composée favorable, preuves/QUALIFICATION_COMPOSEE.json et revue-moment-c-qualification-composee.md (dossier corrections-project-os-2026-10-12). Chantier actif, relançable ; limites ONE/XLSB/Windows et ODB partiel maintenues.

## Fichiers attribués (seuls modifiables)

- `src/core/documents/**`
- `src/core/formats/**`
- `src/backend/modules/documents/**`
- `src/renderer/features/documents/**`
- `src/core/presentations/**`
- `src/core/spreadsheets/**`
- `src/core/imports/mpx.ts`
- `src/core/imports/formats-extra.ts`
- `src/core/imports/ics.ts`
- `tests/unit/formats*.test.ts`
- `tests/integration/formats*.test.ts`
- `tests/unit/audit-formats*.test.ts`
- `tests/integration/audit-formats*.test.ts`
- `tests/e2e/audit-formats*.spec.ts`
- `tests/fixtures/formats/**`
- `docs/formats/CONVERTISSEUR.md`
- `docs/formats/CORRECTIONS_AUDIT_2026-10-12.md`
- `docs/formats/ECHANTILLONS_TIERS.md`
- `docs/formats/MATRICE.md`
- `docs/formats/POSENC.md`
- `docs/formats/POSVAULT.md`
- `docs/chantiers/CORR-FORMATS.md`

## Journal

2026-10-12 — Revue indépendante de découpage favorable. Aucun autre lot ne modifie ces chemins ; COORD en retire ses propres corrections. Audit original immuable ; commits locaux sans publication. Échantillons fictifs et licences documentées seulement.

2026-10-12 — Extension ICS : service et écran de l’import transférés de R. Réutiliser parseIcs en lecture seule ; contrat imports.ts tenu par COORD. Revue indépendante favorable avant code.
## Extension attribuée par COORD


2026-10-12 — Extension ICS approuvée par COORD après revue : réutilisation du lecteur iCalendar des connecteurs,
sans modification de `src/core/connectors/ics.ts`. Contrats `documents.exportOfficeFile` et source `ics` livrés
séparément par COORD ; leurs copies locales servent au typage, exclues des commits de ce chantier.
Les trois attentes anciennes MPP du test `tests/e2e/formats.spec.ts` sont reprises par COORD.

## Livraison de correction

Détail : `docs/formats/CORRECTIONS_AUDIT_2026-10-12.md` ; logs immuables hors dépôt dans
`/workspace/corrections-project-os-2026-10-12/preuves/`.
FONC-001 et FONC-003 corrigés sur branche ; FONC-002 partiel (exports de dix extensions et import ICS, sept
cases encore à faire et MPP binaire explicitement exclu). QA-004 : corrections ciblées, contrôle HTTP non vérifié
si le convertisseur du poste n’atteint pas le témoin. Aucune prétention de recette Windows ou validation globale UC.

### Résultats exécutés

- `formats-office-ics-all` : 19 réussis (dont dix conversions réelles et retours de lecture).
- `formats-e2e` : 1 parcours Electron réussi (export DOT et restriction MPP visible).
- `formats-suite` : 41 fichiers, 554 réussis, 5 ignorés, 3 échecs anciens attendus par les changements
  (MPX CRLF et deux annonces de date maintenant visibles). Réparés ; `formats-reprise-ciblee` : 37 réussis,
  matrice et ses preuves incluses. Les refus et assertions sont conservés/renforcés, aucun test retiré.
- `formats-import-unit` : 40 réussis (lecteur partagé et bornes) ; `formats-import-regressions` :
  7 intégrations VCF/MPX/MSPDI réussies.
- `formats-build` et `formats-types-precommit` : réussis.
- Date de fin ICS malformée : diagnostic ajouté au lecteur partagé par **COORD**, commit `6575823a` ;
  copie locale non commitée, régression dans `formats-ics-final`.

La vérification assemblée relève du moment C. Aucune fusion ni publication effectuée par ce chantier.

### Reprise après contre-revue ICS

2026-10-12 — La contre-revue a reproduit un contournement du refus de récurrence par un nom de propriété
`RECURRENCE-ID` replié. Le contrôle réutilise désormais `unfoldIcs` du lecteur partagé, après normalisation
des fins de ligne LF/CRLF, avant de reconnaître RRULE, RDATE, EXRULE, EXDATE et RECURRENCE-ID.
`formats-ics-folded` : 20 tests d’intégration réussis ; les cinq propriétés sont refusées sans repli,
avec CRLF + espace et avec LF + tabulation, en aperçu puis à l’exécution, sans création d’objet.
`formats-ics-folded-types-3` : contrôle TypeScript réussi.
Les fichiers partagés et contrats de COORD restent exclus du commit.

### Suite FONC-002 — Publisher

2026-10-12 — COORD autorise la réalisation PUB dans les chemins FORMATS existants, sans nouveau contrat
ni dépendance. Clone `/workspace/project-os-corr-pub`, branche `codex/corrections-pub`, base de l’assemblage
`3fd6bc87` ; l’assemblage en vérification n’est pas modifié. Corpus Apache POI sous Apache-2.0, contenu de
démonstration et dérivés expurgés autorisés ; licence, NOTICE, empreintes et transformations jointes.

PUB conservé à l’identique ; copie privée convertie en ODG par le convertisseur existant, lecteur ODG partagé,
texte cherché et aperçu, même instantané pour le texte et le fichier conservé. Import/nouvelle version refusés
avant écriture si lecteur/convertisseur échouent. Aucune nouvelle interprétation du binaire Publisher.

- `formats-pub-corpus-real` : conversion réelle des deux originaux et des deux dérivés, texte identique.
- `formats-pub-integration` : 16 réussis, dont deux imports/aperçus réels sous Linux ; tests avec sorties ODG
  enregistrées explicitement distingués des conversions réelles.
- `formats-pub-regressions` : 67 réussis (PUB, pièces et formats binaires), aucune assertion retirée.
- `formats-pub-types-final` : contrôle TypeScript réussi.
- `formats-pub-types-precommit`, `formats-pub-build`, `formats-pub-boundaries` : réussis.
- `formats-pub-matrix` : 11 réussis, preuves imbriquées comprises. Premier passage en échec car le vieux
  témoin PDF PUB ne contenait que huit octets de signature : remplacé par le vrai corpus dérivé avec sortie
  ODG enregistrée, sans retirer les assertions PDF. Aucun fichier factice n’est accepté pour verdir le test.
- Contrôle automatique ciblé sans bloquant nouveau ; références historiques absentes du clone local,
  verdict incomplet transmis à la revue indépendante avec les chemins inchangés de l’attribution FORMATS.

La case PUB import devient couverte F1 avec convertisseur ; restent six cases à faire et MPP binaire.
Modification externe/batch documentaire : pas d’indexation asynchrone implicite ; réimporter la version depuis
Documents. Compatibilité Publisher Windows et fidélité visuelle non vérifiées. Contre-revue avant intégration.

### Récurrence ICS limitée au composant événement

2026-10-12 — Le contrôle global de la reprise précédente refusait aussi les RRULE/RDATE de VTIMEZONE.
COORD ajoute EXRULE, EXDATE et RECURRENCE-ID au switch VEVENT du lecteur partagé (`d1b2ad47`) ;
FORMATS supprime son scan global et utilise uniquement le résultat de ce lecteur. Aucun autre parseur.
Clone isolé `/workspace/project-os-corr-icsfix`, base assemblée `5f1b30b8`, sans modification de l’assemblage actif.

- `formats-ics-components-red` : trois échecs attendus avant correction, démontrant le faux refus d’un
  fuseau avec RRULE et RDATE, sans repli, avec CRLF + espace et LF + tabulation.
- `formats-ics-components` : tests du lecteur partagé et 23 intégrations réussis. Les cinq propriétés de
  récurrence d’événement restent refusées dans leurs trois écritures ; les trois calendriers avec VTIMEZONE
  sont importés une seule fois, date civile/heure/fuseau conservés à l’aperçu, fichier source intact.
- `formats-ics-components-types` : contrôle TypeScript réussi.

La modification du lecteur appartient à COORD ; ce commit FORMATS ne modifie que l’adaptateur d’import,
ses tests d’intégration et cette fiche. Aucun connecteur ICS entrant avec synchronisation n’est annoncé livré.

### Reprise de la recette après précision du lecteur ICS

2026-10-12 — COORD reprend le lecteur commun et sa projection (`7c453aef`) pour conserver les secondes
et la fin horodatée. Les neuf colonnes historiques restent en place ; trois colonnes sont ajoutées à la fin.
COORD autorise FORMATS à adapter uniquement `tests/integration/formats-ics-import.test.ts` : trois exclusions
explicites vides sont ajoutées au mapping historique. Toutes les assertions existantes sont conservées.

Une recette supplémentaire lit le fichier fictif `tests/fixtures/connectors/agenda-secondes-fin.ics` livré
par M : aperçu à douze colonnes, secondes et fuseaux exposés, import réel des dates/heures de début et de fin
avec secondes dans des champs associés, fichier source intact. Aucun changement du service Imports (DATA),
de son interface, du lecteur ou du contrat. Cette reprise est distincte du connecteur entrant livré par M.

`agenda-horaires-final` : **88 tests réussis**, dont les **24 intégrations d’import ponctuel**. Les quatre
échecs du premier passage COORD étaient dus aux mappings de test encore à neuf colonnes ; aucune protection
ni assertion n’a été supprimée. Le contrat en avance `imports.accessStatus` laisse le typecheck Node de ce
clone isolé en échec jusqu’à la livraison DATA ; la construction `agenda-horaires-build` réussit.

### 2026-10-12 — Tranche suivante : frontières d’édition

Le service et les écrans de l’import passent exclusivement à DATA pour Access.
FORMATS conserve les parseurs ICS/MPX et les déclarations des formats en lecture
par les autres lots. COORD reprend de façon bornée `documents/converter.ts` pour
extraire son lanceur commun vers `backend/util/external-process.ts` ; export des
noms historiques et comportement LibreOffice conservés. Aucun autre chantier ne
modifie ce lanceur ni ces fichiers pendant cette extraction. L’agent FORMATS
intervient ensuite au titre de M pour le connecteur ICS, dans les seuls chemins
annoncés dans M-fournisseurs ; aucune attribution de fichier en double.

### 2026-10-12 — Sélection des modèles après ajout PUB

Le verify assemblé révèle PUB dans le sélecteur de modèles, alors que seules
l’importation et la prévisualisation sont prises en charge. Adaptation COORD
bornée à `src/core/formats/matrix.ts` et `tests/unit/formats-matrix.test.ts` :
les déclarations distinguent explicitement l’import comme modèle converti
(`types.ts`, `conversions.ts` également repris pour cette seule propriété).
XLSB reste un modèle converti en XLSX, sans promettre de génération binaire XLSB.
Ce champ évite de confondre une pièce convertie comme PUB avec un modèle.
FORMATS informé ; aucune édition concurrente de ces chemins. L’assertion E2E
existante est conservée. Revue indépendante avant intégration.

2026-10-12 — Correction COORD de fidélité ICS après contre-revue :
`src/core/connectors/ics.ts`, `src/core/imports/ics.ts` et
`tests/unit/connectors-ics-read.test.ts` sont repris pour préserver les secondes
et les fins horodatées (heure/fuseau), séparer la fin exclusive journée entière,
et refuser une durée non interprétée. Aucune lecture parallèle de ces propriétés.
Les neuf colonnes historiques restent dans le même ordre ; les colonnes de fin
horodatée sont ajoutées. M reprend ses tests API/Electron après le contrat lecteur.
Revue A/B complémentaire avant modification ; l’assemblage de la tranche initiale
reste immuable pendant sa vérification.

13 octobre 2026 — Cession documentaire ODB : le glob docs/formats est remplacé
par les six fichiers existants attribués. Le nouveau document ODB.md est confié
exclusivement à ODB ; FORMATS n’intervient pas dans la tranche ODB.


13 octobre 2026 — Adaptation COORD du ZIP partagé pour ODB : exposition seule
de madeBy et externalAttributes déjà stockés dans le répertoire central,
avec test existant ZIP. Aucun changement de lecture Office ni second parseur.
### 2026-10-13 — Alignement des descriptions ICS après précision et connecteur entrant

COORD autorise une reprise limitée à cette fiche et aux descriptions ICS de
`src/core/imports/formats-extra.ts`. L’aperçu décrit les douze colonnes existantes, dont
`Fin (date-heure)`, `Heure de fin` et `Fuseau de fin`. Les limites rappellent les secondes
préservées, l’absence de conversion des fuseaux, le refus de DURATION et des récurrences,
ainsi que les alarmes, participants et pièces jointes non transformés. Le connecteur entrant
local et manuel est déclaré séparément dans Connecteurs ; il n’est plus présenté comme restant à faire.

Aucun état de couverture, niveau de fidélité, preuve ou code d’import n’est modifié. Relecture du diff
et `git diff --check` uniquement pour cette correction descriptive ; aucun nouveau test ajouté ni
test fonctionnel relancé. Les recettes de précision restent celles de la livraison précédente.
Matrice à régénérer par COORD dans l’assemblage, après contre-revue A/B de ces deux fichiers.


Moment A 13 octobre 2026 : relance FONC-002, sous-lots ONE-ENGINE, ONE-DOCS et XLSB proposés sous responsabilité FORMATS, trois branches et chemins bornés dans leurs fiches. COORD garde les contrats, catalogue, runner, packaging, licences et matrice. Aucun moteur ONE n’est réécrit. Exception MPL ciblée explicite du propriétaire, provenance et corpus réels requis ; aucune généralisation MPL. Les éditions partagées Documents index/service/conversions sont coordonnées, jamais concurrentes.

13 octobre 2026 — Déclaration ONE après corpus/API/Electron concluants et revue C :
COORD reprend seulement src/core/formats/pieces.ts et src/core/formats/inventory.ts
pour une prise en charge partielle explicite (sections textuelles, Linux x64 avec
composant préparé). Ni Windows, ni ONEPKG, ni images/pièces jointes rendues, ni
fidélité complète ne sont annoncés. Matrice régénérée après assemblage ; ODB/MPP
restent partiels. XLSB garde sa déclaration partielle sous son attribution.

13 octobre 2026 — Extension COORD annoncée avant édition : scripts/build.mjs,
scripts/build-point.mjs et nouveau scripts/one-manifest-pins.mjs figent les empreintes
des manifestes ONE dans le programme construit. src/core/documents/office-exports.ts
et src/renderer/features/documents/ExportOfficeAction.tsx portent le choix XLSB et
l'accord explicite aux pertes. scripts/licences-lib.mjs vérifie l'exception MPL
limitée aux sources ONE auditées ; MPL n'entre pas dans la liste permissive générale.
Les chemins de manifeste ONE refusent aussi les alias Windows et les collisions de
casse. Revue B indépendante requise avant ces adaptations ; index/service restent
exclusivement sous ONE-DOCS et le moteur XLSB sous XLSB.

13 octobre 2026 — Interfaces communes de la relance : COORD seul adapte src/core/contracts/api/documents.ts, src/core/documents/one.ts (nouveau schéma partagé), src/core/access/catalog.ts, src/backend/util/external-process.ts (stdin borné), scripts/check-{package,licenses}.mjs et electron-builder.yml. Ces adaptations sont annoncées ici avant source. La déclaration de pièce ONE dans src/core/formats/pieces.ts et la matrice restent intégrées par COORD. ONE-DOCS garde service/index/one/PreviewFileAction ; XLSB garde xlsb.ts et sa déclaration conversions.ts. COORD seul adapte office-export.ts pour brancher la fonction XLSB sans édition concurrente. Aucun parseur, runner ou contrôle d’accès concurrent.

13 octobre 2026 — Besoin ONE après lecture asynchrone : COORD propose BackendApp.checkAccess(method, params), port backend uniquement, qui valide les paramètres et rejoue les guards existants sans appeler le handler ni créer une seconde politique. La phase control et l’erreur fermée restent celles du dispatcher ; aucun contournement des droits. Surfaces supplémentaires src/backend/api/dispatcher.ts et src/backend/app/backend-app.ts, tests de revalidation dédiés. Aucun code avant revue B. ONE-DOCS vérifie en plus session et acteur avant/après cet await, puis mutation synchrone sans nouvel await.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à TL3B-EXPORT-CHOIX** (D-63, suite de TL3 ; D-87 (6) du propriétaire : l'export de la Liste laisse la personne choisir entre tout exporter et seulement ce qui est affiché) pour `ExportViewAction.tsx`, `export-scope.ts`, `export-view.ts`, `documents.ts` (contrat) et l'essai `documents-export-vues.spec.ts` (une assertion), « uniquement » ce que `docs/chantiers/TL3B-EXPORT-CHOIX.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour FORMATS.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à TL3C-EXPORT-VUES** (D-63, suite de TL3B ; D-94 (4) du propriétaire : le choix à l'export vaut dans les quatre vues) pour `src/renderer/features/documents/ExportViewAction.tsx` et `src/renderer/features/documents/export-scope.ts`, « uniquement » ce que `docs/chantiers/TL3C-EXPORT-VUES.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour FORMATS.
