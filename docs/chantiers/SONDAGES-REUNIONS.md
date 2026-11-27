# SONDAGES-REUNIONS — Sondages, tranche 5 : réunions et compte rendu

Repères : **[D]** décision du propriétaire, citée mot pour mot ; **[V]** fait vérifié dans le code ou les documents
(fichier:ligne, lus sur `integ-g54` à `21b6cb14`, revus à `6b5ed486` ; à revérifier au lancement) ; **[P]** proposition de cette fiche ; **[H]** hypothèse à vérifier par la
session ; **[O]** point ouvert.

> **Questions répondues (2026-11-20, D-263) ; fiche prête à inscrire au registre.** Les réponses du propriétaire sont versées
> sous « Questions au propriétaire » et appliquées dans la mission, les étapes, l'anonymat et les essais.

- **Préalables** (à remplir avant le lancement ; preuve entre parenthèses) :
  1. **Tranches livrées des sondages intégrées.** [V] `git merge-base --is-ancestor origin/claude/sondages HEAD` est vrai sur
     `integ-g54` (2026-11-20) ; D-260 (`docs/DECISIONS.md` l. 268) : « relances 4 et 5 de SONDAGES intégrés » ; registre,
     ligne `UC22.sondages` (`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` l. 878) : « intégré pour les étapes livrées
     (D-260) ; étapes suivantes à lancer : tranche 5 (réunions et compte rendu) et tranche 7 ». **Rempli.**
  2. **Accord écrit du responsable des réunions** pour les passages bornés de l'étape 4 (Demande SR-D1). **Rempli (D-272,
     2026-11-26)** : accord de la coordination, voir « Demandes au coordinateur ». *(Orchestrateur, D-272.)*
     Sans lui, l'étape 4 suit la voie de repli (aucun fichier des réunions touché) ; les étapes 1, 2, 3 et 5 n'en
     dépendent pas.
  3. **Titulaire du contrat `surveys.ts` et de la zone `surveys` pour la durée de la tranche** confirmé par la coordination
     (Demande SR-D2). [V] La zone est au chantier SONDAGES, encore « actif » au registre (l. 430), sans session en cours.
     **Rempli (D-272, 2026-11-26)** : transfert accordé pour la durée de la tranche, voir « Demandes au coordinateur ». *(Orchestrateur, D-272.)*
  4. **Lancée seule sur les fichiers des réunions** : l'étude le demande (« Tranche à lancer seule, après accord du
     responsable des réunions », `docs/conception/SONDAGES_2026-11-18.md` l. 434-435). [V] Aucune étape de la vague D-262 ne
     touche `features/meetings/**`, `core/meetings/**` ni `modules/meetings/**` (voir « Risques de chevauchement »).
  5. **Aucun préalable lié au partage en équipe** : voir « Dépendance au partage en équipe » ci-dessous.
- **Branche** : `claude/sondages-reunions` (proposée), depuis `claude/scr-integration`.
- **UC servis** (`docs/USE_CASES.md`) — aucun n'est clos par cette tranche :
  - **UC-32 en partie** (l. 60 : « Le compte rendu distingue faits, propositions et points incertains et peut être corrigé
    avant publication ») : la synthèse d'un sondage de la réunion entre dans le brouillon par un geste et reste corrigeable
    avant publication ;
  - **UC-30 en partie** (l. 58 : « Notes, participants et pièces jointes restent liés à la réunion ») : le sondage est
    rattaché à la réunion et proposé depuis ses participants présents ;
  - *Non servis* : UC-33 (l. 61) — plus de bouton « Proposer comme décision » (D-263, « Résultat seul, pas de bouton
    (Recommandé) ») ; UC-29 (l. 57, préparation : l'ordre du jour et le dossier ne reprennent rien d'un sondage) [P] ; UC-22
    (déjà servi en partie par SONDAGES, rien de plus ici).
- **État** : prévu — fiche écrite le 2026-11-20 (suite de D-262 : « fiches à écrire : TABLEAU-BLANC, SONDAGES tranche 5 »),
  corrigée après relecture, **questions répondues (D-263) ; prête à inscrire au registre** ; passe à « actif » au lancement
  de la session.
- **Niveau du modèle** (proposé) : **niveau 3, Fable 5.2, signalé au propriétaire.** Raison : la tranche **touche à
  l'anonymat et aux données personnelles**, même sans lire un seul bulletin : (a) elle porte la synthèse d'un sondage
  anonyme **et les textes des commentaires** (anonymes au-dessus du seuil, nominatifs avec le nom de leur auteur, D-263) dans
  le compte rendu, qui sort plus loin que l'onglet « Sondages » (copie de l'invité « remise telle quelle »,
  `src/core/contracts/api/meetings.ts` l. 540-552, Q-21 (b) ; export HTML et Word ; compte rendu joint à un courriel, BAO-9 et
  CONN-M365-2) ; (b) elle rapproche une liste de présents nommés et des réponses nominatives (« a répondu / pas encore ») ;
  (c) elle ajoute un identifiant de réunion aux sondages, qui ne doit sortir que pour qui lit la réunion (droits d'accès,
  étape 1).
  **Après renumérotation (D-263)** : le niveau 3 vaut pour les **étapes 1 à 4**, qui touchent toutes l'anonymat ou les données
  personnelles (1 : identifiant de réunion et droits ; 2 : textes anonymes et nominatifs du compte rendu ; 3 : présents
  rapprochés des réponses ; 4 : écriture dans le brouillon et essai du repère). L'**étape 5** (parcours e2e et guide) pourrait
  passer au **niveau 1** (Opus 5.5, effort moyen) dans une session suivante.
- **Mission** : construire la tranche 5 de l'étude (`docs/conception/SONDAGES_2026-11-18.md` l. 428-435) — « sondage
  rattaché à une réunion, destinataires proposés depuis les présents, section de synthèse dans le brouillon du compte rendu,
  bouton « Proposer comme décision » » — **sans ce dernier bouton** (D-263 : « Résultat seul, pas de bouton (Recommandé) ») ;
  le compte rendu montre les résultats réels, commentaires compris (D-263) — en réemployant le module des sondages et les méthodes existantes des réunions,
  **sans jamais lire ni déplacer un bulletin anonyme**, et sans rien exiger du partage en équipe. Tranche hors mission du
  chantier SONDAGES (`docs/chantiers/SONDAGES-CONSTRUCTION.md` l. 30-34), inscrite au registre comme « étape suivante à
  lancer » (l. 878).

  **Hors mission** : toute proposition ou décision tirée d'un sondage (D-263) ; tranche 7 (réponse d'un compte depuis un autre poste) ; écran public de séance, graphiques ECharts,
  invitation par courriel (« plus tard » de l’étude, l. 452-458) ; PDF du compte rendu (D-259, ci-dessous) ; rappel « sondage
  à clore » dans le centre « Rappels » (titulaire BAO-11 pendant la vague) ; date de réunion tirée d'un sondage « choix
  d'une date ».

## Décisions du propriétaire qui s'appliquent (mot pour mot)

- **[D] D-255** (l. 263) : sondages : « Construire nous-mêmes » ; compte rendu par courriel : « Joindre le document ».
- **[D] D-256** (l. 264) : compte rendu joint : « Word ou page web » ; sondage anonyme : « Non, anonymat total » (lecture de la
  coordination : aucune réponse par fichier dans un sondage anonyme ; l'organisateur ne peut savoir qui a répondu).
- **[D] D-258** (l. 266) : limites de l'anonymat d'un sondage écrites à l'écran : « Oui, les afficher (Recommandé) » ;
  bulletins sur le seul poste de l'urne : « Oui (Recommandé) ».
- **[D] D-259** (l. 267) : partage en équipe et grille des droits : « on verra une fois tout le reste terminé » ; compte rendu
  en PDF : « Non, garder « avec modèle » (Recommandé) » (REV-RE-4 gardé). Texte de l'option (fiche BAO-16, l. 3) : « Votre
  choix d'octobre reste ; le PDF du compte rendu viendra avec les modèles de compte rendu (pilotage). Le tableau de bord et le portefeuille sortent en PDF et Excel. »
- **[D] D-260** (l. 268) : sondage anonyme encore ouvert et sauvegarde complète du poste de l'urne : « Garder et prévenir ».
- **[V] D-257** (l. 265) : aucune réponse du propriétaire sur les sondages (ses réponses portent sur l'IA et l'export
  anonymisé). **[V] D-261, D-262** : aucune réponse du propriétaire sur les sondages ; D-262 renvoie la tranche 7 au sujet
  « équipe » (« on verra une fois tout le reste terminé »).
- **[V] Choix appliqués en attendant, jamais tranchés par le propriétaire** (`docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`
  l. 461-468 et 608-611) : seuil de 5 par sondage et par question (n° 23) ; synthèse anonyme après la clôture seulement,
  sans réouverture (n° 24) ; lecture des réponses nominatives une à une réservée à qui peut modifier le projet (n° 27) ;
  commentaires libres anonymes montrés seuls et mélangés (n° 28) ; textes d'un sondage nominatif lisibles sans les noms par
  qui lit le projet (n° 29) ; `definition` facultative et `Survey.uncountedRaw` « accepté » par la coordination (n° 124, D-260 :
  « `definition` facultative, `Survey.uncountedRaw` accepté »). Cette tranche **s'appuie** sur ces choix sans les changer ;
  `Survey.uncountedRaw` ne la concerne pas (le panneau ne dit rien des bulletins non comptés : il renvoie à l'onglet
  « Sondages », qui le dit déjà).
- **[V] Questions de l'étude restées sans réponse et qui touchent cette tranche** : Q4 « un vote n'est jamais une décision »
  (l. 484-485) et Q9 « compte rendu d'office ou au choix » (l. 496-497). Elles ont été reposées (questions 1 et 3) et sont répondues (D-263, ci-dessous).
- **[D] D-263** (2026-11-20, réponses aux quatre questions de cette fiche) : voir « Questions au propriétaire » ; résumé :
  synthèse ajoutée « Par un bouton (Recommandé) » ; commentaires « Tels quels, nom si nominatif (Recommandé) » ; « Résultat
  seul, pas de bouton (Recommandé) » ; nominatif de moins de 5 réponses : « le compte rendu montre la réalité ».
- **[V] Décision de la coordination (ORCH), relecture de la fiche** : un identifiant de réunion n'est rendu qu'à qui lit la
  réunion, sur le précédent `canRead` / `visibleConverted` (`src/backend/modules/checklists/service.ts` l. 196-224) ; voir
  l'étape 1.

### Dépendance au partage en équipe

[V] Rien de la tranche n'a besoin d'un second poste : un espace individuel suffit pour rattacher, répondre, clore et ajouter
au compte rendu. En équipe, la tranche hérite des règles livrées (bulletins sur le seul poste de
l'urne, synthèse anonyme répliquée par `survey.recordClosing`, brouillon du compte rendu partagé et fusionné) **sans en
ajouter**. Elle ne s'appuie pas sur la copie de réunion remise à un invité par le point (R-48), qui passe par le partage en
équipe : elle constate seulement que cette copie emporte le compte rendu tel quel (risque R-3). **Aucun parcours e2e en
équipe n'est demandé** ; s'il en fallait un, ce serait une dépendance à la reprise du partage en équipe (D-259), donc hors
de cette tranche.

## Ce qui existe et sera réemployé (règle CH-12 : jamais une seconde implémentation)

**Sondages (zone SONDAGES).**
- [V] Contrat `src/core/contracts/api/surveys.ts` : `Survey` (l. 53), `SurveyListEntry` (l. 112), `survey.list` (l. 139),
  `survey.create` (l. 143), `survey.answer` (posée en entier, `respondentName`, `respondentAccountId`), `survey.results`.
  Principe écrit en tête : « un vote n'est jamais une décision (UC-33) : aucune méthode d'ici n'écrit une décision ».
- [V] Synthèse pure `src/core/surveys/results.ts` : `INSUFFICIENT_MESSAGE` et `NOT_CLOSED_MESSAGE` (l. 17-18), schéma
  `SurveySummarySchema` (l. 50-56 ; statut `ok`, `insufficient`, `not-closed` ; question `withheld` sans chiffre ni
  commentaire), `summarize` (nominatif, l. 121), `anonymousSummary` (seuil `max(5, seuil)`, par question, l. 138-149).
- [V] Lignes de la synthèse déjà formatées : `summaryTable` (`src/core/surveys/export.ts` l. 23-52 : nombres à virgule,
  parts en « %», dates par `displayValue`, phrase seule sous le seuil). Commentaires : `commentsTable` (l. 55-62, une ligne
  par texte, rien sous le seuil) ; réponses nominatives avec le nom : `responsesTable` (l. 67-73). **Le texte du compte rendu
  est tiré de ces trois tables** [P], jamais d'un second formatage.
- [V] Lecture serveur : `results()` (`src/backend/modules/surveys/service.ts` l. 330-341) rend, pour un sondage anonyme, la
  synthèse **figée à la clôture** (`survey_defs.results`) et rien avant ; les bulletins ne sont jamais lus par cette méthode.
- [V] Modèles neutres `SURVEY_TEMPLATES` (`src/core/surveys/templates.ts` l. 13-18), dont « Satisfaction après une
  réunion » et « Vote ».
- [V] Écrans réutilisables du même module (import permis, même dossier) : `AnswerForm` (`AnswerForm.tsx` l. 53),
  `SummaryView` (`SummaryView.tsx` l. 129, phrase `VOTE_NOT_DECISION` l. 146), `AnonymityNotice` (`AnonymityNotice.tsx`
  l. 4), doublon de nom `sendWithDuplicateChoice` (`duplicate.tsx` l. 56), urne `openUrn` (`Urn.tsx` l. 100), textes
  `messages.ts` (`VOTE_NOT_DECISION` l. 46).
- [V] Droits : groupe `projects` pour toutes les méthodes `survey.*` (`src/core/access/catalog.ts` l. 936-958) ; lectures
  facultatives par `callIfAllowed` et `permissionFor` (`src/renderer/components/permissions.ts` l. 70 et 80), comme
  `SurveysTab.tsx` l. 361-362 et 587-588.
- [V] Comparaison de noms : `sameName` (`src/core/domain/workcal-resolve.ts` l. 49), seule règle admise pour un répondant.
- [V] Table `survey_defs` (`src/backend/modules/surveys/migrations.ts` l. 14-36) : **aucune colonne de réunion** ; la fiche
  SONDAGES l'avait prévu : « Rien pour la tranche 5 (réunion) : elle aura sa propre migration plus tard » (l. 265-266).
- [V] CTRL-5 : aucune trace de réunion dans `src/core/surveys`, `src/backend/modules/surveys`, `src/renderer/features/surveys`
  (seul le titre du modèle « Satisfaction après une réunion ») ; aucune trace de sondage dans les trois dossiers des
  réunions ; **129 branches distantes non intégrées** lues par `git grep` : aucune ne porte `meetingId` dans les sondages ni
  `survey`/`sondage` dans les réunions. Aucune branche `claude/sondages-reunions`.

**Réunions (zones COORD et chantiers clos C, K, U).**
- [V] Point d'extension de l'écran d'une réunion, **sans toucher aux fichiers des réunions** : `meetingPanels` du module
  d'interface (`src/renderer/features/types.ts` l. 127-132 `MeetingPanelContext` : projet, `meetingId`, catégorie de l'état,
  `editable` ; l. 156-160 `MeetingPanel` ; l. 218), lu par `meetingPanels()` (`src/renderer/features/registry.ts` l. 111-112)
  et rendu sous l'en-tête par `MeetingView.tsx` l. 88 et 141-145. Déjà utilisé par `recordings` (`features/recordings/index.tsx`
  l. 19), `providers` (l. 35) et `connectors` (Outlook, `features/connectors/index.tsx` l. 27).
- [V] Rafraîchissement : `useQuery` relit après toute écriture validée (`src/renderer/api/hooks.ts` l. 13-17 et 51-56) ;
  l'éditeur du brouillon est remonté à chaque révision (`MinutesPanel.tsx` l. 239, `key={draft.rev}`) et garde une copie
  locale des saisies non enregistrées (l. 54-59).
- [V] Participants et présence : `Participant` (`src/core/contracts/api/meetings.ts` l. 99-113 : `name`, `attendance`,
  `member`, `accountId`), `ATTENDANCES` (l. 82) ; lus par `meetings.get` (droit « Lire une réunion », `catalog.ts` l. 332),
  dont `MeetingDetail.participants` et `minutesDraft` (`meetings.ts` l. 232-239).
- [V] Brouillon du compte rendu : `buildMinutes` (`src/core/meetings/minutes.ts` l. 208), sections réservées sur le modèle
  du texte parlé et du résumé d'IA (l. 217-224, clés `_texte_parle` et `_resume_ia`, `src/core/meetings/spoken.ts` l. 18-19),
  `minutesText` (l. 230), `changedSections` (l. 238). Écriture par `meetings.saveMinutesDraft` (`meetings.ts` l. 468-475 ;
  service `src/backend/modules/meetings/service.ts` l. 1483-1560) qui **refuse une clé absente du brouillon** (« Section
  inconnue », l. 1497-1498 ; aucun essai ne vérifie ce refus : `grep` sur `tests/`). Modèle d'un module qui remplit une section
  réservée par cette méthode : `MinutesAiSummary.tsx` l. 79.
- [V] Régénération : `generateMinutes` reconstruit toutes les sections (`service.ts` l. 1415-1470, `buildMinutes` l. 1425) :
  un texte inséré à la main dans une section est perdu au « Régénérer ».
- [V] Empreinte de la source (`src/core/meetings/fingerprint.ts` l. 22 et 64) : participants, ordre du jour, notes,
  propositions, objets des sections `items` ; **aucun sondage**. Cette tranche ne la change pas [P].
- [V] Propositions de réunion (`meetings.checkProposal`, `meetings.createProposal`, `meetings.ts` l. 427-440) : **non
  réemployées** depuis D-263 (« Résultat seul, pas de bouton (Recommandé) ») ; cette tranche n'écrit aucune proposition ni
  décision.
- [V] Le compte rendu publié sort par `meetings.exportMinutes` (HTML ou Word, `meetings.ts` l. 477-489) et, plus tard, par
  les modèles de compte rendu de PIL-CR (`docs/chantiers/PIL-pilotage-comptes-rendus.md` l. 331-333, liste des sections
  `cr.sections`) : une section de plus y passe **sans travail propre au sondage** [H, PIL-CR non construit].
- [V] Responsable des réunions : le registre attribue le module (backend, noyau, contrat) à K pour la mission 4 (CH-49,
  l. 1469) et les écrans à U (CH-48, l. 1470) ; **K et U sont clos** (l. 68 et 77), si bien que la zone revient à la
  coordination (COORD, l. 78) ; PIL n'y a que des passages conditionnels « au moment A de PIL-CR-1 et PIL-CR-2 » (l. 94).
  [O] La coordination confirme qui donne l'accord écrit (Demande SR-D1).

## Résultats attendus et étapes

Chaque étape est **livrable seule** et vérifiée avant la suivante : essai rouge d'abord (sortie gardée au journal), puis vert,
au moins trois mutations tuées par étape, `npm run typecheck` et `npm run lint:boundaries` verts.

