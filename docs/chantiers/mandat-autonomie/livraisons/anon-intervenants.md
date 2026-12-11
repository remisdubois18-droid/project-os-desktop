# Livraison — tranche anon-intervenants (mandat D-288, vague 7 bis, CH-360)

- **Statut : livré, relances 1 et 2 appliquées** (`consignes/anon-intervenants-relance1.md` et `anon-intervenants-relance2.md`) ; à intégrer et vérifier par
  la coordination sur le produit assemblé.
- **Fusion :** `origin/claude/mandat-autonomie-cp` (tête `fb7fb17d8b7b355986af1b4b10d71a68abe39797`) fusionnée dans la branche par
  le commit `459213d4c`, sans réécriture.
- **Base :** `559b783e3b3aa834a51d6d6fb51511cebd5e0da3` (branche `claude/mandat-autonomie-cp`).
- **Branche :** `claude/mandat-anon-intervenants`.

## Ce que le chef de projet peut faire

Claire importe la transcription VTT du COPIL d'un partenaire, publie le compte rendu, puis exporte les données en mode anonymisé.
Les intervenants de la transcription, même ceux qui ne sont ni un compte ni un participant (par exemple « Paul Durand »), sont remplacés
par un pseudonyme. Ce pseudonyme est le même dans la transcription, dans le brouillon et dans la version publiée.

## Lignes couvertes et preuves

| Ligne de la consigne | Preuve |
| --- | --- |
| « Paul Durand » absent de l'export anonymisé : transcription, brouillon, version publiée | intégration `tests/integration/mandat-anon-intervenants.test.ts`, 1er cas : l'export en clair sert de témoin, puis le fichier anonymisé ne contient ni « Paul Durand », ni « Paul », ni « Durand ». Aussi e2e `tests/e2e/mandat-anon-intervenants.spec.ts` |
| Même remplacement partout | mêmes essais : le même `Personne N` dans `recording_transcripts.segments[].speaker`, dans les « Nom : » de `meeting_minutes_drafts.sections` et dans ceux de `meeting_minutes.sections` |
| Un participant déjà relevé garde son remplacement | « Marie Martin » est participante et parle aussi. Son pseudonyme est celui de `meeting_participants.name`, distinct de celui de Paul, et ne change pas quand on ajoute des passages sans intervenant (2e cas). Portée exacte : voir les limites |
| Un intervenant vide ou absent ne crée rien | 2e cas : passages ajoutés avec `speaker` égal à `''`, à des blancs, à `null` ou absent. Le nombre de pseudonymes distincts reste le même et les pseudonymes en place ne bougent pas |
| Classement dans l'inventaire | `tests/integration/sav-anon-inventaire.test.ts` : `treated('recording_transcripts','segments')` vaut « noms de personnes dans un JSON », la constante est figée, et le contrôle des déclarations mortes couvre la nouvelle constante |
| Robustesse | 3e cas : avec un JSON de passages illisible, l'export anonymisé ne tombe pas. **Ce cas n'est pas un essai rouge** : il passe aussi sur la base, c'est une garde de non-régression |
| Panne (e2e) | la fenêtre d'enregistrement est annulée : aucun fichier écrit, aucune erreur affichée. Ensuite, l'export réel est fait |

Les cas d'essai sont dans un **essai neuf** (`mandat-anon-intervenants.test.ts`). `sav-anon-inventaire.test.ts` ne reçoit que le
classement.

Non couvert : aucun accès limité n'est essayé. La tranche ne touche pas aux droits, et l'export anonymisé est réservé à qui peut tout lire.

## Relance 1

### R1. Un libellé n'est pas un nom

**Règle.** Un intervenant de `recording_transcripts.segments` n'est relevé comme nom que s'il passe deux gardes :

