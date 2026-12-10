# Relance 1 de la tranche seance-points (moment C, CH-368)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-seance-points` (tête `81fd130f5`).
Verdict : **prête avec corrections**, aucun point bloquant. Les trois gestes existent et sont reliés au produit ; les règles de b4 et de
b1 sont réemployées ; les frontières sont tenues.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/seance-points.md`. Commence par
fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce
que chaque point touche, puis tout le § 5 de ta consigne **sur ta nouvelle tête** (voisins unitaires et e2e compris : ta reprise
`81fd130f5` a changé `MeetingsTab.tsx` et `PreparationPanel.tsx` après leur passage), `npm run lint:boundaries` (conforme attendu) et
tout `tests/unit/`.

Aucune extension d'attribution.

## R1. Seconde réunion créée par défaut à la relance (C1)

`nextCommitteeMeeting` ne propose qu'une réunion du type « comité », datée et à venir (`MeetingsTab.tsx:52-55`) ; sinon le choix par
défaut est « Nouvelle réunion » (`:83`, `:145`). Les 16 méthodes intégrées n'ont qu'un type « Réunion » : `committeeMeetingType` rend
`null`. Point → « Préparer la réunion de comité… » → R-1 créée ; même geste plus tard : « Nouvelle réunion » proposée, un clic crée R-2.
Même chose pour une réunion de comité sans date. Course : le bouton attend `report` et `config`, pas la liste des réunions (`:129`).
- À défaut de type « comité », propose la prochaine réunion ouverte à venir du type par défaut (ou toute réunion ouverte à venir) ;
  les réunions sans date après les réunions datées.
- « Préparer la réunion » désactivé tant que la liste n'est pas chargée.
- Essai : valeur proposée à la seconde préparation, **sans** `selectOption` (unit-web et pas e2e) ; mutation « repli retiré » : rouge.

## R2. Le schéma n'est pas une pièce du dossier (C2)

La consigne (§ 1) demandait le schéma « comme une pièce du dossier » ; le code le projette depuis la liste des schémas du projet
(`SlidesPane.tsx:228-244`), sans provenance, sans « Répéter », jamais joint (`projectDocuments` exclut les schémas,
`PreparationPanel.tsx:223`). Correction de cette relance : dis l'écart dans la note (ligne L2bis-D4 « partiel », choix à confirmer) et
corrige le guide 09 l. 72, par exemple : « Rien n'est noté pendant la projection d'un document ou d'un schéma du projet : seules les
pièces de la réunion le sont. » Le geste « Joindre un schéma au dossier » (par l'export image existant, qui en ferait une pièce
projetable avec provenance) sera une tranche à venir : décris-en la forme dans la note, ne le fais pas.

## R3. Provenance dans le compte rendu (O1, choix de la coordination)

La note du point entre dans « Faits et échanges » du compte rendu avec 12 signes d'empreinte (`src/core/meetings/minutes.ts:159-162`).
Choix retenu (réversible) : la note garde la pièce, sa version et la diapositive, **sans empreinte** ; l'empreinte reste dans le journal
de séance (`session-log.ts:115`). Réemploie `pieceText` (`ReviewPanel.tsx:70-73`) plutôt que `presentedNote` (`SlidesPane.tsx:106-108`,
copie CH-12), en adaptant `pieceText` si elle porte l'empreinte (une seule règle). Essais à jour ; guide 09 l. 70-71 à jour.

## R4. Mineurs retenus

- m1 : `folded` (`MeetingsTab.tsx:35`) recopie `foldText` (`src/core/domain/text.ts:15`) : emploie `foldText`. La condition d'affichage
  recopiée de `PrepareMeetingAction` (`ReportsTab.tsx:418`) : dis-le dans la note (inévitable sans importer `meetings`).
- m2 : double point final et majuscule au milieu (« … non jointe : Accès refusé.. », `PreparationPanel.tsx:169`, `:203`).
- m3 : une garde par décision ajoutée, comme pour les pièces (`PreparationPanel.tsx:142`) : un refus n'arrête plus le reste.
- m4 : éditions diffusées toutes jointes (`PreparationPanel.tsx:111`) : joins la dernière édition diffusée de chaque document ; dis
  combien sont laissées.
- m6 : `helpOf(…, 'drawing')` pour un schéma natif (`SlidesPane.tsx:352`) vise LibreOffice Draw : famille juste ou aucune aide.
- m7 : garde défensive `report.projectId === ctx.project.id` dans la fenêtre.
- m5 : schéma vide ou très grand : limite écrite dans la note (aucun plantage).

## R5. Note (C3) et phrase du guide 04 (C4)

- L2bis-A1 : 9 essais unit-web, pas 8 ; « la réunion s'ouvre à « Préparation » » corrigé ici et dans l'en-tête `MeetingsTab.tsx:8-9`.
- Voisins : dis sur quelle tête ils ont été joués.
- Hashes complets (`6ecdaf0b3b160f89354cdf4916cb6f82c8567a9c`, `81fd130f51ccc51e3287d42f71a36b2f2cc03f40`, puis ceux de la relance).
- « pièce que votre compte ne lit pas … est dite » : inexact (`report.get` retire déjà les pièces illisibles,
  `src/core/reports/report-values.ts:198`) : corrige la note et le guide 09 l. 65-66.
- Phrase du guide 04 (tenu par suites-libelles ; la coordination la posera) : section « Météo et points d'avancement », après le
  paragraphe « Préparer le rapport » (l. 1246) : « **Préparer la réunion de comité…** ouvre l'onglet « Réunions » sur ce point :
  choisissez la réunion à venir (ou une nouvelle réunion). Les décisions attendues du point sont ajoutées à l'ordre du jour, et ses
  pièces sont jointes au dossier de séance à leur version du point (une édition diffusée, à sa version). Voir le
  [chapitre 9](09-reunions-enregistrements.md). » Ajuste-la après R1 et R4 (m4).

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