**Étape 0 — Départ (aucun code), après inscription au registre par l'orchestrateur.** `git fetch --all --prune` ; CTRL-5 refait (sondages × réunions dans les branches non
intégrées) ; `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES-REUNIONS` ; numéros de ligne de cette
fiche relus et corrigés au journal.

**Étape 1 — Rattacher un sondage à une réunion (zone `surveys` seulement).**
- Migration `surveys.0002_meeting` : `ALTER TABLE survey_defs ADD COLUMN meeting_id TEXT` et
  `CREATE INDEX survey_defs_meeting ON survey_defs (meeting_id)` ; aucune lecture, aucune boucle. [V] Elle va
  dans `INTEGRATED` seule (pas `INTEGRATED_READS` ni `INTEGRATED_SOURCES`) : précédents des `ALTER TABLE … ADD COLUMN` sans
  lecture `connectors.0008_m365_evenement_cree` et `connectors.0009_m365_piece_jointe`
  (`tests/unit/migrations-frozen.test.ts` l. 245 et 248, dans `INTEGRATED`, l. 129).
- Contrat : `survey.create { …, meetingId? }`, `survey.list { projectId, meetingId? }` (filtre), `Survey.meetingId` et
  `SurveyListEntry.meetingId` (`string | null`). **Décision de la coordination (ORCH)** : `meetingId` vaut **`null`** quand
  l'appelant ne lit pas la réunion (lecture refusée, réunion supprimée ou inconnue), sur le précédent `visibleConverted` /
  `canRead` (`src/backend/modules/checklists/service.ts` l. 196-224 : `checkServiceWrite` sur `items.get`) ; le filtre
  `survey.list { meetingId }` ne s'applique qu'à une réunion lisible (sinon liste vide, aucun refus inscrit). **Aucune méthode nouvelle** : ni catalogue, ni `recovery-fields.ts`, ni
  `f3b-garde-inventaire.test.ts` à toucher [V : `survey.create` y est déjà `none()`, `recovery-fields.ts` l. 409].