1. La garde déjà écrite pour un nom rangé en JSON, `loggedName`. Elle écarte un mot gardé (`columnOnlyWord` : un seul signe, un nombre
   d'un à trois chiffres, « true », « null », un petit mot comme « de » ou « the »), un nombre et une date.
   - Elle était déclarée après la boucle des colonnes de personnes. Elle est **déplacée** avant cette boucle, sans être recopiée :
     c'est la même règle, employée aussi par l'historique et par les points figés, comme avant.
2. Une garde propre aux intervenants, `speakerLabel`. Elle écarte :
   - un libellé de **moins de deux lettres** (« 1 », « A », « B2 ») ;
   - un **libellé générique** d'un outil de réunion (`GENERIC_SPEAKER_LABEL`). Il est reconnu sans égard à la casse, seul ou suivi
     d'un numéro, collé ou non (« Intervenant 1 », « Speaker 2 », « Speaker1 »), ou d'une lettre seule **après un séparateur**
     (« Salle B », « Guest B »). Relance 2 : une lettre collée fait un autre mot, qui reste un nom (« Salles », « Hoste »,
     « Callery » sont relevés).

**Liste nommée des libellés génériques.**
- Français : intervenant, intervenante, participant, participante, orateur, oratrice, locuteur, locutrice, interlocuteur,
  interlocutrice, invité, invitée, hôte, co-hôte, organisateur, organisatrice, présentateur, présentatrice, animateur, animatrice,
  salle, inconnu, inconnue, anonyme, utilisateur, utilisatrice.
- Anglais : speaker, participant, attendee, guest, host, co-host, cohost, organizer, organiser, presenter, moderator, room, unknown,
  anonymous, user, caller.

Un libellé écarté reste tel quel partout : transcription, brouillon, version publiée.

**Essai.** `mandat-anon-intervenants.test.ts`, cas « R1 ». Un VTT contient `<v 1>`, `<v A>`, `<v B2>`, Salle, Speaker 2,
Intervenant 1, Hôte, Guest B, the et Paul Durand.
- Aucun libellé ne prend de pseudonyme.
- Les « Libellé : Propos numéro N » du brouillon sont intacts, ainsi que « 1. Accueil ».
- Seul le propos de Paul Durand est précédé de « Personne N : ».

Ce cas est **rouge** avec le code d'avant la relance (`anonymize.ts` de `fae3cf260`).

**Mutations**, une à la fois, puis restauration ; chacune rend le cas R1 rouge :
- M1 : garde `speakerLabel` retirée ;
- M2 : `orphan` au lieu de `loggedName` ;
- M3 : liste générique retirée ;
- M4 : seuil des deux lettres retiré. Avant l'ajout de `<v B2>`, cette mutation restait verte, parce que `1` et `A` sont déjà écartés
  par `loggedName`. J'ai ajouté `<v B2>`, et elle devient rouge.

### R2. Fuite restante après la conservation des transcriptions

**Constat**, vérifié par une sonde jetable, non gardée :
- La sonde reproduit le geste de la consigne, puis vide les passages comme le fait la conservation (`segments = '[]'`,
  `recordings/service.ts`, `performRetention`).
- Dans l'export anonymisé, « Paul Durand » est alors absent de `recording_transcripts`, mais **présent** dans
  `meeting_minutes_drafts` (`sections` et `generated_sections`) et dans `meeting_minutes.sections`.
- Ce n'est pas une régression : la base laissait déjà ce nom en clair dans les trois tables.

**Aucune forme structurée de l'intervenant.**
- Les sections du brouillon et des versions publiées sont `{ key, kind, title, body }` (`MinutesSection`,
  `src/core/contracts/api/meetings.ts`).
- Le « Nom : » est écrit seulement dans le texte libre (`src/core/meetings/spoken.ts`, l. 121).
- Il n'y a donc aucune clé à ajouter à `PERSON_NAME_JSON_COLUMNS`. Lire les « Nom : » du texte serait une seconde règle, interdite :
  je ne le fais pas. La limite est écrite plus bas, et le passage est proposé à la coordination.

## Changements visibles

- Export anonymisé : un intervenant de transcription est désormais remplacé par « Personne N » partout où il est écrit, sauf un
  libellé (relance 1, R1 : moins de deux lettres, mot gardé, nombre, date, libellé générique d'un outil de réunion), qui reste tel quel.
- Les numéros des pseudonymes peuvent changer d'un export à l'autre par rapport à la base, parce qu'un nom de plus est relevé (voir les limites).
- Rien ne change à l'écran ni dans l'export complet.

## Contrat et migration

Aucun contrat, aucune migration, aucun droit. `PERSON_NAME_JSON_COLUMNS` est une constante exportée du module de sauvegarde. Elle ne fait
pas partie de `src/core/contracts/**`.

## Fichiers modifiés

- `src/backend/modules/backup/anonymize.ts` :
  - nouvelle constante `PERSON_NAME_JSON_COLUMNS = { recording_transcripts: { segments: 'speaker' } }` ;
  - la boucle existante des colonnes de personnes (`buildExportAnonymizer`, étape 3) lit aussi cette constante. Elle passe chaque
    valeur qui n'est pas un libellé (`speakerLabel`, relance 1) à la garde déjà écrite `loggedName`, déplacée avant la boucle, qui
    appelle `orphan()` ;
  - constantes `GENERIC_SPEAKER_LABEL` et `speakerLabel` (relance 1), et séparateur exigé avant une lettre seule (relance 2) ;
  - aucune autre règle ne change, et il n'y a pas de seconde passe (CH-12).
- `tests/integration/sav-anon-inventaire.test.ts` : classement et figeage de la constante.
- `tests/integration/mandat-anon-intervenants.test.ts` : nouveau fichier.
- `tests/e2e/mandat-anon-intervenants.spec.ts` : nouveau fichier.
- `docs/chantiers/mandat-autonomie/livraisons/anon-intervenants.md` : cette note.

## Commandes et résultats

L'historique est complet : `git fetch --unshallow origin` a été fait, et `git cat-file -e 990da057^{commit}` réussit.

**Rouges d'abord, sur la base**, avec les seuls fichiers d'essai neufs :

- `npx vitest run tests/integration/mandat-anon-intervenants.test.ts` : 2 rouges, 1 vert. Le vert est le cas « JSON illisible ». Les
  deux rouges échouent sur l'assertion d'absence de « Paul Durand » ; le témoin en clair était vert.
- `npx vitest run tests/integration/sav-anon-inventaire.test.ts` : **correction (relance 1, R3)**. Le « 1 rouge, 6 verts » que j'avais
  écrit venait d'une **version intermédiaire** de l'essai, qui lisait la constante absente avec `?.` et `?? {}`. Avec la version
  commitée (`a78a41dff`), sur la base `559b783`, le décompte rejoué est **4 rouges, 3 verts**. Les quatre rouges sont « chaque colonne
  … classée », « aucune déclaration morte », « classement attendu des colonnes traitées » et « classement attendu des colonnes des
  vagues D-258 et D-259 ». Ils échouent tous parce que `treated()` (l. 470) et `Object.entries(PERSON_NAME_JSON_COLUMNS)` (l. 540)
  lisent une constante absente de la base.

**Après le correctif :**

| Commande | Résultat |
| --- | --- |
| `npx vitest run tests/integration/mandat-anon-intervenants.test.ts tests/integration/sav-anon-inventaire.test.ts` | 10/10 verts ; 11/11 après la relance 1 (cas R1 ajouté) |
| `npx vitest run tests/integration/sav-anon- tests/integration/mandat-r1-sources.test.ts tests/integration/mandat-r2-seance.test.ts tests/integration/mandat-anon-intervenants.test.ts` | 15 fichiers, 165/165 verts |
| `npx vitest run tests/integration/f1a- tests/unit/f1a-` | 14 fichiers, 218 verts, 2 sautés |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. » |
| `npm run lint:overlaps` (mode statique) | « aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-anon-intervenants.spec.ts --trace off` | 1/1 vert (5,1 s) ; rejoué après la relance 1 et la fusion : 1/1 vert |
| Relance 1, après la fusion : voisins `sav-anon-*`, `mandat-r1-sources`, `mandat-r2-seance`, `mandat-anon-intervenants` | 15 fichiers, 166/166 verts |
| Relance 1 : `f1a-*` (intégration et unitaires) | 14 fichiers, 218 verts, 2 sautés (plate-forme) |
| Relance 1 : `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` | sans erreur ; conformes ; aucun chevauchement |

Les 2 essais f1a sautés le sont par condition de plate-forme (`skipIf` sur les liens et `O_NOFOLLOW`). Ce n'est pas un historique manquant.

## Mutations

Chaque mutation a été faite seule, puis le code a été restauré :

1. **Entrée `recording_transcripts` retirée de la constante.** En intégration, 3 rouges : les deux cas de la tranche et le classement de
   l'inventaire. En e2e, après reconstruction : rouge sur `not.toContain('Paul Durand')`.
2. **Clé lue faussée** (`'text'` au lieu de la clé déclarée). En intégration, 2 rouges.

Après restauration, l'application a été reconstruite et les essais sont verts.

## Commits

- `a78a41dff6b6f0f5dafb675cb115344b5fe5c625` : code et essais.
- `fae3cf2608082adc9f3a3d17e9771ca797cd5427` : première version de la note.
- `459213d4c` : fusion de `origin/claude/mandat-autonomie-cp` (`fb7fb17d8`).
- `3a447d3468b7b6553dc046b5ee78b7bf1f98a940` : relance 1, R1.
- `45cd0ceb4f6161d789fdde988524831ba0dd89cd` : note complétée (relance 1, R2 et R3).
- Commit suivant : relance 2 (règle, essai, commentaire et note). Son hash est donné dans le message de fin de session.

## Choix de la session, à confirmer

- *(Remplacé par la relance 1, R1.)* Le premier choix relevait tout intervenant non vide. Ce n'est plus le cas : un libellé n'est plus
  relevé.
- La liste des libellés génériques est fermée. Elle est écrite plus haut, et la coordination peut la compléter : c'est une seule
  constante, `GENERIC_SPEAKER_LABEL`.

## Relecture indépendante

Un agent en lecture seule a relu le diff à partir du code et de la consigne. Il n'a relevé aucun bogue de correction ni aucun écart à la
consigne. Ses quatre réserves, et ce que j'en ai fait :

1. L'essai « nom déjà relevé » ne compare pas avec la base. C'est noté dans les limites ci-dessous.
2. Le cas « JSON illisible » n'est pas rouge sur la base. C'est écrit comme tel plus haut.
3. Les libellés génériques sont relevés. C'est écrit dans les choix ci-dessus.
4. Il manquait la note. Elle est maintenant écrite.

## Relance 2

- **R1, une lettre collée n'est pas un numéro.** `GENERIC_SPEAKER_LABEL` exige maintenant un séparateur avant une lettre seule :
  `(?:[\s_#.\-]*\p{N}+|[\s_#.\-]+\p{L})?`. Un numéro peut rester collé (« Speaker1 »).
- **Essai R1 élargi** (`mandat-anon-intervenants.test.ts`) :
  - « Salles », « Hoste » et « Paul Durand » sont relevés ; chacun a son pseudonyme, distinct des autres, et n'apparaît plus ;
  - « Salle B », « Speaker1 », « Guest B » et les autres libellés restent tels quels ;
  - le compte rendu est publié, et le brouillon comme la version publiée sont vérifiés.
- **Rouges et mutations**, une à la fois, puis restauration :
  - l'essai est rouge avec le code d'avant la relance 2 (`45cd0ceb4`) ;
  - séparateur rendu facultatif : rouge ;
  - garde `speakerLabel` retirée (M1) : rouge ;
  - seuil des deux lettres retiré (M4) : rouge.
- **Commandes :**

| Commande | Résultat |
| --- | --- |
| `npx vitest run tests/integration/mandat-anon-intervenants.test.ts` | 4/4 verts |
| `npx vitest run tests/integration/sav-anon- tests/integration/mandat-anon-intervenants.test.ts` | 13 fichiers, 132/132 verts |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | conformes |

- **Restes périmés corrigés :**
  - « Changements visibles » et « Fichiers modifiés » ;
  - « Questions pour le propriétaire », qui parlait encore de « libellés génériques relevés » ;
  - le commentaire de `PERSON_NAME_JSON_COLUMNS` dans `anonymize.ts`.

## Passages demandés à la coordination

**P1 (R2) : garder une forme structurée des intervenants avec le compte rendu.** Ce passage demande une migration en ajout seul, donc
une décision de la coordination. Il n'est pas fait ici.

- **Migration.** Module `meetings`, nouvelle étape après la dernière en place :
  - `ALTER TABLE meeting_minutes_drafts ADD COLUMN speakers TEXT;`
  - `ALTER TABLE meeting_minutes ADD COLUMN speakers TEXT;`

  `meeting_minutes` a un déclencheur qui refuse la mise à jour. Une colonne ajoutée reste `NULL` pour les versions déjà publiées : c'est
  une limite pour elles.
- **Écriture.**
  - `src/backend/modules/meetings/…` (`generateMinutes`) écrit `JSON.stringify(<intervenants distincts des passages employés>.map((speaker) => ({ speaker })))`
    dans `meeting_minutes_drafts.speakers`.
  - `publishMinutes` recopie cette valeur dans `meeting_minutes.speakers`.
  - Les intervenants viennent de la même liste de passages que celle que lit `src/core/meetings/spoken.ts`.
- **Export anonymisé.** Une seule ligne dans `anonymize.ts`, par la même boucle :
  `PERSON_NAME_JSON_COLUMNS = { recording_transcripts: { segments: 'speaker' }, meeting_minutes_drafts: { speakers: 'speaker' }, meeting_minutes: { speakers: 'speaker' } }`.
  Les gardes R1 s'appliquent sans autre changement.
- **Inventaire.** Dans `sav-anon-inventaire`, ajouter l'empreinte de la migration et figer la constante.
- **Essai.** « Transcription conservée puis export : Paul Durand absent du brouillon et de la version publiée ».
- **Compléments de la relance 2** (la coordination garde P1 comme tranche à venir : module `meetings`, migration) :
  - **Régénération.** À chaque régénération du brouillon, `speakers` est **l'union** de la valeur précédente et des intervenants de la
    génération. Un intervenant retiré du texte parlé (repère déplacé, correction gardée) peut rester écrit dans une section corrigée à
    la main : il doit rester relevé. La publication recopie cette union.
  - **Fichier du projet.** Les deux colonnes nouvelles voyagent avec les tables `meeting_minutes_drafts` et `meeting_minutes`. Il faut
    donc classer `speakers` dans le contrat et dans les essais du fichier du projet (`f1a-classement-tables`, `f1a-fichier-contrat`)
    et vérifier qu'une ligne reçue sans la colonne (fichier plus ancien) se lit avec `NULL`.
  - **`src/core/access/profiles.ts`.** Les écritures de `meetings.generateMinutes` et `meetings.publishMinutes` changent de forme
    (une colonne de plus). Leurs raisons écrites, et le classement des champs relus pour la reprise (`recovery-fields.ts`, si ces
    tables y figurent), sont à relire. Aucun droit nouveau.
- **Autre voie, que je ne recommande pas.** La conservation garderait `[{ speaker }]` sans le texte. Mais elle garderait alors des noms
  que la conservation doit justement effacer.

## Phrases du guide pour la coordination

- **Guide :** `docs/guide/02-espace-sauvegarde.md`.
- **Place :** paragraphe de l'export anonymisé, juste après la phrase « Un nom saisi à la main dans un champ « personne », puis
  remplacé, est aussi remplacé là où il reste écrit : l'historique de l'élément et le nom du responsable d'un retard gardé par un
  point. »
- **Texte :**

> Les intervenants d'une transcription (le nom donné à chaque passage, par exemple « Paul Durand » dans un fichier VTT importé) sont
> remplacés comme les autres noms, partout où ils sont écrits : la transcription, le brouillon du compte rendu et ses versions publiées
> (« Personne N : … »). Un libellé n'est pas un nom et reste tel quel : un libellé de moins de deux lettres (« 1 », « A »), un nombre,
> une date, ou un libellé générique d'un outil de réunion (« Intervenant 1 », « Speaker 2 », « Salle », « Hôte », « Invité »). Limite :
> une fois la transcription supprimée par la conservation, ses intervenants ne sont plus connus de l'export ; un intervenant qui
> n'est ni un compte ni un participant reste alors écrit en clair dans le compte rendu (brouillon et versions publiées).

## Questions pour le propriétaire

Aucune nouvelle. La liste fermée des libellés génériques (choix de la session ci-dessus) peut être confirmée à l'intégration.

## Limites

- **Pseudonymes numérotés dans l'ordre des noms relevés.** Relever un intervenant de plus peut décaler le numéro d'un nom déjà relevé qui
  se classe après lui (par exemple « Zoé Roux »).
  - Dans un **même export**, la correspondance reste la même partout. C'est ce que prouvent les essais.
  - Les numéros n'étaient déjà pas stables d'un export à l'autre.
  - « Garde son remplacement » est donc prouvé à l'intérieur d'un export, et non par comparaison avec un export fait sur la base.
- **R2 : la conservation efface les intervenants que l'export connaissait.** Après la conservation des transcriptions, à la main ou à
  l'ouverture, `segments` est vidé.
  - Un intervenant qui n'est ni un compte ni un participant n'est alors plus relevé.
  - Il sort en clair dans `meeting_minutes_drafts.sections`, `meeting_minutes_drafts.generated_sections` et `meeting_minutes.sections`.
  - Le passage P1 corrigerait ce point.
- **Libellés génériques (R1).** Une personne dont le nom serait exactement un libellé générique de la liste (un participant appelé
  « Salle » ?) n'est pas relevée par la transcription. Elle reste relevée si elle est aussi participante ou titulaire d'un compte.
- **Noms très courts (relance 2).** Un intervenant dont le nom est un petit mot gardé (« Ma », « Du », « Le », « De ») est écarté
  par la garde des mots gardés (`columnOnlyWord`) et reste en clair. C'est le prix de ne pas casser les phrases et les JSON du
  document en remplaçant ces mots partout.
- **Libellés composés (relance 2).** Seul un libellé de la liste, seul ou suivi d'un numéro ou d'une lettre, est reconnu. Un libellé
  composé (« Unknown Speaker », « Intervenant inconnu », « Salle de réunion ») n'est pas reconnu : il est relevé comme un nom et
  remplacé partout où il est écrit. C'est le côté prudent.
- **Essai R1.** Depuis la relance 2, il publie le compte rendu : le brouillon et la version publiée sont vérifiés tous les deux.
- **Noms non relevés.** Un intervenant écrit autrement dans un texte libre (abrégé, mots inversés) reste tel quel. C'est la limite
  générale déjà écrite en tête de `anonymize.ts`. Si les passages sont un JSON illisible, aucun intervenant n'est relevé.
- **Q12 :** aucun poste Windows ni fichier Office réel n'a été joué. Les essais ont tourné sous Linux, avec Electron et des données
  fictives.