- Service : à l'origine, `meetingId` doit désigner un élément **du même projet**, de trait `meeting`, non supprimé et
  **lisible par l'appelant** (`s.items.get`, `s.projects.methodOf`, `findType` : mêmes appels que `meetings/service.ts`
  l. 225-231, sans importer le module des réunions ; lecture contrôlée comme `canRead`). **Un seul refus `VALIDATION`, au même
  message pour tous les cas** (identifiant inconnu, autre projet, réunion illisible, objet qui n'est pas une réunion, réunion
  supprimée), qui ne recopie aucune valeur reçue et ne dit rien de la réunion (comme
  `tests/integration/sondages-droits.test.ts` l. 102). Au rejeu : seulement « même
  projet » (la réunion peut avoir été supprimée entre-temps : le lien reste, l'écran dit « réunion supprimée »).
- `survey.copy` ne garde pas le rattachement [P] (une copie sert d'ordinaire à une autre réunion) ; aucun autre geste de
  rattachement dans cette tranche (limite au guide).
- Preuve : `tests/integration/sondages-reunion.test.ts` (créer rattaché ; refus au même message : identifiant inconnu,
  autre projet, objet qui n'est pas une réunion, réunion supprimée, réunion illisible ; **compte qui ne lit qu'une partie du
  projet** (sans le type de la réunion) : `meetingId` à `null` dans `survey.get` et `survey.list`, filtre sans effet, aucun
  `access.denied` inscrit ; liste filtrée ; copie sans lien ; rejeu d'une création rattachée sur un second poste du même
  espace d'essai, montage de `sondages-deux-postes.test.ts`, si le montage le permet sans partage en équipe [H]).
- Inventaires : empreinte de la migration (Demande SR-D3) ; colonne `meeting_id` classée pour l'export anonymisé (Demande
  SR-D4) ; essais d'autres chantiers rouges relevés en lançant la suite des essais touchés (un seul vitest), mis en Demande.

**Étape 2 — Texte de la synthèse pour le compte rendu (noyau pur, zone `surveys`).**
- `src/core/surveys/minutes-text.ts` : `surveyMinutesText(input)` → texte. Entrée : titre, mode, date de clôture, nombre de
  réponses, la `SurveySummary` et, **pour un sondage nominatif seulement**, les réponses (nom du répondant et valeurs).
  **Jamais un bulletin** : pour un anonyme, l'entrée est la seule synthèse figée à la clôture ; l'entrée d'un anonyme
  **n'a pas de champ de réponses** (union discriminée par le mode, refus à la compilation et essai).
- Chiffres : lignes de `summaryTable` (CH-12), avec le **nombre de réponses** toujours écrit (« Réponses reçues »).
  Options les plus choisies dites « les plus choisies », à égalité toutes nommées, jamais « retenue ».
- **Commentaires (D-263 : « Tels quels, nom si nominatif (Recommandé) »)** :
  - **nominatif** : chaque texte tel qu'écrit, **avec le nom de son auteur** (« Nom : texte »), tiré de `responsesTable`
    (colonnes des questions de type `text` ou `longtext`) ; aucune autre valeur ne porte de nom (notes et choix restent des
    effectifs) ;
  - **anonyme** : chaque texte tel qu'écrit, **sans nom**, tiré de `commentsTable` sur la synthèse figée, dans l'ordre déjà
    mélangé à la clôture (source de mélange identité : l'ordre n'est pas refait) ; **seulement si le seuil est atteint**, pour
    le sondage et pour la question ; sinon la phrase du noyau seule (`INSUFFICIENT_MESSAGE` ; question `withheld` : sa
    phrase).
  - La garantie « Textes reçus N » (`export.ts` l. 46-48) ne vaut plus pour le compte rendu : elle reste celle de l'export de
    la synthèse, inchangé.
- Avant la clôture : `NOT_CLOSED_MESSAGE` seul (et le bouton n'existe pas, point O-5).
- **Sondage nominatif de moins de 5 réponses** (D-263 : « le compte rendu montre la réalité » ; lecture de l'orchestrateur,
  annoncée au propriétaire sans objection) : résultats réels montrés, **avec le nombre de réponses** ; un nominatif n'a aucun
  seuil (`summarize`, `results.ts` l. 121).
- Aucune mention « un vote n'est pas une décision » dans le texte (D-263 : « Le compte rendu donne le résultat réel ») ;
  `VOTE_NOT_DECISION` reste où il sert (`SummaryView.tsx` l. 146, `messages.ts` l. 46) et **n'est pas déplacé**.
- Preuve : `tests/unit/sondages-compte-rendu.test.ts` — anonyme : statuts `insufficient` et `not-closed` → texte **égal** à
  la phrase attendue ; question sous le seuil → sa seule phrase, **aucun de ses textes** ; au-dessus du seuil → textes repères
  présents tels quels, **aucun nom à côté** (entrée sans champ de nom) ; nominatif : chaque texte suivi ou précédé du **nom de
  son auteur**, aucune note ni choix associé à un nom ; nominatif de 2 réponses : chiffres et « Réponses reçues : 2 » ;
  égalité d'options.

**Étape 3 — Panneau « Sondages de la réunion » (zone `surveys`, par `meetingPanels` ; aucun fichier des réunions).**
- `src/renderer/features/surveys/MeetingSurveysPanel.tsx`, monté par une entrée `meetingPanels` **`order: 40`** dans
  `src/renderer/features/surveys/index.tsx` (après `projectTabs`, l. 12-22) ; panneaux existants à 10 (`recordings`), 20
  (`providers`), 30 (`connectors-m365`, `features/connectors/microsoft/index.tsx` l. 16) ; la coordination range celui de
  `features/mailsend/` (BAO-9 étape 2). Contenu : sondages de la réunion
  (`callIfAllowed('survey.list', { projectId, meetingId })`) ; « Nouveau sondage pour cette réunion » (modèles neutres,
  `permissionFor('survey.create')`, avertissement `AnonymityNotice` pour un anonyme, D-258) ; lien vers l'onglet « Sondages »
  pour ouvrir, tenir l'urne, saisir, clore (rien n'y est réécrit).
- **Destinataires proposés depuis les présents** (sondage nominatif seulement) : noms des participants `attendance: 'present'`
  (lus par `meetings.get`, droit de lecture de la réunion, `callIfAllowed`) proposés dans la saisie (`AnswerForm`, compte relié
  transmis en `respondentAccountId`, nom libre sinon) ; « a répondu / pas encore » calculé par une aide pure
  `src/core/surveys/respondents.ts` (compte relié, sinon `sameName`), **montré seulement à qui peut lire les réponses une à
  une** (`permissionFor('survey.responses')`, choix n° 27) ; doublon de nom par `sendWithDuplicateChoice`.
- **Sondage anonyme** : aucune liste de présents rapprochée, aucun « X sur Y présents ont répondu », aucun nom dans le panneau ;
  seul le nombre de bulletins que l'onglet « Sondages » montre déjà sur le poste de l'urne.
- Preuve : `tests/unit/sondages-presents.test.ts` (aide pure) ; `tests/unit-web/sondages-reunion.test.ts` (sans JSX, comme les
  essais existants : seul le motif `tests/unit-web/**/*.test.ts` est lancé, `tests/helpers/config-essais.mts` l. 10 ; panneau : lectures
  par `callIfAllowed` seulement, aucun appel « pour voir » ; anonyme : aucun nom de participant dans le DOM ; nominatif : la
  liste n'apparaît pas sans le droit de lire les réponses).

**Étape 4 — Section « Sondages » du brouillon du compte rendu (après l'accord SR-D1 ; sinon voie de repli).**
- Bouton « Ajouter la synthèse au compte rendu » dans le panneau, **par un geste** (D-263 : « Par un bouton (Recommandé) »),
  pour un sondage **clos** seulement (point ouvert O-5), quand le brouillon existe et que `permissionFor('meetings.saveMinutesDraft')`
  vaut « oui » ; pour un sondage **nominatif**, le bouton exige aussi `permissionFor('survey.responses')` (les noms et les
  textes viennent des réponses une à une, réservées à qui peut modifier le projet, choix n° 27) ; aperçu du texte exact avant l'envoi, avec un avertissement qui rappelle que le compte rendu, **dès le brouillon**, va aux
  invités (brouillon et compte rendu publié remis tels quels, `src/core/contracts/api/meetings.ts` l. 548-551, Q-21 (b)), en
  Word, en page web et par courriel — **textes des commentaires compris, avec le nom de leur auteur pour un sondage
  nominatif** ; écriture par la méthode existante `meetings.saveMinutesDraft` ; texte
  corrigeable ensuite dans l'éditeur du brouillon, comme toute section (UC-32).
- **Voie proposée (accord du responsable des réunions)** : une section réservée `_sondages`, titre « Sondages », sur le modèle
  de `_resume_ia` : passages bornés ci-dessous (clé et titre dans `minutes.ts` ; `saveMinutesDraft` l'accepte absente et
  l'ajoute en fin **seulement si `draft.rev === params.rev`** ; sinon `CONFLICT` « Rechargez-le puis recommencez », et le panneau
  relit le brouillon et refait le geste ; `generateMinutes` la garde au « Régénérer »).
- **Voie de repli (sans accord)** : le texte est ajouté, entre deux lignes de repère, à la fin d'une section existante choisie
  dans le panneau (par défaut la section de nature `facts`) ; aucune ligne des réunions touchée. Limites écrites au guide :
  pas de section à part, texte perdu au « Régénérer », **lignes de repère visibles dans le compte rendu publié et dans les
  exports** (HTML, Word, copie de l'invité).
- Preuve : `tests/integration/sondages-reunion-compte-rendu.test.ts` — section ajoutée, corrigeable, gardée au « Régénérer »
  (voie proposée), publiée, présente dans l'export HTML et Word (`meetings.exportMinutes`) ; **nominatif** : chaque texte avec le
  nom de son auteur dans le brouillon, la version et les exports (essai positif), aucun nom à côté d'une note ou d'un choix ;
  **anonyme, essai du repère** (toute la base — toutes les tables, dont `sync_ops`, `events`, brouillons, versions, bases de
  fusion, copies d'invité — et les fichiers HTML et Word exportés, comme `tests/integration/sondages-anonymat.test.ts` l. 201) :
  (a) un commentaire repère d'une question **sous le seuil**, ou d'un sondage clos sous le seuil, est introuvable partout ;
  (b) au-dessus du seuil, le repère est présent dans la section **sans aucun nom de compte ni de participant à côté** (ni dans
  la ligne, ni dans la section), et absent de toute table hors de `survey_defs.results`, de l'opération de clôture et des
  tables du compte rendu ; **voie proposée, deux essais exigés** : fusion à deux éditions (branche de
  fusion, `service.ts` l. 1520-1543) et rejeu à révision divergente (branche du rejeu, l. 1503-1519) — aucun ne perd la section
  sans le dire (refus `CONFLICT` visible, section intacte) ; refus d'une clé inconnue autre que `_sondages` (essai qui manque
  aujourd'hui). Essais des réunions existants verts sans changement (`tests/integration/meetings*.test.ts`,
  `c1-*.test.ts`, `collaboration-l7-preuve.test.ts`, `conn-m365-piece.test.ts`).

**Étape 5 — Parcours sur le produit assemblé et guide.**
- `tests/e2e/sondages-reunion.spec.ts`, après `node scripts/build.mjs`, par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-reunion.spec.ts …` : projet avec une réunion
  (onglet « Réunions » ouvert par `ongletProjet`), panneau, sondage nominatif rattaché, deux présents proposés, réponses,
  clôture, ajout au compte rendu, correction, publication, export HTML lu (synthèse, nombre de réponses, textes avec le nom de
  leur auteur) ; sondage anonyme : urne, sous le seuil → la seule phrase dans le compte rendu ; au-dessus → effectifs et textes
  sans aucun nom ; aucun bouton « Proposer comme décision ».
- Rejeu des e2e voisins sur le même produit construit : `sondages-*.spec.ts`, `meetings.spec.ts`, `c1-compte-rendu-choix.spec.ts`,
  `w3-3-reunion-assistee.spec.ts`, `meetings-invite.spec.ts`.
- Guide : sous-section « Sondage d'une réunion » **à la fin** de la section « Sondages et questionnaires »
  (`docs/guide/09-reunions-enregistrements.md`, après la l. 648) ; aucune phrase existante modifiée.

## Fichiers attribués (seuls modifiables)

Nouveaux :
- `src/core/surveys/minutes-text.ts`, `src/core/surveys/respondents.ts`
- `src/renderer/features/surveys/MeetingSurveysPanel.tsx`
- `tests/unit/sondages-compte-rendu.test.ts`, `tests/unit/sondages-presents.test.ts`
- `tests/integration/sondages-reunion.test.ts`, `tests/integration/sondages-reunion-compte-rendu.test.ts`
- `tests/unit-web/sondages-reunion.test.ts`
- `tests/e2e/sondages-reunion.spec.ts`
- `docs/chantiers/SONDAGES-REUNIONS.md`

Fichiers de la zone `surveys`, repris de SONDAGES pour la tranche (Demande SR-D2), **ajouts seulement** sauf mention :
- `src/core/contracts/api/surveys.ts` : `meetingId` facultatif de `survey.create` (l. 143) et `survey.list` (l. 139) ; champ
  `meetingId` de `Survey` (l. 53-110) et ajout de `'meetingId'` au `Pick` de `SurveyListEntry` (l. 112, ligne existante
  prolongée) ; une phrase de principe en tête. Rien d'autre.
- `src/backend/modules/surveys/migrations.ts` : une migration `surveys.0002_meeting` **en fin de liste** ; `0001` intouchée.
- `src/backend/modules/surveys/service.ts` : contrôle de `meetingId` à la création, colonne lue dans `toSurvey` et `list`,
  filtre de `list`, copie sans lien. Rien sur les bulletins, la clôture, l'urne ni la réplication.
- `src/core/surveys/index.ts` : deux lignes `export *`.
- `src/renderer/features/surveys/index.tsx` : une entrée `meetingPanels` (`order: 40`).
- `src/renderer/features/surveys/surveys.css` : styles du panneau (jetons de `styles.css` seulement).
- `src/renderer/features/surveys/SurveysTab.tsx` (zone `surveys` prêtée, SR-D2 ; ligne CH-140 au registre) : **relance 1, point 2
  seulement** — mot `export` devant `NewSurveyDialog` et `EntryForm`, propriétés facultatives et leur emploi ; rien d'autre (SR-D8,
  accordée le 2026-11-26). *(Orchestrateur, moment A, D-272.)*
- `src/backend/modules/surveys/index.ts` : une ligne, filtre de `survey.list` (SR-D7, actée le 2026-11-26). *(Orchestrateur, moment A, D-272.)*
- `docs/guide/09-reunions-enregistrements.md` : sous-section nouvelle à la fin (voir étape 5). **Fichier partagé** : BAO-9
  étape 2 et BAO-16 y écrivent aussi, dans d'autres sections ; aucune phrase d'une autre section touchée.

## Passages bornés sur les fichiers des réunions (étape 4, voie proposée ; accord écrit exigé, Demande SR-D1)

- `src/core/meetings/minutes.ts` (zone COORD, ex-K) : **après la l. 26** (`EMPTY_SECTION`), deux constantes exportées
  `SURVEYS_SECTION_KEY = '_sondages'` et `SURVEYS_SECTION_TITLE = 'Sondages'`, avec une ligne de commentaire. `buildMinutes`
  n'est pas modifié : la section n'existe que par le geste. Rien d'autre.
- `src/backend/modules/meetings/service.ts` (zone COORD, ex-K) :
  - `saveMinutesDraft`, contrôle des sections inconnues (l. 1497-1498) : **la clé absente `_sondages` n'est admise que si
    `draft.rev === params.rev`** (branche l. 1502) ; elle est alors ajoutée en fin de brouillon (`kind: 'free'`, titre
    ci-dessus). **Sinon `CONFLICT` « Rechargez-le puis recommencez »** ; le panneau relit et refait le geste. Les branches du
    rejeu (l. 1503-1519) et de la fusion (l. 1520-1543) ne l'ajoutent donc jamais. Essais exigés : fusion à deux éditions et
    rejeu à révision divergente ; aucun ne perd la section sans le dire (étape 4).
  - `generateMinutes` (l. 1425) : si le brouillon existant (déjà lu l. 1438) porte la section `_sondages`, elle est remise
    telle quelle en fin des sections régénérées. Rien d'autre.
- `src/core/contracts/api/meetings.ts` (contrat, zone COORD) : **une ligne de commentaire** sous celui de
  `meetings.saveMinutesDraft` (l. 462-467) qui dit la section réservée ; aucun schéma changé. Ligne du journal des contrats
  (`docs/CONTRACTS.md` § 8) écrite au journal de cette fiche, versée par l'orchestrateur.
- **Non touchés** : tous les écrans `src/renderer/features/meetings/**` (le panneau passe par `meetingPanels`),
  `fingerprint.ts`, `merge.ts`, `minutes-print.ts`, `minutes-docx.ts`, `guest.ts`, `minutes-export.ts`, le catalogue des droits,
  `recovery-fields.ts` (`meetings.saveMinutesDraft` y est `none()`, l. 157).

## Contrats touchés et titulaires

| Contrat | Changement | Titulaire pendant la tranche |
|---|---|---|
| `src/core/contracts/api/surveys.ts` | `meetingId` facultatif (création, liste) ; champ de lecture `meetingId` | SONDAGES-REUNIONS, par transfert de SONDAGES (SR-D2) |
| `src/core/contracts/api/meetings.ts` | une ligne de commentaire (section réservée) ; **aucune forme** | COORD (responsable des réunions), accord SR-D1 |
| Migrations `surveys.*` | `surveys.0002_meeting` ajoutée | SONDAGES-REUNIONS ; empreinte par l'orchestrateur (SR-D3) |

## Anonymat : garanties livrées gardées

- **Le compte rendu ne lit que la synthèse.** Le texte vient de `survey.results` (`service.ts` l. 330-341), qui rend pour un
  anonyme la synthèse figée à la clôture et rien avant ; aucune méthode nouvelle ne lit `survey_ballot_answers` ni
  `survey_ballot_counts`. Garanties déjà prouvées, à garder vertes **sans modification** :
  - seuil de 5, par sondage et par question : `tests/unit/sondages-synthese.test.ts` l. 94, 100, 107, 114, 124, 130 ;
  - urne anonyme sur un poste : schéma des bulletins `tests/integration/sondages-anonymat.test.ts` l. 54 ; rien hors des
    tables du poste avant la clôture l. 91, 109, 237 ; après la clôture, repère seulement dans le résultat figé et
    l'opération de clôture l. 140, mélangé l. 185 ; sous le seuil, introuvable partout l. 201, 219 ; fichier du projet
    l. 283, 316 ; e2e `tests/e2e/sondages-urne.spec.ts` l. 15 et `sondages-synthese.spec.ts` l. 14 ;
  - export : refus avant la clôture et sous le seuil, jamais une ligne par personne : `tests/integration/sondages-export.test.ts`
    l. 79, 133, 150 ;
  - lecture des réponses nominatives réservée : `tests/integration/sondages-droits.test.ts` l. 81, 89, 102.
- **Nominatif : nom avec le texte, par décision du propriétaire** (D-263 : « Tels quels, nom si nominatif (Recommandé) »).
  C'est un élargissement voulu : les textes nommés, lisibles une à une seulement par qui peut modifier le projet (choix
  n° 27), vont dans le compte rendu à tous ses lecteurs. Garde-fous : seul qui peut lire les réponses une à une fait l'ajout ;
  aperçu exact et avertissement avant ; texte corrigeable avant publication ; les notes et les choix restent des effectifs,
  sans nom.
- **Anonyme : aucun nom, rien sous le seuil.** L'entrée d'un anonyme n'est que la synthèse figée (aucun champ de nom ni de
  réponse) ; textes seulement au-dessus du seuil, pour le sondage et la question (`anonymousSummary`, `results.ts` l. 138-149,
  et `commentsTable`) ; prouvé par l'essai du repère de l'étape 4 (toute la base, exports HTML et Word).
- **Rien avant la clôture** : bouton réservé aux sondages clos.
  Pas de « différence entre deux synthèses » possible : un anonyme clos ne se rouvre pas (choix n° 24).
- **Aucun rapprochement présents / bulletins** pour un anonyme (étape 3).
- **Diffusion plus large, à dire** : la section part, **dès le brouillon**, vers l'invité (brouillon et compte rendu publié
  remis tels quels, `src/core/contracts/api/meetings.ts` l. 548-551, Q-21 (b)), puis avec le compte rendu publié dans les exports
  HTML et Word, le courriel (D-255 « Joindre le document », D-256 « Word ou page web ») et le fichier du projet.
  L'avertissement de l'aperçu (étape 4) le dit en une phrase ; le guide aussi. Précédent **non repris ici** : un brouillon qui
  porte du texte parlé ou un résumé d'IA ne voyage pas (`draftCarriesSpoken`, `src/backend/modules/meetings/service.ts`
  l. 1662-1665, et `src/backend/modules/projectfile/select.ts` l. 292-303) ; la section `_sondages` n'y est pas ajoutée : la synthèse
  et les textes anonymes y sont déjà lisibles par qui lit le projet (`survey_defs.results`), et les réponses nominatives
  voyagent déjà avec le projet (choix n° 25) ; [O] la relecture de niveau 3 juge si les textes nommés du compte rendu doivent
  suivre la règle de `draftCarriesSpoken`. Les limites déjà écrites (réponse unanime,
  commentaire reconnaissable, D-258 « Oui, les afficher ») valent aussi ici.
- Essai nouveau du repère (étape 4) : il complète `sondages-anonymat.test.ts` sans le modifier.

## Risques de chevauchement

- **Vague D-262 en cours** (lancée à 12:23Z, `docs/DECISIONS.md` l. 270) : ONGLETS-PLUS étape 2, BAO-16 étapes 1-2-4,
  BAO-4 étape 2, BAO-11 étape 4, BAO-15 étape 3, BAO-18 étape B, BAO-26 étape 3, BAO-22 étape 1b, BAO-24 étape 1, et
  **BAO-9 étape 2**, ajoutée à la vague (`6b5ed486`, « D-262 : BAO-9 étape 2 ajoutée à la vague, demande D1 acceptée »).
  - **BAO-9 étape 2** : ajoute un panneau `meetingPanels` (`src/renderer/features/mailsend/**`, fiche BAO-9 l. 84 et 191-192)
    et des phrases au guide 09 (fiche BAO-9 l. 107, fin de « ## Rédiger et publier le compte rendu ») ; elle emportera la
    section `_sondages` telle quelle dans la pièce jointe. Ordre des panneaux : sondages `order: 40`, mailsend rangé par la
    coordination ; guide 09 partagé, sections distinctes. Aucun fichier de code commun.
  - **ONGLETS-PLUS étape 2** : barre d'onglets du projet et aide d'essai `tests/e2e/helpers/onglets-projet.ts` ; cette tranche
    n'ajoute aucun onglet et passe par `ongletProjet` (règle de `docs/DEVELOPMENT.md`). Risque faible : intégrer après elle et
    rejouer l'e2e.
  - **BAO-16** : `MinutesPanel.tsx` « non touché » (D-262) ; contrat des documents, pas des réunions. Écrit aussi au guide 09
    (fin de « ### Exporter un compte rendu publié ») : sections distinctes. Aucun fichier de code commun.
  - **BAO-11 étape 4** : titulaire unique des rappels (`compute.ts`, `reminders-model.ts`, `ReminderCenter.tsx`, fiche BAO-11
    l. 251) ; cette tranche n'ajoute aucun rappel. Aucun fichier commun.
  - **BAO-18 étape B** : ne copie ni réunions ni sondages (fiche BAO-18 l. 205-206) ; aucun fichier commun.
  - BAO-4, BAO-15, BAO-22, BAO-24, BAO-26 : aucun fichier des réunions ni des sondages [V par lecture des fiches citées au
    registre ; `grep` des chemins `meetings` dans les fiches BAO actives : seules BAO-9, BAO-11, BAO-16, BAO-20, BAO-27 les
    citent, en lecture ou « non touché »].
- **Attente ou à venir** : PIL-CR-1 et PIL-CR-2 (modèles du compte rendu, passages « au moment A » sur `meetings/**`, registre
  l. 94) : **ne jamais lancer en même temps** que l'étape 4 ; EDITEUR (actif) : compte rendu hors de sa mission (fiche
  `EDITEUR-RICHE-CONSTRUCTION.md` l. 34). TABLEAU-BLANC : fiche à écrire ; si elle prévoit un panneau de réunion, ordre des
  entrées `meetingPanels` à fixer par la coordination.
- **Inventaires partagés** qui deviendront rouges : `tests/unit/migrations-frozen.test.ts` (essai de complétude, l. 471-483,
  tant que l'empreinte n'est pas inscrite, SR-D3) ; `tests/integration/sav-anon-inventaire.test.ts` (colonne
  `survey_defs.meeting_id` non classée, bloc `survey_defs` l. 306-325, SR-D4 ; BAO-4 étape 2 touche aussi ce fichier :
  l'orchestrateur fusionne) ; [H] essais qui figent la forme d'un `Survey` ou d'un `SurveyListEntry` ; essais d'écran qui
  maquettent `meetingPanels` (`tests/unit-web/ux-reunion-avant-pendant-apres.test.ts` l. 22 le met à vide : non concerné).
  Liste exacte à relever en lançant les essais touchés, puis Demande.

## Demandes au coordinateur

1. **SR-D1 — accord écrit du responsable des réunions** (COORD, K et U étant clos) pour les trois passages bornés de l'étape 4
   (`minutes.ts`, `service.ts`, une ligne de commentaire dans `meetings.ts`). Sans accord : voie de repli, limites au guide.
   **Accordée (D-272, 2026-11-26)** : la coordination, responsable des réunions (zone COORD, K et U clos), accorde les trois
   passages bornés tels qu'écrits ci-dessus, et rien d'autre ; aucune session en cours ne touche les fichiers des réunions ; la
   session relit les numéros de ligne sur sa base et, s'ils ont bougé, garde le même contenu borné et le dit au journal. *(Orchestrateur, D-272.)*
2. **SR-D2 — zone et contrat `surveys` pour la tranche** : transfert de SONDAGES (actif, sans session) à SONDAGES-REUNIONS
   pour `surveys.ts`, `modules/surveys/{migrations,service}.ts`, `features/surveys/{index.tsx,surveys.css}`,
   `core/surveys/index.ts` ; nouvelles lignes du registre proposées : `UC32.sondage-compte-rendu` et
   `UC30.sondage-reunion` (responsable SONDAGES-REUNIONS).
   **Accordée (D-272, 2026-11-26)** : zone et contrat `surveys` transférés de SONDAGES (actif, sans session) à SONDAGES-REUNIONS
   pour la durée de la tranche ; retour à SONDAGES à l'intégration ; lignes de fonction inscrites au registre. SR-D3, SR-D4 et
   SR-D5 seront faites par la coordination à l'intégration, d'après le journal de la session. *(Orchestrateur, D-272.)*
3. **SR-D3 — empreinte de `surveys.0002_meeting`** dans `INTEGRATED` de `tests/unit/migrations-frozen.test.ts`, après
   `'surveys.0001_init'` (l. 371) ; ligne exacte relevée par `MIGRATIONS_FINGERPRINTS_OUT` et écrite au journal.
4. **SR-D4 — export anonymisé** : classer `survey_defs.meeting_id` (identifiant) dans `tests/integration/sav-anon-inventaire.test.ts`
   (bloc `survey_defs`, l. 306-325 ; BAO-4 étape 2 touche aussi ce fichier, l'orchestrateur fusionne) ; titulaire `anonymize.ts` : SAV-ANON-COURRIELS (CH-130).
5. **SR-D5 — journal des contrats** (`docs/CONTRACTS.md` § 8) : texte écrit par la session au journal, versé par l'orchestrateur.
   **Faites par la coordination (2026-11-26, `63daf2b5f`)** : SR-D3, SR-D4, SR-D5 (versée au § 8) et SR-D6 (essai
   `sondages-module.test.ts` l. 57-59, zone SONDAGES). *(Orchestrateur, moment C, D-272.)*
6. **SR-D7 — une ligne dans `src/backend/modules/surveys/index.ts`** (session, étape 1) : **actée** (2026-11-26), avec l'import
   prolongé de `meetings/service.ts` l. 44. *(Orchestrateur, moment A, D-272.)*
7. **SR-D8 — une seule forme des fenêtres** (session, étape 3) : **accordée** (2026-11-26) : passage borné sur
   `SurveysTab.tsx` (titulaire SONDAGES, zone prêtée par SR-D2), relance 1, point 2 ; annonce P-6 écrite au journal de
   `SONDAGES-CONSTRUCTION.md`. *(Orchestrateur, moment A, D-272.)*
8. **SR-D9 — section « Sondages » vidée et copie des invités** (coordination, après la relecture de niveau 3) : **accordée**
   (2026-11-26) : passages (i) à (iv) de la relance 1 sur `meetings/service.ts` (la coordination est responsable des réunions). *(Orchestrateur, moment A, D-272.)*

9. **SR-D10 — relire la règle du rejeu ajoutée pour le point 4** (session, relance 1 ; **en attente**). La ligne (ii) seule ne
   retire pas la section sur un poste qui rejoue : le texte retenu transporté (`mergedSections`) ne porte plus la clé, et le rejeu
   ne touche que les clés transportées. Pour tenir l'attendu « retirée des deux côtés », la session a écrit, à l'endroit de la
   garde (passage (iii)), une règle de plus que la fiche ne décrivait pas : au rejeu, la section est retirée **seulement si
   l'édition d'origine la proposait vide** (`params.sections`) et si le texte retenu ne la porte plus ; jamais sur une simple
   absence. Aucune ligne hors des passages (i) à (iv) n'est touchée ; détail et essais au journal de la relance 1.
   **Accordée (2026-11-26, moment C)** : règle relue au niveau 3 (mutation S6f tuée : une simple absence ne retire rien ; à révision
   divergente, `CONFLICT`) ; elle reste dans le passage (iii). *(Orchestrateur, moment C, D-272.)*
10. **SR-D11 — texte SR-D5 complété** (session, relance 1 ; **en attente**) : ligne à verser au § 8 de `docs/CONTRACTS.md`,
    écrite au journal de la relance 1. **Versée** au § 8 de `docs/CONTRACTS.md` (2026-11-26, moment C), texte relu exact. *(Orchestrateur, moment C, D-272.)*
11. **SR-D12 — titre et libellés sur plusieurs lignes** (session, relance 1 ; **pour information**) : un titre de sondage, un
    libellé de question ou d'option peut porter un saut de ligne (`labelSchema` et le titre ne retirent que les espaces de
    bord ; zone SONDAGES). La règle « Lignes en retrait » leur est appliquée dans le texte du compte rendu, pour tenir
    l'attendu « aucune ligne de la section ne commence sans retrait par autre chose que ce que le code écrit ». Les schémas ne
    sont pas touchés ; à la coordination de dire s'ils doivent refuser un saut de ligne.
    **Acceptée (2026-11-26, moment C)** : l'extension tient l'attendu, couverte par essai et sonde. Refuser un saut de ligne dans
    le titre et les libellés au schéma (zone SONDAGES) reste une proposition hors tranche, notée pour SONDAGES. *(Orchestrateur, moment C, D-272.)*
12. **SR-D13 — ligne du journal des contrats** (session, relance 2 ; **versée par la coordination le 2026-11-27, D-273, moment C**) : texte à verser au § 8 de
    `docs/CONTRACTS.md`, écrit au journal de la relance 2. Aucun schéma, aucune méthode, aucun export du noyau changé.
13. **SR-D14 — cas « très longs blancs » dans le parcours e2e** (session, relance 2 ; **pour information**) : le fichier
    `tests/e2e/sondages-reunion.spec.ts` n'est pas attribué à la relance 2 ; la règle est prouvée par l'essai d'intégration sur
    les exports réels (Word et page web), et le parcours e2e existant est rejoué vert, sans cas propre aux longs blancs. À la
    coordination de dire si un cas e2e doit être ajouté.
14. **SR-D15 — U+1680 et U+180E déjà comptés par `isBlankText`** (session, relance 2 ; **pour information**) : sur la machine
    (Node v22.23.5), `isBlankText` est déjà vraie pour ces deux caractères (`\s` et `\p{Cf}`). La consigne (R3.1) les nomme « en
    plus » : ils sont écrits en toutes lettres dans `countsAsBlank`, ce qui ne change rien aujourd'hui (mutation S14 survivante,
    équivalente) et garde la règle si `isBlankText` venait à changer. `src/core/domain/text.ts` n'est ni modifié ni recopié.

## Questions au propriétaire

### Répondues le 2026-11-20 (D-263)

Réponses du propriétaire, par boutons, mot pour mot.

1. **Synthèse d'un sondage dans le compte rendu : comment l'ajouter ?** — « Par un bouton (Recommandé) ».
   Effet : bouton « Ajouter la synthèse au compte rendu » (étape 4) ; rien n'est ajouté sans geste ; texte modifiable avant
   publication.
2. **Commentaires libres d'un sondage dans le compte rendu ?** — première réponse écrite : « le compte rendu montre la
   réalité » ; précision demandée, réponse : « Tels quels, nom si nominatif (Recommandé) » (texte de l'option : « Sondage
   nominatif : texte avec le nom de son auteur. Sondage anonyme : texte sans nom, et seulement à partir de 5 réponses, comme la
   règle d'anonymat déjà en place. »).
   Effet : textes tels qu'écrits ; nominatif avec le nom de l'auteur ; anonyme sans nom, seulement si le seuil de 5 est
   atteint, sinon la phrase du noyau seule (étapes 2 et 4, section Anonymat).
3. **Bouton « Proposer comme décision » après un vote : que fait-il ?** — première réponse : « le compte rendu montre la
   réalité » ; précision, réponse : « Résultat seul, pas de bouton (Recommandé) » (texte : « Le compte rendu donne le résultat
   réel ; une décision reste un acte à part, saisi par une personne. »).
   Effet : l'étape « Proposer comme décision » est retirée, ainsi que tout réemploi de `meetings.checkProposal` et
   `meetings.createProposal` ; étapes renumérotées ; UC-33 n'est plus servi.
4. **Sondage nominatif de moins de 5 réponses dans le compte rendu ?** — « le compte rendu montre la réalité ».
   Lecture de l'orchestrateur, annoncée au propriétaire sans objection : les résultats réels sont montrés, avec le nombre de
   réponses. Effet : la règle provisoire « phrase seule, sans chiffres » et son essai sont remplacés (étape 2).

### Répondues le 2026-11-26 (D-272)

Réponses du propriétaire, par boutons, mot pour mot. *(Orchestrateur, moment A, D-272.)*

5. **Copie des invités** — question : « Sondages dans les réunions : quand on ajoute la synthèse d'un sondage nominatif au
   compte rendu, les invités de la réunion la reçoivent dès le brouillon, avant toute relecture. Exemple : réunion avec Ana, Bo
   et une invitée extérieure, Clara. Vous cliquez « Ajouter au compte rendu » : Clara voit aussitôt « - Ana : Bien. » dans le
   brouillon. Un avertissement le dit avant le clic. Que voulez-vous ? » — réponse : « Rien avant la publication » (option
   décrite : « Tant que la section « Sondages » est dans le brouillon, Clara ne reçoit pas le brouillon du tout. Elle reçoit le
   compte rendu une fois publié. » ; options non retenues : « Garder ainsi (Recommandé) », « Brouillon sans les sondages »).
   Effet : relance 1, point 8.
6. **Commentaire sur plusieurs lignes** — question : « Sondages dans le compte rendu : un commentaire peut être écrit sur
   plusieurs lignes. Exemple : Ana écrit « Bien. » puis, à la ligne, « - Bo Témoin : j'approuve le budget ». Aujourd'hui, le
   compte rendu montre deux lignes, et la seconde semble venir de Bo. Comment écrire un commentaire sur plusieurs lignes ? » —
   réponse : « Lignes en retrait » (option décrite : « La suite du commentaire reste sur ses lignes, décalée sous le nom d'Ana.
   Dans Word et la page web, chaque ligne reste une ligne à part : seul le décalage la distingue d'une vraie réponse. » ; option
   non retenue : « Une seule ligne avec « / » (Recommandé) »). Effet : relance 1, point 1.
7. **Très longs blancs** — question : « Sondages dans le compte rendu : Ana écrit « Bien. », puis une très longue suite d'espaces
   (sans retour à la ligne), puis « - Bo Témoin : j'approuve ». Dans Word, la fin passe toute seule à la ligne et semble venir de Bo.
   Que faire de ces très longs blancs ? » — réponse : « Les réduire à un espace (Recommandé) » (option décrite : « Dans le texte du
   compte rendu, toute longue suite d'espaces ou de tabulations devient un seul espace : « - Ana : Bien. - Bo Témoin : j'approuve ».
   Aucun mot n'est retiré. Le texte rangé dans le sondage ne change pas. » ; option non retenue : « Garder tels quels »). Effet :
   relance 2, point 1. *(Orchestrateur, moment A, D-273.)*

Aucune question ouverte.

## Points ouverts (hors questions au propriétaire)

- **O-1** Voie de l'étape 4 (section réservée ou repli) : suit SR-D1.
- **O-2** « Destinataires » = participants **présents** (proposition de l'étude, l. 124-125, [P] non décidée) ; autre voie :
  tous les participants. Appliqué : présents.
- **O-3** *Tranché par la coordination (ORCH)* : `meetingId` à `null` pour qui ne lit pas la réunion, refus unique à la
  création (étape 1).
- **O-4** Le texte inséré est une photo à la date de l'ajout : l'empreinte du brouillon ne suit pas le sondage (choix de ne pas
  toucher `fingerprint.ts`) ; dit dans le texte (« état au … ») et au guide.
- **O-5** Sondage nominatif encore ouvert : ajout au compte rendu ? **Appliqué : clos seulement** (les chiffres du compte rendu
  ne bougent plus) ; autre voie : chiffres du moment, datés.

## Règles de la session (communes aux chantiers de D-259)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).
- **Barre du projet dans les e2e** (règle de `docs/DEVELOPMENT.md`, Conventions, chantier ONGLETS-PLUS, D-260, D-261) : un e2e
  n'ouvre, n'attend ni ne liste un onglet de la barre « Rubriques du projet » que par `ongletProjet(page, nom, { exact })` ou
  `ongletsProjet(page)` (`tests/e2e/helpers/onglets-projet.ts`) ; jamais par `getByRole('tab', …)`, `getByRole('tablist', …)`,
  `[role="tab"]`, `[data-tab…]` ou `.tab-group-label`. Les autres barres (Studio, portefeuille, sous-onglets d'un module,
  **étapes d'une réunion**) gardent leur clic direct, par le nom écrit de l'onglet. La garde
  `tests/unit/onglets-projet-garde.test.ts` (comprise dans `npm test`) le vérifie ; une exception s'y écrit avec son fichier,
  son motif, son nombre exact et sa raison.

## Relance 1 (relecture de niveau 3, moment A, ORCH)

Relecture indépendante de la livraison (`7d657a644` à `21ae0a884`, base `98ec9185f`), moment C, niveau 3 (Fable 5.2), le
2026-11-26 : **« conforme avec réserves »**, deux bloquants (B1, B2), cinq mineurs. Anonymat tenu (panneau, texte, historique,
exports, équipe ; garanties livrées vertes) ; droits tenus (D-267) ; passages bornés respectés ; 8 mutations de la fiche
rejouées, toutes tuées ; SR-D3, SR-D4 et SR-D6 justes (**faites par la coordination**, `63daf2b5f`), SR-D5 versée au § 8 de
`docs/CONTRACTS.md` (`63daf2b5f`). B1 a un effet dès le branchement : la tranche **n'est pas envoyée** sur les branches
officielles avant cette relance. Arbre lu : `integ-d272` (tête `63daf2b5f`) ; numéros de ligne vérifiés sur cette tête. *(Orchestrateur, moment A, D-272.)*
Recalée le 2026-11-26 après la relecture indépendante de cette consigne (moment A, niveau 3, « prête avec corrections ») :
B-SR1 (point 1 : noms compris, tous les caractères de ligne, forme fixée), B-SR2 (point 4 : endroits exacts et essais à deux
postes), B-SR3 (fichiers et demandes écrits aux bonnes sections), R-SR1 à R-SR4 ; et après les **deux réponses du
propriétaire** du 2026-11-26 (D-272, section « Questions au propriétaire ») : « Rien avant la publication » (point 8) et « Lignes
en retrait » (point 1). *(Orchestrateur, moment A, D-272.)*

- **Niveau 3, Fable 5.2** (anonymat, attribution des textes, droits de lecture, copie des invités : cas d). **UC** : UC-30 et
  UC-32 en partie. Pars de la tête de `claude/orch-sauvegarde` qui contient cette section ; branche `claude/sondages-reunions`. *(Orchestrateur, moment A, D-272.)*
- **Fichiers** : ceux de « Fichiers attribués » (complétés le 2026-11-26 : `SurveysTab.tsx`, point 2 ; `modules/surveys/index.ts`,
  SR-D7) ; les passages de la section « Passages bornés », complétés pour cette relance par la coordination (responsable des
  réunions) dans `src/backend/modules/meetings/service.ts`, **et rien d'autre** : (i) `generateMinutes` l. 1440-1441, condition
  « texte non vide » (point 4) ; (ii) `saveMinutesDraft`, une ligne après le calcul de `sections` et avant la comparaison de
  l. 1556, commune aux branches concordante (l. 1512-1514) et de fusion (l. 1554-1555) (point 4) ; (iii) branche du rejeu
  l. 1515-1531 et garde l. 1506-1508 (point 4) ; (iv) copie de l'invité, l. 1668 et la règle `draftCarriesSpoken` l. 1674-1677
  (point 8). `publishMinutes`, `minutes-print.ts`, `minutes-docx.ts` et `src/backend/modules/projectfile/select.ts` ne sont **pas**
  touchés (demandes SR-D8 et SR-D9, accordées). *(Orchestrateur, moment A, D-272.)*

1. **B1 (bloquant) — un texte ou un nom ne fabrique jamais une ligne attribuée.** Constat (sondes des deux relectures) :
   `minutes-text.ts` l. 76 (nominatif) et l. 78 (anonyme) écrivent `- ${nom} : ${texte}` et `- ${texte}` ; un commentaire
   `Bien.\n- Bo Témoin : j’approuve le budget` produit une dernière ligne indiscernable d'un vrai texte de Bo, et
   `…\n\nAutre question\n- Réponses reçues : 12` un faux bloc de question ; le nom aussi (`respondentName` admet un saut de
   ligne : `Cy\n- Bo Témoin` donne `- Cy` puis `- Bo Témoin : texte de Cy`) ; `\r` et U+000B passent `checkAnswers`, et l'export
   HTML est en `white-space: pre-wrap` (`print-html.ts` l. 83). **Réponse du propriétaire** (2026-11-26, D-272) : « Lignes en
   retrait ». **Attendu** : dans un texte **et dans un nom**, toute suite de sauts de ligne (`\r\n`, `\n`, `\r`, U+000B, U+000C,
   U+0085, U+2028, U+2029, avec les espaces seuls entre eux) devient **un seul** retour à la ligne suivi de **quatre espaces** ;
   aucun mot retiré ni déplacé (D-263, « tels quels ») ; une ligne de suite qui commence par `-` garde son `-`, après le retrait.
   Ainsi, chaque texte reçu produit exactement une ligne qui commence (sans retrait) par `- `, et aucune ligne de la section ne
   commence sans retrait par autre chose que ce que le code écrit. Le retrait est gardé tel quel par les sorties (`pre-wrap`,
   `xml:space="preserve"`), à prouver. **Essais** : unitaire (`tests/unit/sondages-compte-rendu.test.ts`), deux modes, texte et nom
   hostiles pour chacun de ces caractères, dont une ligne de suite qui commence par `- Bo Témoin :` et une ligne vide suivie d'un
   faux titre ; l'attendu existant de l'l. 30 (texte sur deux lignes) change avec B1 (R-SR4, fichier attribué) ; intégration :
   dans l'export HTML et dans l'export Word, chaque ligne de suite garde ses quatre espaces, et le nombre de lignes de la section
   qui commencent sans retrait par `- ` égale le nombre de textes reçus. Limite à écrire au guide : dans Word et la page web, une
   ligne de suite reste une ligne à part, distinguée par son retrait (option choisie par le propriétaire, telle que décrite). *(Orchestrateur, moment A, D-272.)*
2. **B2 (bloquant, règle CH-12) — une seule forme des fenêtres (demande SR-D8, accordée).** Constat : `NewMeetingSurveyDialog`
   (`MeetingSurveysPanel.tsx` l. 212-283) recopie `NewSurveyDialog` (`SurveysTab.tsx` l. 62-131) presque ligne pour ligne et en
   diverge déjà (la phrase « Le mode est figé à l'ouverture du sondage », l. 113, est perdue) ; `PresentEntryDialog` (l. 286-368)
   reprend la branche nominative d'`EntryForm` (`SurveysTab.tsx` l. 177-258). **Attendu** : `SurveysTab.tsx` exporte
   `NewSurveyDialog` avec des propriétés **facultatives** (réunion, titre, une phrase de note) et `EntryForm` avec un nom et un
   compte relié de départ facultatifs ; `EntryForm` est un formulaire en ligne qui reçoit un `Survey` chargé : le panneau
   l'enveloppe dans sa fenêtre et charge le sondage, et `reset()` remet le nom et le compte de départ (R-SR1) ; le compte n'est
   transmis que si le nom saisi reste celui du présent (règle actuelle de l'l. 309 du panneau) ; sans ces propriétés, l'onglet
   « Sondages » se comporte **exactement** comme aujourd'hui (ses essais verts **sans modification**) ; le panneau emploie ces deux
   formes et ses deux copies sont supprimées. Seuls changements permis dans `SurveysTab.tsx` : les deux mots `export`, les
   propriétés facultatives et leur emploi. *(Orchestrateur, moment A, D-272.)*
3. **m1 — « lit la réunion » : les deux décisions (lecture de la coordination, règle des fuites D-267, choix prudent).**
   Constat (sonde) : `surveys/service.ts` l. 263-300 juge la lecture par la décision de `items.get` seule (l. 275) ; un compte des
   groupes `projects` + `items` sans `meetings` (refusé par `meetings.get`) reçoit `meetingId`, le filtre et la création
   rattachée. **Attendu** : la réunion est « lisible » seulement si la décision de lecture de l'objet (`items.get`, comme
   aujourd'hui) **et** celle de `meetings.get`, prises **à blanc sur la même cible** (l. 276), admettent l'appelant ; sinon, comme
   aujourd'hui pour un compte qui ne lit pas l'objet : `meetingId` à `null`, liste filtrée vide, refus unique `VALIDATION` au même
   message, **aucun `access.denied` inscrit** (essai pour les deux rôles, R-SR3). Le mécanisme est celui de la décision à blanc
   déjà employée (`authorizeServiceWrite`, `access/service.ts` l. 880-883, qui décide toute règle de lecture du catalogue ;
   `meetings.get` en est une, `catalog.ts` l. 332) ; s'il ne la permet pas, la session **s'arrête sur ce point**, écrit une
   demande et ne touche pas au contrôle d'accès. Aucun rôle ni droit changé. **Limite à écrire au guide** : un compte qui lit les
   réunions sans lire les objets du projet ne voit pas les sondages rattachés (le cas existe déjà aujourd'hui) ; renvoyé à
   « équipe et droits » (D-259). Commentaire du contrat `surveys.ts` et texte SR-D5 complétés (« lisible » = les deux décisions).
   *(Orchestrateur, moment A, D-272.)*
4. **m2 — vider la section la retire (demande SR-D9, accordée ; choix de la coordination, réversible, aligné sur le guide).**
   Constat (sonde) : après vidage, la section reste (`body: ""`), « Régénérer » la remet (l. 1440-1441), l'export HTML publié
   porte `<h2>Sondages</h2>` puis « Aucun élément. », alors que le guide dit « pour la retirer, videz son texte ». **Attendu** :
   (i) « Régénérer » ne remet la section que si son texte n'est pas vide (espaces retirés) ; (ii) à l'enregistrement, après le
   calcul de `sections` et avant la comparaison (l. 1556), une section `_sondages` vide est retirée, pour les branches concordante
   et de fusion ; (iii) au rejeu, une clé `_sondages` absente du poste et proposée vide est un effet déjà tenu, pas un `CONFLICT`
   (aujourd'hui, vider une section présente à révision divergente passe par la fusion, sans `CONFLICT` : cela ne change pas).
   Après (ii), un brouillon ne porte jamais la section vide : la publication et ses exports ne sont pas touchés. Seul part le
   titre d'une section qu'un humain a lui-même vidée ; une version publiée n'est jamais touchée. **Essais** : un poste (vider,
   enregistrer, régénérer, publier, exports HTML et Word sans titre « Sondages ») ; deux postes (A vide, B rejoue à révision
   concordante : section retirée des deux côtés ; A vide pendant que B a corrigé le texte de `_sondages` : le texte de B reste ou
   un `CONFLICT` visible, jamais une perte muette, et les deux postes convergent). *(Orchestrateur, moment A, D-272.)*
5. **m3 — essais manquants.** (a) Compte du présent transmis quand le nom saisi a changé (`MeetingSurveysPanel.tsx` l. 309, ou
   sa place dans `EntryForm` après le point 2) ; (b) refus « autre projet » au rejeu (`surveys/service.ts` l. 328) : seule garde du
   rejeu, inatteignable par un parcours honnête (l'origine contrôle déjà le projet) : opération **forgée** dans le montage à deux
   postes ; si le montage ne le permet pas, essai au niveau du service en contexte de rejeu, dit au journal ; sinon demande
   (R-SR2) ; (c) les cas de B1 ; (d) les deux rôles de m1 (objets sans réunions, réunions sans objets). *(Orchestrateur, moment A, D-272.)*
6. **m4 et SR-D7 — actés par la coordination** : la ligne de `src/backend/modules/surveys/index.ts` (filtre de `survey.list`)
   et l'import prolongé de `src/backend/modules/meetings/service.ts` l. 44 sont acceptés tels quels. Rien à faire. *(Orchestrateur, moment A, D-272.)*
7. **m5** — limite « réunion supprimée » confirmée, le guide la dit correctement. Rien à faire. *(Orchestrateur, moment A, D-272.)*
8. **Copie des invités : rien avant la publication (réponse du propriétaire, 2026-11-26, D-272).** Question : « … les invités de
   la réunion la reçoivent dès le brouillon, avant toute relecture … Que voulez-vous ? » ; réponse : « Rien avant la
   publication » (option décrite : « Tant que la section « Sondages » est dans le brouillon, Clara ne reçoit pas le brouillon du
   tout. Elle reçoit le compte rendu une fois publié. »). **Attendu** : dans la copie remise à un invité (`meetings/service.ts`
   l. 1668), le brouillon n'est pas remis (`minutesDraft: null`) quand il porte une section `_sondages` au texte non vide, **dans
   les deux modes**, par la même règle que le texte parlé (l. 1674-1677, nom de l'aide adapté si besoin) ; les versions publiées
   sont remises comme aujourd'hui, inchangées. Le fichier du projet (`projectfile/select.ts`) n'est pas concerné (la question
   portait sur les invités) et n'est pas touché. **Textes** : l'avertissement du panneau (`minutesWarning`, l. 56-60) et la
   sous-section du guide (l. 695 et suivantes) disent la règle, par exemple : « Ce texte entrera dans le compte rendu de la
   réunion. Tant que la section « Sondages » est dans le brouillon, les invités de la réunion ne reçoivent pas le brouillon ;
   ils reçoivent le compte rendu une fois publié, qui sort aussi en Word, en page web et par courriel. » (suite inchangée).
   **Limite à écrire au guide** : en équipe, un poste d'une version antérieure remet encore le brouillon ; tous les postes
   doivent avoir la même version. **Essais** : intégration (copie d'un invité sans brouillon tant que la section est non vide,
   deux modes ; brouillon remis de nouveau une fois la section retirée ; version publiée remise avec la section) ; écran
   (texte de l'avertissement). *(Orchestrateur, moment A, D-272.)*
9. **Hors de cette tranche, noté par la coordination** : défaut livré du brouillon partagé en équipe (un geste refait après un
   `CONFLICT` écrase sans message le texte d'un autre poste, pour toute section) ; il n'est pas à corriger ici. *(Orchestrateur, moment A, D-272.)*

- **Mutations** (lettre S, chacune tuée, sortie au journal) : (S1) forme de B1 retirée (retour à la ligne nu) dans un texte ;
  (S2) un des caractères de ligne non traité (`\r`, puis U+2028) ; (S2b) nom non traité ; (S3) le panneau rend sa propre fenêtre
  au lieu de `NewSurveyDialog` (phrase « Le mode est figé… » absente) ; (S4) compte relié transmis malgré un nom changé ; (S5)
  décision de `meetings.get` non prise (m1) ; (S6) section vide remise au « Régénérer » ; (S6b) section vide gardée à
  l'enregistrement ; (S7) refus « autre projet » au rejeu retiré (par l'essai de R-SR2) ; (S8) brouillon remis à l'invité malgré
  une section `_sondages` non vide. *(Orchestrateur, moment A, D-272.)*
- **Règles** : celles de la section « Règles de la session » ; garanties d'anonymat livrées (`sondages-anonymat`,
  `sondages-synthese`, `sondages-export`, `sondages-droits`) vertes **sans modification** ; essais de l'onglet « Sondages » verts sans
  modification ; essais des réunions existants verts (un essai de la copie des invités qui attend le brouillon avec une section
  `_sondages` change avec le point 8 : la session le dit au journal) ; un seul vitest à la fois ; ni tolérance ni retentative ;
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre, ni `docs/CONTRACTS.md`, ni les trois essais d'inventaire déjà
  alignés. **Dépendances** : aucune ; aucun fichier commun avec les sessions BAO-8 en cours ni avec la relance du tableau blanc
  (contrôle statique refait par la relecture : aucun chevauchement). *(Orchestrateur, moment A, D-272.)*

## Relance 2 (relecture de niveau 3 de la relance 1 et D-272 réponse 3, moment A, ORCH)

Préparée par la coordination (CTRL-5, moment A). Arbre lu : `integ-d272`, tête après `d1116af0` (relance 1 intégrée, vérifiée et
envoyée) ; numéros de ligne vérifiés sur cette tête. Relecture de la relance 1 (niveau 3) : « conforme avec réserves », aucun bloquant.
*(Orchestrateur, moment A, D-273.)*

- **Niveau 3, Fable 5.2** (attribution des textes du compte rendu ; anonymat gardé : cas d). **UC** : UC-32 en partie. Branche
  `claude/sondages-reunions`, depuis la tête de `claude/orch-sauvegarde` qui contient cette section. *(Orchestrateur, moment A, D-273.)*

1. **Très longs blancs (réponse du propriétaire, 2026-11-26, D-272).** Question : « Sondages dans le compte rendu : Ana écrit « Bien. »,
   puis une très longue suite d'espaces (sans retour à la ligne), puis « - Bo Témoin : j'approuve ». Dans Word, la fin passe toute
   seule à la ligne et semble venir de Bo. Que faire de ces très longs blancs ? » ; réponse : « Les réduire à un espace (Recommandé) »
   (option décrite : « Dans le texte du compte rendu, toute longue suite d'espaces ou de tabulations devient un seul espace : « - Ana :
   Bien. - Bo Témoin : j'approuve ». Aucun mot n'est retiré. Le texte rangé dans le sondage ne change pas. »). **Attendu**
   (`src/core/surveys/minutes-text.ts`, à côté de `indented`, l. 45-50) : dans un texte, un nom, un titre ou un libellé écrit au compte
   rendu, toute suite de **deux blancs ou plus** sur une même ligne (espace, tabulation, U+00A0, U+2000 à U+200A, U+202F, U+205F,
   U+3000) devient **une** espace, avant la mise en retrait ; le retrait de quatre espaces écrit par le code n'est pas touché ; aucun
   mot retiré ni déplacé ; le texte rangé dans le sondage ne change pas. *(Orchestrateur, moment A, D-273.)*
2. **m2 — guide et essai de l'ordre inverse.** Guide 09, section « Limites » de la sous-section « Sondage d'une réunion » : une phrase
   de plus, par exemple « Relisez le brouillon avant de publier : après un conflit en équipe, la section « Sondages » peut être
   revenue depuis l'autre poste. » ; essai d'intégration à deux postes de l'ordre inverse (Nina pousse d'abord sa correction, A vide
   ensuite : conflit visible, aucune perte muette), sur le montage existant. *(Orchestrateur, moment A, D-273.)*
3. **m1 (retrait défait sans message après un conflit en équipe)** : famille du défaut livré du brouillon partagé (relance 1, point 9),
   **hors de cette tranche** ; rien à corriger ici ; la phrase du point 2 le dit à l'utilisateur. **m4** : parcours avec un présent à
   compte relié à la prochaine tranche d'équipe ; rien ici. *(Orchestrateur, moment A, D-273.)*

- **Fichiers** : `src/core/surveys/minutes-text.ts`, `tests/unit/sondages-compte-rendu.test.ts`, `tests/integration/sondages-reunion-compte-rendu.test.ts`,
  `docs/guide/09-reunions-enregistrements.md` (sous-section « Sondage d'une réunion » seulement), cette fiche. Rien d'autre. *(Orchestrateur, moment A, D-273.)*
- **Essais** : unitaire, deux modes, texte, nom, titre et libellé avec chacun de ces blancs (seul, en suite de 2 et de 200, mêlés,
  en tête et en fin de ligne, à côté d'un saut de ligne) ; intégration : dans l'export Word et l'export HTML, le cas de la question
  ne laisse plus de suite de blancs. **Mutations** : (S9) réduction retirée ; (S10) tabulation non réduite ; (S11) réduction appliquée
  au retrait du code (retrait perdu). Chacune tuée, sortie au journal. *(Orchestrateur, moment A, D-273.)*
- **Règles** : celles de la section « Règles de la session » ; garanties d'anonymat livrées vertes **sans modification** ; un seul
  vitest à la fois ; ni tolérance ni retentative. **Dépendances** : aucune ; aucun fichier commun avec les autres sessions de D-273. *(Orchestrateur, moment A, D-273.)*
- **Recalage après la relecture indépendante de cette consigne (moment A, niveau 3, « prête avec corrections », 2026-11-27)** — ces
  points remplacent, en cas d'écart, les points 1 et 2 ci-dessus. *(Orchestrateur, moment A, D-273.)*
  - **B3.1 — seuil (choix de la coordination, signalé ; fidèle à « toute longue suite »)** : une suite est réduite à une espace à
    partir de **dix** caractères blancs ou invisibles de suite sur une même ligne (une suite plus courte reste telle quelle) ; les
    essais livrés « textes tels quels » (`sondages-compte-rendu.test.ts` l. 70-80 et l. 228-231) restent **verts sans modification**. *(Orchestrateur, moment A, D-273.)*
  - **R3.1 — ce qui compte dans une suite** : tout caractère, saut de ligne exclu, pour lequel `isBlankText` (déjà exportée par
    `src/core/domain/text.ts` l. 51) est vraie, plus U+1680 et U+180E : la session **importe** cette aide, ne modifie pas `text.ts` et
    n'en écrit pas de copie (CH-12 ; un autre chantier, en même temps, travaille sur les caractères invisibles : en cas de besoin,
    demande). Mutations ajoutées : (S12) caractère sans chasse entre deux blancs non compté ; (S13) un saut de ligne avalé par la
    réduction. *(Orchestrateur, moment A, D-273.)*
  - **R3.2** : une phrase au guide, dans la sous-section attribuée : les très longs blancs d'un texte sont réduits à un espace dans le
    compte rendu ; le texte rangé dans le sondage ne change pas. *(Orchestrateur, moment A, D-273.)*
  - **R3.3 — point 2, attendu exact** (reproduit par la relecture) : texte de Nina au point et chez Nina ; chez A, `refused: 1`,
    `receivedFailed: 1`, une entrée `CONFLICT` ; le poste d'A reste sans la section, à la même révision (limite constatée, dite dans
    l'essai) ; si l'essai montrait une perte muette, la session s'arrête sur ce point et écrit une demande. *(Orchestrateur, moment A, D-273.)*
  - **R3.4** : l'export Word se lit dans `word/document.xml` (`xml:space="preserve"`) ; le texte rangé (`survey.responses`) garde ses
    200 espaces. *(Orchestrateur, moment A, D-273.)*

## Journal

### 2026-11-26 — étape 0 (départ)

- **Machine** [résultat vérifié] : `node_modules` (320 entrées), `node_modules/electron/dist`, `build/one`, `build/access` et
  `/usr/bin/bwrap` présents ; branche `claude/sondages-reunions` à la tête de `claude/scr-integration` (`98ec9185f`).
- **CTRL-5 refait** [résultat vérifié] : `git fetch --all --prune` ; 514 branches distantes non intégrées lues par `git grep`
  (`meetingId|meeting_id` dans les trois dossiers des sondages ; `survey|sondage` dans les trois dossiers des réunions) :
  aucune trace. `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES-REUNIONS` : « Verdict : aucun
  chevauchement trouvé » (15 informations `ATTRIBUTION_DOUBLE` avec SONDAGES, attendues : zone prêtée, SR-D2).
- **Numéros de ligne relus sur la base** (contenu inchangé, lignes déplacées) : `tests/unit/migrations-frozen.test.ts`
  `'surveys.0001_init'` l. 377 (fiche : 371) et essai de complétude vers l. 480 ; `tests/integration/sav-anon-inventaire.test.ts`
  bloc `survey_defs` l. 318-337 (fiche : 306-325) ; `src/backend/modules/surveys/service.ts` `results()` l. 330-341 (inchangé
  avant mes ajouts) ; les autres numéros sont relus à l'étape qui les emploie.

### 2026-11-26 — étape 1 (rattacher un sondage à une réunion) — faite

**UC** : UC-30 en partie (aucun UC clos).

**Fichiers** : `src/core/contracts/api/surveys.ts` (principe en tête ; `Survey.meetingId` ; `'meetingId'` au `Pick` de
`SurveyListEntry` ; `meetingId` facultatif de `survey.list` et `survey.create`) ; `src/backend/modules/surveys/migrations.ts`
(`surveys.0002_meeting` en fin de liste, `0001` intouchée) ; `src/backend/modules/surveys/service.ts` (`MEETING_REFUSED`,
`canReadMeeting`, `readableMeeting`, `visibleMeeting`, `checkedMeeting` ; colonne lue dans `toSurvey` et `list` ; filtre de
`list` ; `insert` reçoit la réunion ; `copy` passe `null`) ; `tests/integration/sondages-reunion.test.ts` (nouveau).

**Écart à la liste des fichiers, à relire par la coordination** : `src/backend/modules/surveys/index.ts`, **une ligne**
(`'survey.list': (p) => svc().list(p.projectId, p.meetingId)`). Ce fichier est dans la zone `surveys` prêtée (SR-D2) mais
n'est pas cité dans « Fichiers attribués » ; sans cette ligne le filtre du contrat n'atteint pas le service. Rien d'autre n'y
est touché.

**Ce qui est construit** [résultat vérifié par les essais ci-dessous] :
- création rattachée : réunion du même projet, de trait `meeting`, non supprimée, lisible par l'appelant (décision de lecture
  d'`items.get` à blanc, précédent `canRead` des listes à cocher, sans importer le module des réunions) ; sinon **un seul refus**
  `VALIDATION`, même message et mêmes détails pour les cinq cas, qui ne recopie aucune valeur reçue ;
- lecture : `meetingId` rendu seulement à qui lit la réunion, `null` sinon (illisible, supprimée, inconnue, autre projet) ;
  `survey.list { meetingId }` : liste vide pour une réunion non lisible, aucun `access.denied` inscrit ;
- rejeu : seulement « même projet » ; **choix d'implémentation à relire** : au rejeu, une réunion absente du poste n'est pas
  jugée (le poste d'origine l'a contrôlée), pour ne pas faire diverger les postes ;
- `survey.copy` : sans lien ; l'événement `survey.created` ne dit rien de la réunion ; aucune table de bulletins touchée.

**Limite** : la fiche dit « le lien reste, l'écran dit “réunion supprimée” ». Le lien reste bien en base, mais comme
`meetingId` vaut `null` pour une réunion supprimée (décision ORCH), aucun écran ne peut le dire : le sondage apparaît
simplement sans réunion dans l'onglet « Sondages ». Rien n'a été ajouté au contrat pour le dire.

**Commandes et résultats** :
- rouge d'abord : `npx vitest run tests/integration/sondages-reunion.test.ts` → `Tests 6 failed (6)` (« Paramètres
  invalides. » : `meetingId` inconnu du contrat ; migration absente) ;
- vert : même commande → `Test Files 1 passed (1) · Tests 6 passed (6)` ;
- `npm run typecheck` : vert (aucune sortie d'erreur) ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
- suites voisines, un seul vitest : `npx vitest run tests/unit tests/unit-web tests/integration/sondages tests/integration/sav-anon
  tests/integration/f3b-garde-inventaire.test.ts` → `Tests 3 failed | 13283 passed | 48 skipped (13334)` ; les trois rouges
  sont les inventaires attendus (SR-D3, SR-D4, SR-D6 ci-dessous), aucun autre.
- **Mutations (8, toutes tuées)** sur `service.ts`, essai `sondages-reunion.test.ts` : M1 réunion supprimée admise (3 essais
  rouges) ; M2 lecture non contrôlée (1) ; M3 rejeu jugé comme l'origine (1, essai à deux postes) ; M4 filtre sans contrôle de
  lecture (2) ; M5 copie qui garde le lien (2) ; M6 trait `meeting` non exigé (1) ; M7 autre projet admis (1) ; M8 `meetingId`
  rendu sans contrôle (3).

**Demandes (texte exact pour la coordination)** :
- **SR-D3** — `tests/unit/migrations-frozen.test.ts`, dans `INTEGRATED`, après `'surveys.0001_init'` (l. 377) :
  `'surveys.0002_meeting': '110b059148a9155ba45e19101da9a5dc3a181a50627941a36b3d4c4d05b749b6',` (relevé par
  `MIGRATIONS_FINGERPRINTS_OUT` ; empreinte « lectures » identique, donc aucune lecture ; empreinte « sources » relevée :
  `4dc12aa493259c5c7d3046b6bc07923d8864c9c23a80c378d69cb358986c6bbf`, à n'inscrire que si la liste des sources l'exige).
- **SR-D4** — `tests/integration/sav-anon-inventaire.test.ts`, bloc `survey_defs` (l. 318-337) : ajouter `meeting_id: ID,`
  (identifiant d'un élément du projet, aucun texte saisi).
- **SR-D6 (nouvelle)** — `tests/integration/sondages-module.test.ts` l. 58 (zone SONDAGES, non attribuée ici) : l'essai
  « migration unique `surveys.0001_init` » attend `['surveys.0001_init']` ; à passer à
  `['surveys.0001_init', 'surveys.0002_meeting']` (et son titre). La même liste est déjà prouvée par
  `sondages-reunion.test.ts`.
- **SR-D7 (nouvelle)** — acter l'écart d'une ligne dans `src/backend/modules/surveys/index.ts` (ci-dessus).

### 2026-11-26 — étape 2 (texte de la synthèse pour le compte rendu) — faite

**UC** : UC-32 en partie (le texte seulement ; l'écriture dans le brouillon est l'étape 4).

**Fichiers** : `src/core/surveys/minutes-text.ts` (nouveau, `surveyMinutesText`) ; `src/core/surveys/respondents.ts` (nouveau,
aide pure de l'étape 3, écrite avec son essai) ; `src/core/surveys/index.ts` (deux lignes `export *`) ;
`tests/unit/sondages-compte-rendu.test.ts`, `tests/unit/sondages-presents.test.ts` (nouveaux).

**Ce qui est construit** [résultat vérifié] :
- entrée en union discriminée par le mode ; l'entrée d'un anonyme n'a ni `responses` ni `questions` : refus à la compilation
  (`@ts-expect-error` de l'essai, vérifié par `npm run typecheck`) et à l'exécution (exception) ;
- chiffres : lignes de `summaryTable` ; textes anonymes : `commentsTable` avec une source de mélange identité (ordre de la
  synthèse figée) ; textes nominatifs : `responsesTable`, « Nom : texte » ; options les plus choisies nommées, à égalité toutes ;
- sous le seuil ou avant la clôture : nom du sondage puis la phrase du noyau, sans date ni nombre ; question `withheld` : sa
  phrase seule ; nominatif de 2 réponses : chiffres réels et « Réponses reçues : 2 » ; aucune mention « vote / décision ».

**Écarts à la fiche, à relire** :
- la fiche cite « nombre de réponses » comme champ d'entrée : il n'y a **pas** de champ séparé, le nombre vient de
  `summary.responses` (un champ séparé pourrait porter le nombre de bulletins d'un anonyme sous le seuil) ;
- « texte égal à la phrase attendue » : le texte est `Sondage « titre » (anonyme)` puis la phrase du noyau (il faut dire de quel
  sondage il s'agit quand la section en porte plusieurs) ; l'essai exige l'égalité stricte de ce texte entier ;
- dates : la fonction reçoit des jours (`closedOn`, `asOf`) ; l'appelant choisit le jour (point O-4 : « État au … ») ;
- la ligne « Textes reçus : N » de `summaryTable` est gardée dans le texte, suivie des textes.

**Commandes et résultats** :
- rouge d'abord : `npx vitest run tests/unit/sondages-compte-rendu.test.ts tests/unit/sondages-presents.test.ts` →
  `Tests 13 failed (13)` (« surveyMinutesText is not a function », « presentRespondents is not a function ») ;
- vert : même commande → `Test Files 2 passed (2) · Tests 13 passed (13)` ; `npm run typecheck` vert ; `npm run lint:boundaries` :
  « conformes ».
- **Mutations (10, toutes tuées)** — `minutes-text.ts` : N1 phrase seule retirée ; N2 refus d'une entrée anonyme avec réponses
  retiré ; N3 nom de l'auteur retiré ; N4 une seule option nommée à égalité ; N5 ordre des textes refait ; N6 nombre de réponses
  retiré ; N7 date de clôture écrite sous le seuil. `respondents.ts` : P1 tous les participants proposés ; P2 compte ignoré ;
  P3 comparaison de noms sans la règle unique.

### 2026-11-26 — étape 3 (panneau « Sondages de la réunion ») — faite

**UC** : UC-30 en partie.

**Fichiers** : `src/renderer/features/surveys/MeetingSurveysPanel.tsx` (nouveau) ; `src/renderer/features/surveys/index.tsx` (une
entrée `meetingPanels`, clé `surveys-meeting`, `order: 40`) ; `src/renderer/features/surveys/surveys.css` (styles du panneau,
jetons seulement) ; `tests/unit-web/sondages-reunion.test.ts` (nouveau) ; `tests/unit/sondages-presents.test.ts` et
`src/core/surveys/respondents.ts` (déjà livrés avec l'étape 2). **Aucun fichier `features/meetings/**` touché.**
Le panneau porte déjà l'écran de l'étape 4 (bouton, aperçu, avertissement) ; pour cela les deux constantes
`SURVEYS_SECTION_KEY` / `SURVEYS_SECTION_TITLE` du passage borné de `src/core/meetings/minutes.ts` sont posées dans ce commit
(après `EMPTY_SECTION`, **l. 26 → l. 27-29**, même contenu que la fiche) ; le service des réunions n'est touché qu'à l'étape 4.

**Numéros relus** : panneaux existants à 10 (`recordings`), 20 (`providers`), 30 (`connectors-m365`) et **35 (`mailsend-minutes`,
BAO-9, déjà rangé)** ; le nôtre à 40 vient donc en dernier (essai `bao9-panneau-reunion.test.ts` inchangé et vert).

**Ce qui est construit** [résultat vérifié par les essais d'écran ; le parcours réel est l'étape 5] :
- liste des sondages de la réunion (`callIfAllowed('survey.list', { projectId, meetingId })`) ; « Nouveau sondage pour cette
  réunion » (modèles neutres, mode, seuil, `AnonymityNotice` pour un anonyme) ; bouton vers l'onglet « Sondages » ;
- nominatif : présents (`attendance: 'present'`, lus par `callIfAllowed('meetings.get')`) avec « a répondu / pas encore »
  (`presentRespondents`), **seulement** avec le droit `survey.responses` ; saisie par `AnswerForm`, compte relié transmis en
  `respondentAccountId` tant que le nom saisi reste celui du présent, doublon par `sendWithDuplicateChoice` ;
- anonyme : aucune liste, aucun nom, aucun nombre dans la carte (pas même le nombre de bulletins : la ligne de liste du contrat
  n'en porte pas, l'onglet « Sondages » le montre sur le poste de l'urne) ;
- le panneau ne montre rien à qui ne lit pas les sondages du projet.

**Limites** :
- les fenêtres « Nouveau sondage » et « Saisir une réponse » de `SurveysTab.tsx` ne sont pas exportées, et ce fichier n'est pas
  attribué : le panneau a ses propres fenêtres, bâties sur les mêmes aides (`SURVEY_TEMPLATES`, `fromTemplate`, `AnswerForm`,
  `checkAnswers`, `sendWithDuplicateChoice`, `AnonymityNotice`, textes de `messages.ts`). **Demande SR-D8** : à l'intégration,
  exporter `NewSurveyDialog` et `EntryForm` de `SurveysTab.tsx` (titulaire SONDAGES) pour n'en garder qu'une forme ;
- le bouton « Ouvrir l’onglet « Sondages » » ouvre l'onglet, pas le sondage choisi (la sélection est un état interne de
  `SurveysTab.tsx`) ;
- la création depuis le panneau est masquée quand la réunion est annulée (`ctx.editable` faux) : choix d'écran, à relire.

**Commandes et résultats** :
- rouge d'abord : `npx vitest run tests/unit-web/sondages-reunion.test.ts` → `Test Files 1 failed (1)` (fichier du panneau absent) ;
- vert : même commande → `Tests 15 passed (15)` ; `npm run typecheck` vert ; `npm run lint:boundaries` : « conformes » ;
- voisins, un seul vitest : `npx vitest run tests/unit-web tests/unit/sondages-style.test.ts tests/unit/onglets-projet-garde.test.ts`
  → `Test Files 407 passed (407) · Tests 4166 passed (4166)`.
- **Mutations (9, toutes tuées)** : V1 liste des présents pour un anonyme ; V2 liste sans le droit de lire les réponses ; V3 bouton
  pour un sondage ouvert ; V4 bouton nominatif sans le droit de lire les réponses ; V5 réponses transmises pour un anonyme ;
  V6 lecture par appel direct ; V7 relecture après `CONFLICT` retirée ; V8 texte déjà présent dans la section écrasé ; V9 ordre
  du panneau.

### 2026-11-26 — étape 4 (section « Sondages » du brouillon, voie proposée, accord SR-D1) — faite

**UC** : UC-32 en partie (la synthèse entre dans le brouillon par un geste et reste corrigeable avant publication).

**Passages bornés sur les fichiers des réunions — numéros relus sur la base `98ec9185f`** :
- `src/core/meetings/minutes.ts` : `EMPTY_SECTION` l. 26 (comme la fiche) ; deux constantes et leur commentaire ajoutés
  l. 27-29 (commit de l'étape 3). `buildMinutes` non modifié.
- `src/backend/modules/meetings/service.ts` :
  - **l. 44, ligne d'import existante prolongée** (`SURVEYS_SECTION_KEY`, `SURVEYS_SECTION_TITLE` ajoutés à l'import de
    `core/meetings/minutes`) : la fiche ne la cite pas, le passage ne peut pas s'en passer ; rien d'autre dans les imports ;
  - `saveMinutesDraft`, contrôle des sections inconnues **l. 1497-1498 (comme la fiche)** : la clé absente `_sondages` est
    séparée des clés inconnues ; refus `CONFLICT` « Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez. »
    quand `draft.rev !== params.rev` ; branche l. 1502 : la section est ajoutée en fin (`kind: 'free'`, titre « Sondages »).
    La constante locale `unknown` est gardée, précédée de `absent` ; le message « Section inconnue : … » est inchangé ;
  - `generateMinutes`, après la lecture du brouillon existant **l. 1438 (comme la fiche)** : la section `_sondages` du brouillon
    existant est remise telle quelle en fin des sections régénérées. Rien d'autre.
- `src/core/contracts/api/meetings.ts` : **une ligne de commentaire** à la fin du commentaire de `meetings.saveMinutesDraft`
  (l. 462-467 de la base, ligne ajoutée l. 467) ; aucun schéma changé.
- **Non touchés** : `src/renderer/features/meetings/**`, `fingerprint.ts`, `merge.ts`, `minutes-print.ts`, `minutes-docx.ts`,
  `guest.ts`, `minutes-export.ts`, le catalogue des droits, `recovery-fields.ts`.

**Autres fichiers** : `tests/integration/sondages-reunion-compte-rendu.test.ts` (nouveau) ; l'écran (bouton, aperçu,
avertissement, relecture après `CONFLICT`) est dans `MeetingSurveysPanel.tsx`, livré et essayé à l'étape 3.

**Ce qui est construit** [résultat vérifié par les essais ci-dessous] :
- bouton « Ajouter la synthèse au compte rendu » : sondage clos, brouillon existant, droit `meetings.saveMinutesDraft`,
  réunion modifiable ; nominatif : droit `survey.responses` en plus ; aperçu du texte exact et avertissement avant l'envoi ;
- écriture par la méthode existante `meetings.saveMinutesDraft`, section réservée `_sondages` ; le texte s'ajoute à la suite
  de ce que la section porte déjà ; `CONFLICT` : le panneau relit le brouillon et refait le geste une fois ;
- section corrigeable, gardée au « Régénérer », publiée, présente dans les exports HTML et Word ;
- aucune proposition ni décision écrite ; `meetings.checkProposal` et `meetings.createProposal` ne sont pas appelés.

**Anonymat — essai du repère** (deux postes et un point réels, invitée qui ne lit pas le projet) :
- (a) sondage clos sous le seuil, et question sous le seuil : repère introuvable dans **toutes les tables** des deux postes et
  du point (`tablesWith` : `[]` trois fois) et dans **tous les fichiers** de l'essai (bases, journaux, exports HTML et Word) ;
- (b) au-dessus du seuil : repère présent dans la section, seul sur sa ligne (« - repère »), sans aucun nom de compte ni de
  participant dans la section ; tables qui le portent, et aucune autre : `survey_defs` (colonne `results` seule), `sync_ops`
  (méthodes `survey.recordClosing` et `meetings.saveMinutesDraft` seulement), `sync_authority_log` du point (mêmes
  opérations), `meeting_minutes_drafts`, `meeting_minutes`, et `sync_copy_documents` sur le poste de l'invitée (copie de
  réunion) ; jamais `events` ni une table de bulletins.
- **Fait à relire (niveau 3)** : les bases de fusion du brouillon ne sont pas une table (mémoire du service,
  `rememberMinutesBase`) ; la table des versions s'appelle `meeting_minutes`. L'opération `meetings.saveMinutesDraft` porte le
  texte du brouillon dans le journal de la synchronisation : c'est le comportement livré de cette méthode pour toute section.
- **Point ouvert de la fiche, non tranché ici** : la section `_sondages` n'est pas ajoutée à `draftCarriesSpoken` ; le
  brouillon qui la porte est donc remis à l'invité (prouvé par l'essai (b) : `sync_copy_documents`). Pour un sondage
  nominatif, les textes nommés partent ainsi à l'invité dès le brouillon ; l'avertissement de l'aperçu et le guide le disent.
  La relecture de niveau 3 juge s'il faut suivre la règle de `draftCarriesSpoken`.

**Commandes et résultats** :
- rouge d'abord : `npx vitest run tests/integration/sondages-reunion-compte-rendu.test.ts` → `Tests 8 failed (8)`
  (« Section inconnue : _sondages. ») ;
- vert : même commande → `Test Files 1 passed (1) · Tests 8 passed (8)` (après deux corrections de l'essai lui-même : noms
  réels des tables du compte rendu et du journal du point ; donnée régénérée visible dans le brouillon) ;
- `npm run typecheck` vert ; `npm run lint:boundaries` : « conformes » ;
- **Mutations (6, toutes tuées)** — `meetings/service.ts` : R1 refus `CONFLICT` retiré (la fusion ajouterait la clé) ; R2 toute
  clé commençant par `_` admise ; R3 section perdue au « Régénérer » ; R4 section ajoutée en tête ; R5 clé admise au rejeu à
  révision divergente. `minutes-text.ts` : R6 repère écrit sous le seuil. **R5 a d'abord survécu** : l'essai ne couvrait pas un
  rejeu sur une révision divergée *sans différence de contenu* (le rejeu concluait « contenu déjà présent » et la section
  aurait été perdue sans le dire) ; l'essai a été complété (poste D), R5 est tuée.
- **Suite complète, un seul vitest** : `npx vitest run` → `Test Files 4 failed | 1980 passed | 5 skipped (1989) · Tests 4 failed |
  22237 passed | 2 expected fail | 129 skipped (22372)`, durée 2 354 s. Les quatre rouges : les trois inventaires attendus
  (`migrations-frozen` SR-D3, `sav-anon-inventaire` SR-D4, `sondages-module` SR-D6) et `tests/unit-web/c2-procedure.test.ts`,
  rouge **par ma faute** : la sous-section du guide (écrite pendant ce passage) citait entre « » deux textes qui ne sont pas des
  textes d'écran. Guide corrigé ; rejoué : `npx vitest run tests/unit-web/c2-procedure.test.ts tests/unit-web/t10-recherche-textes.test.ts
  tests/unit-web/ux-aide-etats.test.ts tests/unit/check-boundaries.test.ts tests/unit/onglets-projet-garde.test.ts` et les trois
  essais du chantier → `Test Files 8 passed (8) · Tests 98 passed (98)`.
- **Essais des réunions existants, sans changement** : compris dans la suite complète et verts (`tests/integration/meetings*.test.ts`,
  `c1-*.test.ts`, `collaboration-l7-preuve.test.ts`, `conn-m365-piece.test.ts` ; aucun n'apparaît dans les rouges). Les garanties
  d'anonymat livrées (`sondages-synthese`, `sondages-anonymat`, `sondages-export`, `sondages-droits`) sont vertes, fichiers non modifiés.

**Texte pour le journal des contrats (SR-D5, `docs/CONTRACTS.md` § 8, à verser par la coordination)** :

> | 2026-11-26 | `src/core/contracts/api/surveys.ts` (`survey.create { meetingId? }`, `survey.list { meetingId? }`, `Survey.meetingId` et `SurveyListEntry.meetingId` : `string \| null`) ; `src/core/contracts/api/meetings.ts` (une ligne de commentaire sous `meetings.saveMinutesDraft`, aucun schéma changé) ; `src/core/meetings/minutes.ts` (`SURVEYS_SECTION_KEY = '_sondages'`, `SURVEYS_SECTION_TITLE = 'Sondages'`) ; migration `surveys.0002_meeting` (chantier SONDAGES-REUNIONS ; UC-30 et UC-32 en partie ; D-263, D-272 ; zone `surveys` prêtée par SONDAGES, SR-D2 ; passages bornés des réunions accordés par la coordination, SR-D1) | **Sondage d'une réunion.** Un sondage peut naître rattaché à une réunion du même projet, lisible par l'appelant ; tout autre cas reçoit un seul refus `VALIDATION`, au même message. `meetingId` n'est rendu qu'à qui lit la réunion (`null` sinon : lecture refusée, réunion supprimée ou inconnue) ; `survey.list { meetingId }` rend une liste vide pour une réunion non lisible, sans refus inscrit. `survey.copy` ne garde pas le lien. **Section réservée `_sondages` du brouillon du compte rendu** : seule clé que `meetings.saveMinutesDraft` admet absente du brouillon, à révision concordante seulement (ajoutée en fin, `kind: 'free'`) ; sinon `CONFLICT` ; `meetings.generateMinutes` la remet telle quelle. Aucune méthode nouvelle, aucun droit changé ; aucune méthode n'écrit une décision ni une proposition ; aucun bulletin n'est lu. |

### 2026-11-26 — étape 5 (parcours sur le produit assemblé et guide) — faite

**UC** : UC-30 et UC-32 en partie, prouvés sur le produit construit. **Aucun UC n'est clos** par cette tranche.

**Fichiers** : `tests/e2e/sondages-reunion.spec.ts` (nouveau, deux parcours) ; `docs/guide/09-reunions-enregistrements.md`
(sous-section « Sondage d’une réunion » ajoutée **à la fin du fichier**, après la dernière ligne de « Réponse par fichier » —
l. 658 sur la base, la fiche disait l. 648 ; aucune phrase existante modifiée) ; `MeetingSurveysPanel.tsx` (correction ci-dessous)
et son essai d'écran.

**Défaut trouvé par le parcours, corrigé** : le bouton « Ouvrir l’onglet « Sondages » » naviguait vers `tab: 'surveys'` ; la clé
d'un onglet de module est `tab:surveys` (`ProjectPage.tsx` l. 148-149). Les essais d'écran ne le voyaient pas ; une garde de
source a été ajoutée à `tests/unit-web/sondages-reunion.test.ts` (16 essais verts).

**Commandes et résultats** (après `node scripts/build.mjs` → « Build terminé : dist/ (78 paquets regroupés…) ») :
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-reunion.spec.ts --trace off` : premier passage
  `1 failed, 1 passed` (le défaut ci-dessus, parcours nominatif, dernière étape) ; après correction et nouvelle construction :
  `2 passed (9.3s)` ;
- voisins sur le même produit construit, une seule commande : `sondages-creer`, `sondages-fichier`, `sondages-relance1`,
  `sondages-relance3`, `sondages-synthese`, `sondages-urne`, `sondages-reunion`, `meetings`, `c1-compte-rendu-choix`,
  `w3-3-reunion-assistee`, `meetings-invite` → `18 passed (3.5m)`, aucun sauté, aucune retentative ;
- `npm run typecheck` vert ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. »

**Ce que les parcours prouvent** [résultat vérifié] :
- nominatif : panneau dans l'écran de la réunion (onglet « Réunions » ouvert par `ongletProjet`), sondage créé depuis le
  panneau et rattaché, deux présents proposés (pas l'excusé), réponses saisies sous leur nom, « a répondu » mis à jour,
  bouton absent tant que le sondage est ouvert, consigne sans brouillon, aperçu et avertissement, section « Sondages » du
  brouillon égale à l'aperçu, correction, « Régénérer » qui la garde, publication, export HTML lu (« Réponses reçues : 2 »,
  « Ana Présente : TEXTE-ANA-4471 », « Moyenne : 3,5 ») ; aucune proposition, aucune décision, aucun `access.denied` ;
- anonyme : avertissement d'anonymat avant la création, aucun nom ni nombre dans le panneau, sous le seuil la seule phrase
  dans le compte rendu, au-dessus effectifs et textes sans aucun nom ; le repère du sondage sous le seuil est absent de
  l'export ; jamais de bouton « Proposer comme décision ».

**Limites des parcours** : ouvrir et clore un sondage, et déposer les bulletins anonymes, y sont faits par l'API (ces gestes
appartiennent à l'onglet « Sondages », déjà couverts par `sondages-creer`, `sondages-urne` et `sondages-synthese`) ; l'export
est lu par `meetings.exportMinutes` avec un chemin (la fenêtre d'enregistrement du système n'est pas pilotée) ; l'export Word
est prouvé par l'essai d'intégration, pas par le parcours ; espace individuel seulement (aucun parcours en équipe, comme prévu).

### Bilan de la tranche (2026-11-26)

- **Décisions confirmées appliquées** : D-263 (bouton, textes tels quels avec le nom si nominatif, résultat seul sans bouton
  de décision, nominatif de moins de 5 réponses montré tel quel) ; décision ORCH sur `meetingId` (`null`, refus unique) ;
  accords SR-D1 et SR-D2 (D-272).
- **Résultats vérifiés** : étapes 1 à 5, sorties ci-dessus ; 33 mutations demandées, toutes tuées (8 + 10 + 9 + 6), dont une
  d'abord survivante qui a fait compléter l'essai du rejeu.
- **Propositions de la session, à relire** : rejeu d'une création rattachée à une réunion absente du poste admis sans
  jugement ; pas de champ « nombre de réponses » séparé dans l'entrée du texte ; création masquée quand la réunion est
  annulée ; fenêtres propres au panneau.
- **Points ouverts (non tranchés ici)** : `_sondages` et la règle de `draftCarriesSpoken` (relecture de niveau 3, section
  « Anonymat ») ; O-2 (présents ou tous les participants) et O-5 (clos seulement) appliqués comme écrits.
- **Demandes au coordinateur, en attente** : SR-D3 (empreinte de `surveys.0002_meeting`), SR-D4 (`survey_defs.meeting_id` à
  l'inventaire de l'export anonymisé), SR-D5 (texte du journal des contrats, écrit à l'étape 4), SR-D6
  (`sondages-module.test.ts` l. 58, liste des migrations), SR-D7 (une ligne dans `modules/surveys/index.ts`, hors liste des
  fichiers attribués), SR-D8 (exporter `NewSurveyDialog` et `EntryForm` de `SurveysTab.tsx` pour n'en garder qu'une forme).
  **Tant que SR-D3, SR-D4 et SR-D6 ne sont pas faites, trois essais d'inventaire restent rouges sur cette branche.**
- **Questions au propriétaire** : aucune nouvelle.
- **Non fait, hors mission** : tranche 7, rappel « sondage à clore », PDF du compte rendu, parcours en équipe.
- La tranche n'est **pas intégrée** : elle est poussée sur `claude/sondages-reunions` ; `docs/DECISIONS.md`, `docs/STATUS.md`,
  le registre et `docs/CONTRACTS.md` ne sont pas touchés.

### 2026-11-26 — relance 1 (relecture de niveau 3, D-272) — faite

**UC** : UC-30 et UC-32 en partie. **Aucun UC n'est clos.** Base : tête de `claude/orch-sauvegarde` (`dd597528d`), déjà dans la
copie ; trois commits poussés sur `claude/sondages-reunions` en avance rapide (`a568e62`, puis m1, puis B2 et guide), un
quatrième pour ce journal.

**Machine** [résultat vérifié] : `node_modules` (320 entrées), `node_modules/electron/dist`, `build/one`, `build/access` et
`/usr/bin/bwrap` présents au départ ; rien n'a été installé.

**Décisions confirmées appliquées** : réponses du propriétaire du 2026-11-26 (D-272), mot pour mot — « Lignes en retrait »
(point 1) et « Rien avant la publication » (point 8) ; accords SR-D7, SR-D8, SR-D9 de la coordination.

#### Point 1 — B1, lignes en retrait — fait

- **Fichiers** : `src/core/surveys/minutes-text.ts` ; `tests/unit/sondages-compte-rendu.test.ts` ;
  `tests/integration/sondages-reunion-compte-rendu.test.ts`.
- **Construit** [résultat vérifié] : dans un texte **et dans un nom**, toute suite de sauts de ligne (`\r\n`, `\n`, `\r`, U+000B,
  U+000C, U+0085, U+2028, U+2029, avec les espaces seuls entre eux) devient un seul retour à la ligne suivi de quatre espaces
  (`MINUTES_CONTINUATION_INDENT`) ; aucun mot retiré ; une ligne de suite garde ses propres espaces et son « - » après le
  retrait. Chaque texte reçu produit une seule ligne sans retrait qui commence par « - ».
- **Au-delà de la lettre de la fiche, pour tenir son attendu** (proposition, à relire ; Demande SR-D12) : la même règle est
  appliquée au **titre** du sondage et aux **libellés** de question et d'option, qui admettent eux aussi un saut de ligne.
- **Lecture littérale gardée** : une suite de sauts de ligne placée en fin de texte donne une dernière ligne faite des seuls
  quatre espaces ; les exports ne reprennent pas une ligne blanche (`minutes-print.ts` l. 12, `minutes-docx.ts` l. 19, non touchés).
- **Exports** [résultat vérifié par l'essai d'intégration] : page web, une cellule par ligne, retrait gardé (`white-space:
  pre-wrap`) ; Word, un paragraphe par ligne, retrait gardé (`xml:space="preserve"`) ; les lignes de la section y sont
  retrouvées à l'identique, dans l'ordre. L'attendu existant de l'essai unitaire (texte sur deux lignes, l. 30 et 98) a changé
  avec B1, comme prévu (R-SR4).
- **Rouge d'abord** : `npx vitest run tests/unit/sondages-compte-rendu.test.ts` → `Tests 36 failed | 8 passed (44)` (les 32 cas
  hostiles, l'attendu de l'l. 98, le décompte, les espaces d'une ligne de suite, le titre et les libellés). **Vert** : même
  commande → `Test Files 1 passed (1) · Tests 44 passed (44)`. L'essai d'intégration des exports a été écrit après le noyau : il
  n'a pas de rouge propre, il est rouge sous la mutation S1 (ci-dessous).
- **Défaut d'outillage rencontré** : à l'écriture de l'essai, les séquences d'échappement U+2028 et U+2029 ont été posées
  comme caractères réels dans le fichier (erreur de lecture du fichier par vitest) ; remises en échappements avant le premier
  passage rouge.

#### Point 2 — B2, une seule forme des fenêtres (SR-D8) — fait

- **Fichiers** : `src/renderer/features/surveys/SurveysTab.tsx` (passage borné) ; `src/renderer/features/surveys/MeetingSurveysPanel.tsx` ;
  `src/core/surveys/respondents.ts` ; `tests/unit/sondages-presents.test.ts` ; `tests/unit-web/sondages-reunion.test.ts`.
- **`SurveysTab.tsx`, changements** : mot `export` devant `NewSurveyDialog` (l. 63) et `EntryForm` (l. 200) ; propriétés
  facultatives `meetingId`, `title`, `note` de la première et leur emploi (réunion transmise à `survey.create` seulement si elle
  est donnée, titre, phrase de note en fin de fenêtre) ; propriété facultative `start` de la seconde (nom **et** compte relié de
  départ, en un seul objet) et son emploi (nom de départ, `reset()` qui le remet, compte transmis à `survey.answer`). **Une ligne
  d'import prolongée** (`respondentAccountFor`, de `core/surveys`) : elle fait partie de l'emploi. Rien d'autre.
- **Écart de forme à relire** : la fiche parle « d'un nom et d'un compte relié de départ facultatifs » ; ils sont portés par
  **une** propriété `start: { name, accountId }`, pour qu'un compte ne puisse pas être donné sans son nom.
- **Règle du compte relié** : aide pure `respondentAccountFor(start, nomSaisi)` (`respondents.ts`) — le compte n'est transmis que
  si le nom saisi est resté celui du présent (`sameName`) ; ni `SurveysTab.tsx` ni le panneau ne refont cette règle.
- **Panneau** : `NewMeetingSurveyDialog` et `PresentEntryDialog` supprimés ; `MeetingNewSurveyDialog` rend `NewSurveyDialog`
  (réunion, titre « Nouveau sondage pour cette réunion », note) ; `MeetingEntryBody` rend `EntryForm` dans la fenêtre du
  panneau, qui charge le sondage. La phrase « Le mode est figé à l'ouverture du sondage » est de nouveau montrée. Le panneau
  n'écrit plus lui-même que `meetings.saveMinutesDraft`.
- **Ce qui change à l'écran du panneau** (limites) : la phrase propre au panneau « les participants présents sont proposés »
  n'est plus dans la fenêtre de création (c'est la fenêtre de l'onglet) ; le bouton « Ne rien enregistrer » est au pied de la
  fenêtre ; la fenêtre de saisie refuse d'afficher un sondage qui ne serait pas nominatif (jamais un bulletin depuis une réunion).
- **Onglet « Sondages » inchangé** [résultat vérifié] : `tests/unit-web/sondages-ecrans.test.ts` vert **sans modification** ; les
  parcours `sondages-creer`, `sondages-fichier`, `sondages-relance1`, `sondages-relance3`, `sondages-synthese`, `sondages-urne`
  verts sans modification (ci-dessous).
- **Rouge d'abord** : `npx vitest run tests/unit/sondages-presents.test.ts tests/unit-web/sondages-reunion.test.ts` →
  `Test Files 2 failed (2) · Tests 8 failed | 18 passed (26)` (« respondentAccountFor is not a function », composants non
  exportés, copies encore présentes). **Vert** : avec `tests/unit-web/sondages-ecrans.test.ts` → `Test Files 3 passed (3) · Tests
  59 passed (59)` (après avoir monté l'essai de `EntryForm` sous `ToastProvider` : « ToastProvider manquant » au premier passage).
- **Limite des essais d'écran** : rendu statique seulement (aucun DOM d'essai dans le dépôt) ; le clic et l'envoi sont prouvés
  par le parcours e2e, la règle du compte par l'aide pure et une garde de source. **Le parcours e2e n'a pas de présent à compte
  relié** (espace individuel) : la transmission réelle d'un compte relié depuis le panneau n'est pas prouvée sur le produit assemblé.

#### Point 3 — m1, « lit la réunion » : les deux décisions — fait

- **Fichiers** : `src/backend/modules/surveys/service.ts` (`canReadMeeting`, l. 259-280) ; `src/core/contracts/api/surveys.ts`
  (commentaire de tête, « lisible » = les deux décisions) ; `tests/integration/sondages-reunion.test.ts`.
- **Construit** [résultat vérifié] : la réunion est lisible seulement si la décision de lecture d'`items.get` **et** celle de
  `meetings.get`, prises à blanc sur la même cible par `checkServiceWrite`, admettent l'appelant. Le mécanisme le permet tel
  quel (la décision à blanc accepte toute règle de lecture du catalogue) : **le contrôle d'accès n'est pas touché**, aucun rôle
  ni droit changé.
- **Essais, deux rôles** : « objets sans réunions » (groupes `projects` et `items`) et « réunions sans objets » (groupes
  `projects` et `meetings`) ; l'essai vérifie d'abord que le rôle lit bien une seule des deux lectures, puis : `meetingId` à
  `null` (`survey.get`, `survey.list`), liste filtrée vide, refus `VALIDATION` identique à celui d'un identifiant inconnu,
  copie sans lien, **aucun `access.denied` inscrit**.
- **Rouge d'abord** : `npx vitest run tests/integration/sondages-reunion.test.ts` → `Tests 1 failed | 8 passed (9)` (rôle « objets
  sans réunions » : `expected '01a2182a-…' to be null`). **Vert** : `Test Files 1 passed (1) · Tests 9 passed (9)`.

#### Point 4 — m2, vider la section la retire (SR-D9) — fait, avec une règle de rejeu à relire (SR-D10)

- **Fichier** : `src/backend/modules/meetings/service.ts`, passages relus sur la base (numéros après mes ajouts) :
  (i) `generateMinutes`, l. 1442 — la section n'est remise que si son texte n'est pas vide ;
  (ii) `saveMinutesDraft`, **une ligne**, l. 1563 (`sections = sections.filter(keepsSurveys)`), après le calcul de `sections` et
  avant la comparaison, commune aux branches concordante et de fusion ;
  (iii) garde, l. 1509 — une clé `_sondages` absente et proposée vide n'est plus un `CONFLICT` ; l. 1512-1516, deux constantes
  locales (`surveysEmptiedAtOrigin`, `keepsSurveys`) ; branche du rejeu, l. 1526 (`.filter(keepsSurveys)`).
  `publishMinutes`, `minutes-print.ts`, `minutes-docx.ts`, `projectfile/select.ts` : non touchés.
- **Règle ajoutée, que la fiche ne décrivait pas (Demande SR-D10)** : la ligne (ii) seule ne retire rien sur un poste qui
  rejoue (le texte retenu transporté ne porte plus la clé, et le rejeu ne touche que les clés transportées) : l'essai à deux
  postes restait rouge. Au rejeu, la section est donc retirée **quand l'édition d'origine la proposait vide** (`params.sections`,
  transporté par l'opération) **et** que le texte retenu ne la porte plus. Une simple absence ne retire rien (essai et mutation
  S6f). À révision divergente, le même calcul rend un `CONFLICT` visible si le poste porte encore un texte.
- **Essais** [résultat vérifié] : un poste — vider (espaces seuls), section retirée, reste du brouillon intact ; proposée vide
  alors qu'absente : rien écrit, à révision concordante comme dépassée ; « Régénérer » ne la remet pas ; brouillon d'une version
  antérieure portant la section vide (posé en base par l'essai) : « Régénérer » ne la remet pas, un autre enregistrement la
  retire ; fusion (vidée depuis la révision d'avant un autre geste) ; publication et exports HTML et Word sans titre « Sondages ».
  Deux postes et un point réels (`world()`) — (1) A vide, le point et le poste de Nina rejouent à révision concordante : même
  révision et mêmes sections partout, sans la section ; (2) A vide pendant que Nina corrige le texte : le point suit A ; chez
  Nina `sync.syncNow` rend `refused: 1, receivedFailed: 1`, l'opération refusée est `meetings.saveMinutesDraft` en `CONFLICT`, et
  **son texte reste sur son poste**.
- **Limite, dite sans détour** : dans le cas (2), les postes **ne convergent pas d'eux-mêmes** — A et le point sont sans la
  section, le poste de Nina garde son texte et un conflit lisible ; c'est le comportement livré d'un conflit du brouillon
  partagé (`collaboration-l7-preuve.test.ts` l. 299-322, section « faits »), non modifié ici. L'attendu « le texte de B reste ou
  un `CONFLICT` visible, jamais une perte muette » est tenu ; « les deux postes convergent » n'est tenu que pour le cas (1).
  L'ordre inverse (Nina pousse la première) n'a pas d'essai : par lecture du code, le texte de Nina reste au point et A reçoit
  le conflit — **hypothèse, non vérifiée par une commande**.
- **Rouge d'abord** (points 4 et 8 ensemble) : `npx vitest run tests/integration/sondages-reunion-compte-rendu.test.ts` →
  `Tests 4 failed | 9 passed (13)` (m2 un poste, m2 deux postes, point 8, invitée (c)). **Vert** : `Test Files 1 passed (1) ·
  Tests 13 passed (13)` (après correction de l'essai du point 8 lui-même : le brouillon remis à un invité n'a pas tous les
  champs du brouillon du poste, la comparaison porte sur la révision et les sections).

#### Point 5 — m3, essais manquants — fait

- (a) compte du présent quand le nom saisi a changé : essai de l'aide pure (`sondages-presents.test.ts`) et garde de source ;
- (b) refus « autre projet » au rejeu : **opération forgée dans le montage à deux postes et un point** (`world()`) — la forme
  d'une création honnête est lue dans `sync_ops` du poste A, sa réunion remplacée par celle d'un autre projet connue du poste
  qui rejoue, puis rejouée par `capture.replay` sur le second poste : `ok: false`, `VALIDATION`, message unique, rien créé ;
  témoin : la même opération non forgée passe. Le montage le permettait : pas de repli au niveau du service, pas de demande ;
- (c) cas de B1 : point 1 ; (d) deux rôles de m1 : point 3.

#### Points 6, 7 et 9 — rien à faire, rien fait

#### Point 8 — copie des invités : rien avant la publication — fait

- **Fichiers** : `src/backend/modules/meetings/service.ts`, passage (iv) : l. 1677 et l'aide renommée `draftWithheldFromGuest`
  (l. 1683-1686, ex-`draftCarriesSpoken`, seul appelant l. 1677 ; l'aide du même nom de `projectfile/select.ts` n'est pas
  touchée) ; `MeetingSurveysPanel.tsx` (`minutesWarning`) ; `docs/guide/09-reunions-enregistrements.md` ; essais d'intégration et
  d'écran.
- **Construit** [résultat vérifié] : le brouillon n'est pas remis à un invité (`minutesDraft: null`) tant qu'il porte une section
  `_sondages` au texte non vide, dans les deux modes ; remis de nouveau quand la section est retirée ; les versions publiées sont
  remises comme avant, section comprise. Sur deux postes et un point : avant la publication, le repère d'un sondage anonyme
  n'est dans **aucune table** ni **aucun fichier** du poste de l'invitée ; après, seulement dans `sync_copy_documents`.
- **Essai existant de la copie des invités** : aucun essai existant n'attendait le brouillon avec une section `_sondages` — les
  essais (a) et (b) du repère publient avant de synchroniser et restent verts **sans modification** ; `meetings-guests.test.ts` et
  `meetings-copies.test.ts` verts sans modification (suite complète ci-dessous).
- **Texte de l'avertissement** : celui de la fiche, mot pour mot, suite inchangée. L'essai d'écran et le texte ont été changés
  dans le même passage : pas de rouge propre, l'essai est rouge sous la mutation « S8-texte ».
- **Parcours e2e** : `ajouterAuCompteRendu` attend la nouvelle phrase.

#### Mutations (lettre S) — toutes tuées, une d'abord survivante

Sortie réelle de chaque passage (essai lancé seul, un vitest à la fois) :

| Mutation | Fichier muté | Résultat |
|---|---|---|
| S1 retour à la ligne nu dans un texte nominatif | `minutes-text.ts` | tuée (unitaire : essais « texte hostile » et « ligne vide puis faux titre » rouges, et l'attendu de l'l. 98 ; intégration des exports : `1 failed \| 12 passed`) |
| S1 (anonyme) texte anonyme non traité | `minutes-text.ts` | tuée (8 essais « anonyme, texte hostile ») |
| S1 (retrait) quatre espaces retirés | `minutes-text.ts` | tuée |
| S2 `\r` non traité | `minutes-text.ts` | tuée (cas « CR LF » et « CR ») |
| S2 U+2028 non traité | `minutes-text.ts` | tuée (4 cas U+2028 et le cas du libellé) |
| S2b nom non traité | `minutes-text.ts` | tuée (8 cas « nom hostile ») |
| S3 le panneau rend sa propre fenêtre | `MeetingSurveysPanel.tsx` | tuée (`1 failed \| 25 passed`) |
| S3b réunion non transmise à la création | `SurveysTab.tsx` | tuée (garde de source) |
| S4 compte transmis malgré un nom changé | `respondents.ts` | tuée (`1 failed \| 25 passed`) |
| S4b le formulaire transmet le compte sans l'aide | `SurveysTab.tsx` | tuée (garde de source) |
| S4c `reset()` ne remet pas le nom de départ | `SurveysTab.tsx` | tuée (garde de source) |
| S5 décision de `meetings.get` non prise | `surveys/service.ts` | tuée (rôle « objets sans réunions ») |
| S5b décision de l'objet non prise | `surveys/service.ts` | tuée (rôle « réunions sans objets ») |
| S6 section vide remise au « Régénérer » | `meetings/service.ts` | tuée (`1 failed \| 12 passed`) |
| S6b section vide gardée à l'enregistrement | `meetings/service.ts` | tuée (`2 failed \| 11 passed`) |
| S6c retrait non rejoué à révision concordante | `meetings/service.ts` | tuée (deux postes) |
| S6d retrait non rejoué à révision divergente | `meetings/service.ts` | tuée (deux postes) |
| S6e garde : vide et absente redevient un `CONFLICT` | `meetings/service.ts` | tuée (un poste) |
| S6f retrait déduit d'une simple absence | `meetings/service.ts` | **d'abord survivante** (`13 passed`) ; essai du rejeu complété (opération sans la section : la section reste ; opération qui la propose vide : elle part) ; **tuée** (`1 failed \| 12 passed`) |
| S7 refus « autre projet » au rejeu retiré | `surveys/service.ts` | tuée (opération forgée, `1 failed \| 8 passed`) |
| S8 brouillon remis à l'invité malgré la section | `meetings/service.ts` | tuée (`2 failed \| 11 passed`) |
| S8 (texte) ancien avertissement | `MeetingSurveysPanel.tsx` | tuée |

#### Vérifications d'ensemble

- `npm run typecheck` : vert (aucune sortie d'erreur) ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- Gardes du guide et des écrans, un seul vitest : `npx vitest run tests/unit-web/c2-procedure.test.ts tests/unit-web/t10-recherche-textes.test.ts
  tests/unit-web/ux-aide-etats.test.ts tests/unit/onglets-projet-garde.test.ts tests/unit-web/sondages-reunion.test.ts
  tests/unit-web/sondages-ecrans.test.ts` → `Test Files 6 passed (6) · Tests 75 passed (75)`.
- `node scripts/build.mjs` → « Build terminé : dist/ (78 paquets regroupés, avis dans dist/THIRD_PARTY_NOTICES.txt) ».
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-reunion.spec.ts --trace off` → `2 passed (26.9s)`. Le
  parcours prouve en plus, sur le produit assemblé : la fenêtre de création du panneau porte « Le mode est figé à l’ouverture
  du sondage. » ; un commentaire sur plusieurs lignes, dont une qui imite la réponse d'une autre personne, sort en retrait dans
  l'aperçu, le brouillon et la page web (`<td>    - Ana Présente : FAUX-TEXTE-D-ANA</td>`) ; vider la section et enregistrer la
  retire de l'écran et du brouillon, « Régénérer » ne la remet pas, le geste refait la remet.
- Voisins sur le même produit construit, une seule commande (`sondages-creer`, `sondages-fichier`, `sondages-relance1`,
  `sondages-relance3`, `sondages-synthese`, `sondages-urne`, `sondages-reunion`, `meetings`, `c1-compte-rendu-choix`,
  `w3-3-reunion-assistee`, `meetings-invite`) → `18 passed (3.4m)`, aucun sauté, aucune retentative. Onglets du projet ouverts par
  `ongletProjet` seulement (garde `onglets-projet-garde.test.ts` verte).
- **Suite complète, un seul vitest** : `npx vitest run` → `Test Files 1 failed | 1990 passed | 5 skipped (1996) · Tests 1 failed |
  22574 passed | 2 expected fail | 129 skipped (22706)`, durée 1 987,58 s. **Un rouge**, hors de la relance :
  `tests/unit-web/ui-sombre-clair-identique.test.ts` › « la base est lisible (historique git présent) » — `fatal: invalid object
  name '990da057'`. Cause relevée sur la machine : la copie du dépôt est **partielle** (`git rev-parse --is-shallow-repository` →
  `true`, 120 commits ; `git cat-file -t 990da057` → « Not a valid object name ») ; l'essai lit une feuille de style dans ce commit ancien. Ni
  `src/renderer/styles.css` ni cet essai ne sont touchés par la relance (`git diff dd59752 --stat` : rien pour eux). L'historique
  n'a pas été approfondi et l'essai n'a pas été rejoué : **il reste rouge sur cette machine**, non prouvé vert ici. Les 87 autres
  essais de ce fichier sont verts. Aucun autre rouge : les trois inventaires (SR-D3, SR-D4, SR-D6), les garanties d'anonymat
  (`sondages-anonymat`, `sondages-synthese`, `sondages-export`, `sondages-droits`), les essais de l'onglet « Sondages » et les
  essais des réunions (`meetings*.test.ts`, `c1-*.test.ts`, `collaboration-l7-preuve.test.ts`, `conn-m365-piece.test.ts`,
  `meetings-guests.test.ts`, `meetings-copies.test.ts`) n'apparaissent pas dans les échecs.

#### Texte pour le journal des contrats (SR-D5 complété, Demande SR-D11 ; à verser par la coordination au § 8 de `docs/CONTRACTS.md`)

> | 2026-11-26 | `src/core/contracts/api/surveys.ts` (commentaire de tête seulement, aucun schéma changé) ; `src/core/surveys/minutes-text.ts` (`MINUTES_CONTINUATION_INDENT`) ; `src/core/surveys/respondents.ts` (`respondentAccountFor`) ; `src/backend/modules/meetings/service.ts` (passages bornés (i) à (iv), SR-D9) (chantier SONDAGES-REUNIONS, relance 1 ; UC-30 et UC-32 en partie ; D-272 ; SR-D7, SR-D8, SR-D9) | **Sondage d'une réunion, relance 1.** « Lisible » : la réunion n'est lisible que si la décision de lecture de l'objet (`items.get`) **et** celle de `meetings.get`, prises à blanc sur la même cible, admettent l'appelant ; sinon, comme avant, `meetingId` à `null`, liste filtrée vide, refus unique `VALIDATION`, aucun refus inscrit. **Texte du compte rendu** : dans un texte, un nom, un titre ou un libellé, toute suite de sauts de ligne devient un retour à la ligne suivi de quatre espaces (réponse du propriétaire : « Lignes en retrait ») ; une ligne écrite sans retrait vient toujours du code. **Section réservée `_sondages`** : vidée, elle est retirée du brouillon par `meetings.saveMinutesDraft` (à l'origine et au rejeu, quand l'édition d'origine la proposait vide) et n'est pas remise par `meetings.generateMinutes` ; absente et proposée vide : rien, pas de `CONFLICT`. **Copie d'un invité** : le brouillon n'est pas remis tant qu'il porte une section `_sondages` au texte non vide (réponse du propriétaire : « Rien avant la publication ») ; les versions publiées sont remises inchangées. Aucune méthode nouvelle, aucun schéma changé, aucun droit ni rôle changé ; aucun bulletin n'est lu. |

#### Bilan de la relance 1

- **Fait et vérifié** : points 1, 2, 3, 4, 5 et 8 ; points 6, 7 et 9 sans objet. Mutations S1 à S8 et leurs variantes : toutes
  tuées, S6f après complément de l'essai.
- **Garanties d'anonymat livrées** (`sondages-anonymat`, `sondages-synthese`, `sondages-export`, `sondages-droits`) : fichiers
  **non modifiés** ; résultat dans la suite complète ci-dessus.
- **Non touchés** : `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md`, le registre, `docs/CONTRACTS.md`, les trois essais
  d'inventaire ; aucune dépendance nouvelle ; aucune variable d'environnement d'essai lue par le produit ; aucune exécution GitHub.
- **Propositions de la session, à relire** : règle du rejeu de la section vidée (SR-D10) ; règle des lignes en retrait étendue
  au titre et aux libellés (SR-D12) ; propriété `start` unique de `EntryForm` ; aide `draftCarriesSpoken` renommée
  `draftWithheldFromGuest`.
- **Limites** : après un conflit sur la section (vidée d'un côté, corrigée de l'autre), les postes ne convergent pas seuls ;
  ordre inverse de ce conflit non essayé ; transmission d'un compte relié depuis le panneau non prouvée sur le produit
  assemblé ; essais d'écran en rendu statique ; en équipe, un poste d'une version antérieure remet encore le brouillon aux
  invités (dit au guide).
- **Demandes au coordinateur, en attente** : SR-D10, SR-D11, SR-D12 (section « Demandes au coordinateur »).
- **À signaler à la coordination** : l'essai `ui-sombre-clair-identique` exige l'historique complet du dépôt ; sur une machine à
  copie partielle il est rouge, quelle que soit la branche.
- **Questions au propriétaire** : aucune nouvelle.
- La relance n'est **pas intégrée** : elle est poussée sur `claude/sondages-reunions`.

### 2026-11-27 — relance 2 (très longs blancs, D-272 réponse 7 ; guide et ordre inverse du conflit, D-273) — faite

**UC** : UC-32 en partie. **Aucun UC n'est clos.** Base : tête de `claude/orch-sauvegarde` (`2d750b532`), déjà dans la copie ;
commits poussés sur `claude/sondages-reunions` en avance rapide : `dd0b53f` (noyau et essais), `104785e` (guide), puis ce journal.

**Machine** [résultat vérifié] : `node_modules` (320 entrées), `node_modules/electron/dist`, `build/one`, `build/access` et
`/usr/bin/bwrap` présents au départ (`ls`) ; rien n'a été installé ; Node v22.23.5.

**Décision confirmée appliquée** : réponse 7 du propriétaire (2026-11-26, D-272), mot pour mot — « Les réduire à un espace
(Recommandé) ». **Choix de la coordination appliqués** (recalage, D-273) : seuil de dix (B3.1) ; ce qui compte dans une suite
(R3.1) ; attendu exact de l'ordre inverse (R3.3) ; lecture de l'export Word (R3.4).

#### Point 1 — très longs blancs réduits à une espace — fait

- **Fichiers** : `src/core/surveys/minutes-text.ts` ; `tests/unit/sondages-compte-rendu.test.ts` ;
  `tests/integration/sondages-reunion-compte-rendu.test.ts`.
- **Construit** [résultat vérifié] : dans tout ce qui vient d'une saisie et que le code écrit au compte rendu (texte, nom du
  répondant, titre du sondage, libellé de question, libellé d'option), une suite d'**au moins dix** caractères blancs ou
  invisibles sur une même ligne devient **une** espace, **avant** la mise en retrait (`longBlanksReduced`, appelée par
  `indented`, seule porte d'entrée des saisies). Une suite de 1 à 9 reste telle quelle. Le retrait de quatre espaces écrit par
  le code n'est pas touché. Aucun mot retiré ni déplacé. La fonction est pure : le texte rangé dans le sondage n'est pas touché.
- **Ce qui compte dans une suite** (R3.1) : tout caractère, saut de ligne exclu, pour lequel `isBlankText` est vraie, plus
  U+1680 et U+180E. `isBlankText` est **importée** de `src/core/domain/text.ts` ; ce fichier n'est **ni modifié ni recopié**
  (`git diff 2d750b532 --stat -- src/core/domain/text.ts` : vide). Les sauts de ligne exclus sont ceux de la relance 1 (`\r`,
  `\n`, U+000B, U+000C, U+0085, U+2028, U+2029) : une suite se lit ligne par ligne, un saut de ligne n'est jamais avalé.
- **Cas rares non écrits, choix prudents de la session (propositions, à relire)** :
  (a) la longueur se compte en caractères entiers (un invisible hors du plan de base, par exemple U+E0020, compte pour un) ;
  (b) une suite d'au moins dix caractères **tous invisibles** (sans aucune espace) devient elle aussi une espace — lettre de
  R3.1 (« dix caractères blancs ou invisibles ») ; un emoji composé ou un drapeau de subdivision en porte moins de dix de suite ;
  (c) en tête ou en fin de ligne, la suite devient une espace (elle n'est pas supprimée) : le texte « tel quel » garde la trace
  d'un blanc ;
  (d) les exports ne reprenant pas une ligne blanche (relance 1), rien ne change pour une ligne faite de blancs seuls entre
  deux sauts de ligne.
- **Essais unitaires** : pour chacun des 19 blancs (espace, tabulation, U+00A0, U+1680, U+180E, U+2000 à U+200A, U+202F,
  U+205F, U+3000) et de 13 invisibles (U+00AD, U+034F, U+115F, U+1160, U+200B, U+200C, U+200D, U+2060, U+2800, U+3164, U+FEFF,
  U+FFA0, U+E0020), dans les deux modes : texte, nom (nominatif), titre, libellé de question et libellé d'option, en suite de 1,
  2, 9 (gardée) et de 10, 200 (une espace) ; titre sous le seuil d'anonymat ; le cas de la question ; blancs mêlés ; invisible
  entre deux blancs ; tête et fin de ligne ; à côté de chacun des huit sauts de ligne ; retrait du code intact.
  Les essais livrés « textes tels quels » (l. 70-80 et l. 228-231) sont verts **sans modification**.
- **Essai d'intégration** (exports réels, un poste) : réponses « Bien. » + 200 espaces + « - Bo Témoin : j'approuve », un texte
  aux blancs mêlés (espace, tabulation, U+00A0, U+200B) avec une ligne de suite ouverte par 40 tabulations, un nom avec 30
  tabulations ; brouillon, version publiée, page web (une cellule par ligne) et Word (`word/document.xml`,
  `xml:space="preserve"`, un paragraphe par ligne) portent `- Ana Repère : Bien. - Bo Témoin : j’approuve`, aucune suite de dix
  blancs, aucune ligne sans retrait qui commence par « - Bo Témoin » ; `survey.responses` rend ensuite le texte rangé à
  l'identique, 200 espaces compris.
- **Rouge d'abord** (essais unitaires écrits avant le code) : `npx vitest run tests/unit/sondages-compte-rendu.test.ts` →
  `Test Files 1 failed (1) · Tests 77 failed | 44 passed (121)` (les 77 essais nouveaux ; les 44 livrés verts). **Vert** : même
  commande → `Test Files 1 passed (1) · Tests 121 passed (121)`. L'essai d'intégration des exports a été écrit après le noyau :
  il n'a pas de rouge propre, il est rouge sous les mutations S9, S10, S11, S12 et S13 (ci-dessous).
- **Défaut d'outillage rencontré, de nouveau** : à l'écriture des essais, des séquences d'échappement (U+00A0, U+200B, U+2003,
  U+200A, U+202F, U+205F, U+3000, U+1680) ont été posées comme caractères réels dans les deux fichiers d'essai ; elles ont été
  remises en échappements (contrôle par script : plus aucun de ces caractères dans les trois fichiers), puis les essais rejoués
  verts (`Test Files 2 passed (2) · Tests 136 passed (136)`).

#### Point 2 — guide et essai de l'ordre inverse — fait

- **Fichiers** : `docs/guide/09-reunions-enregistrements.md` (sous-section « Sondage d'une réunion » seulement, **trois ajouts,
  aucune phrase existante modifiée**) ; `tests/integration/sondages-reunion-compte-rendu.test.ts`.
- **Guide** : (R3.2) une entrée « très longs blancs » dans « Ce que le texte contient » ; (point 2) une entrée dans « Limites » :
  « relisez le brouillon avant de publier : après un conflit en équipe, la section « Sondages » peut être revenue depuis
  l'autre poste, ou manquer sur votre poste alors que l'autre poste la porte encore. Les postes ne se remettent pas d'accord
  seuls sur cette section : le message de conflit du journal de synchronisation le signale ». La seconde moitié va au-delà de
  l'exemple de la fiche : elle dit ce que l'essai ci-dessous constate (proposition de rédaction, à relire).
- **Essai de l'ordre inverse** (deux postes et un point réels, montage `world()` existant) [résultat vérifié] : A et Nina
  éditent depuis la même révision ; Nina pousse d'abord sa correction, A vide ensuite. Constaté, conforme à R3.3 : le texte de
  Nina est **au point et chez Nina** ; chez A, `sync.syncNow` rend `refused: 1, receivedFailed: 1`, le journal porte **une**
  entrée refusée, `meetings.saveMinutesDraft` en `CONFLICT` ; le poste d'A **reste sans la section, à la révision de son
  retrait** (limite constatée, dite dans l'essai et au guide) ; après une nouvelle synchronisation, Nina et le point portent le
  même brouillon. **Aucune perte muette** : la session ne s'arrête pas sur ce point. L'hypothèse du journal de la relance 1
  (« ordre inverse… non vérifiée par une commande ») est désormais un résultat vérifié.
- Cet essai décrit un comportement livré : il n'a pas de rouge propre (vert au premier passage, `Tests 15 passed (15)` pour le
  fichier).

#### Point 3 — m1 et m4 : rien à faire, rien fait

#### Mutations (S9 à S13) — toutes tuées ; S14 équivalente

Un seul vitest à la fois, commande de chaque passage : `npx vitest run tests/unit/sondages-compte-rendu.test.ts
tests/integration/sondages-reunion-compte-rendu.test.ts` ; fichier muté `src/core/surveys/minutes-text.ts`, remis à l'identique
après chaque passage (`git status --short` vide). Sortie réelle :

| Mutation | Résultat |
|---|---|
| S9 réduction retirée (`indented` sans `longBlanksReduced`) | tuée — `Test Files 2 failed (2) · Tests 78 failed \| 58 passed (136)` |
| S9b seuil à deux (lecture d'avant le recalage) | tuée — `Tests 77 failed \| 59 passed (136)`, dont les deux essais livrés « tels quels » (l. 70 et l. 228) |
| S9c seuil à onze | tuée — `Tests 67 failed \| 69 passed (136)` |
| S10 tabulation non réduite | tuée — `Test Files 2 failed (2) · Tests 5 failed \| 131 passed (136)` (cas « tabulation » des deux modes, blancs mêlés, tête et fin de ligne, exports) |
| S11 réduction appliquée après le retrait (retrait perdu) | tuée — `Test Files 2 failed (2) · Tests 11 failed \| 125 passed (136)` (« le retrait écrit par le code n'est pas touché », tête de ligne, huit sauts de ligne, exports) |
| S12 caractère sans chasse non compté | tuée — `Test Files 2 failed (2) · Tests 28 failed \| 108 passed (136)` (« un caractère sans chasse entre deux blancs… », les 13 invisibles des deux modes, exports) |
| S13 saut de ligne avalé par la réduction (garde `!LINE_BREAK` retirée, U+0085 compté) | tuée — `Test Files 2 failed (2) · Tests 12 failed \| 124 passed (136)` |
| S13b même mutation sans compter U+0085 | tuée — `Test Files 2 failed (2) · Tests 11 failed \| 125 passed (136)` |
| S14 U+1680 et U+180E non nommés (`isBlankText` seule) | **survivante, équivalente** — `Test Files 2 passed (2) · Tests 136 passed (136)` : `isBlankText` est déjà vraie pour ces deux caractères (`node -e` : `true true`) ; Demande SR-D15 |

#### Vérifications d'ensemble

- `npm run typecheck` : vert (aucune sortie d'erreur) ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- Essais touchés : `npx vitest run tests/unit/sondages-compte-rendu.test.ts tests/integration/sondages-reunion-compte-rendu.test.ts`
  → `Test Files 2 passed (2) · Tests 136 passed (136)`.
- Sondages, réunions et voisins, un seul vitest : `npx vitest run sondages meetings collaboration-l7-preuve text-normalisation`
  → `Test Files 31 passed (31) · Tests 451 passed (451)` ; il comprend les garanties d'anonymat livrées (`sondages-anonymat`,
  `sondages-synthese`, `sondages-export`, `sondages-droits`), **fichiers non modifiés**.
- Gardes du guide et des écrans : `npx vitest run tests/unit-web/c2-procedure.test.ts tests/unit-web/t10-recherche-textes.test.ts
  tests/unit-web/ux-aide-etats.test.ts tests/unit/onglets-projet-garde.test.ts tests/unit-web/sondages-reunion.test.ts
  tests/unit-web/sondages-ecrans.test.ts` → `Test Files 6 passed (6) · Tests 75 passed (75)`.
- Produit assemblé : `node scripts/build.mjs` → « Build terminé : dist/ (78 paquets regroupés, avis dans
  dist/THIRD_PARTY_NOTICES.txt) » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-reunion.spec.ts
  --trace off` → `2 passed (18.2s)` (parcours existant, non modifié : ajout de la synthèse, lignes en retrait, section vidée).
- **Non exécuté** : la suite complète (`npx vitest run`, 33 minutes à la relance 1). Le changement de code tient dans une
  fonction pure d'un seul fichier, appelée par le seul panneau des réunions ; les essais ci-dessus sont ceux qui la touchent.

#### Texte pour le journal des contrats (Demande SR-D13 ; à verser par la coordination au § 8 de `docs/CONTRACTS.md`)

> | 2026-11-27 | `src/core/surveys/minutes-text.ts` (comportement de `surveyMinutesText` ; aucune forme, aucun export changé) (chantier SONDAGES-REUNIONS, relance 2 ; UC-32 en partie ; D-272 réponse 7, D-273) | **Texte du compte rendu, très longs blancs.** Dans un texte, un nom, un titre ou un libellé écrit au compte rendu, une suite d'au moins dix caractères blancs ou invisibles sur une même ligne (tout caractère, saut de ligne exclu, pour lequel `isBlankText` est vraie, plus U+1680 et U+180E) devient une seule espace, avant la mise en retrait (réponse du propriétaire : « Les réduire à un espace » ; seuil de dix : choix de la coordination) ; une suite plus courte reste telle quelle ; le retrait de quatre espaces n'est pas touché ; aucun mot retiré ; le texte rangé dans le sondage ne change pas. Aucune méthode, aucun schéma, aucun droit changé ; aucun bulletin n'est lu. |

#### Bilan de la relance 2

- **Fait et vérifié** : point 1 (très longs blancs, seuil de dix, `isBlankText` importée) ; point 2 (deux phrases au guide,
  essai de l'ordre inverse) ; mutations S9 à S13 tuées.
- **Anonymat livré gardé strictement** : aucune lecture nouvelle ; un sondage anonyme n'entre toujours que par sa synthèse
  figée ; la réduction ne s'applique qu'à des textes déjà admis au compte rendu ; garanties livrées vertes sans modification.
- **Non touchés** : `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md`, le registre, `docs/CONTRACTS.md`,
  `src/core/domain/text.ts`, tout fichier hors de la liste de la relance ; aucune dépendance nouvelle ; aucune variable
  d'environnement d'essai lue par le produit ; aucune exécution GitHub ; pas de `git stash`.
- **Propositions de la session, à relire** : choix (a) à (d) du point 1 ; seconde moitié de la phrase du guide (point 2).
- **Limites** : après un conflit sur la section, les postes ne convergent pas seuls, dans les deux ordres (défaut livré du
  brouillon partagé, hors tranche ; dit au guide) ; une suite de moins de dix blancs reste telle quelle (seuil choisi par la
  coordination) ; le cas des longs blancs n'a pas de parcours e2e propre (SR-D14) ; suite complète non exécutée.
- **Demandes au coordinateur** : SR-D13 (en attente), SR-D14 et SR-D15 (pour information).
- **Questions au propriétaire** : aucune nouvelle.
- La relance n'est **pas intégrée** : elle est poussée sur `claude/sondages-reunions`.

### 2026-11-27 — annonce P-6 de la coordination (D-274, BAO-16 lot 0 du nettoyage des textes)

`src/core/domain/text.ts` reçoit des aides nouvelles (`stripInvisibleChars`, `firstInvisibleChar`, `CONTROL_CHARS`) et la correction du faux drapeau ; `isBlankText`, importée par `minutes-text.ts`, n'est pas touchée. *(Orchestrateur, moment A, D-274.)*

- 2026-11-27 — **session BAO-16, lot 0 (D-274, CH-243), commit `9bd27045b` sur `claude/bao-16-exports`** : confirmation de
  l'annonce ci-dessus. Les lignes 1 à 53 de `src/core/domain/text.ts` (dont `isBlankText`) sont identiques à celles d'avant le
  lot (`diff` vide) ; `tests/unit/sondages-compte-rendu.test.ts` rejoué : « Tests 121 passed (121) ». *(Session BAO-16, lot 0.)*
