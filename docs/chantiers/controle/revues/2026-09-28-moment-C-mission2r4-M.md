# Revue indépendante — chantier M, relance 4 de la mission 2

- **Moment** : C ciblé (avant intégration), procédure `docs/chantiers/controle/PROCEDURE.md` (règles P-1 à P-10).
  Revue en lecture seule : rien de modifié, commité ni poussé dans le dépôt principal ni sur une branche distante.
  Copies de travail temporaires détachées (`scratchpad/revue-m-m2r4*`), supprimées à la fin. Aucun modèle d'IA ni
  service externe.
- **Branche relue** : `origin/claude/chantier-m-fournisseurs`, **tête revue `422eb77`**, inchangée entre le premier et
  le dernier `git fetch`. Travail de la relance : `fc8f922` (code et tests) et `422eb77` (fiche), posés sur
  l'assemblage `66f22b3` (aucune fusion propre à M). Code propre à M : `git diff 66f22b3 422eb77` = 4 fichiers,
  +205/−29.
- **Assemblage** : `105bd29` au début de la revue ; `8b5107d` ensuite (intégration de la mission 2 de N, tête
  `7598c63`) ; **`63a330c`** en fin de revue (intégration de la relance 3 de K, tête `b67214d`). Aucun fichier commun
  avec M dans `66f22b3..63a330c`. Contrôle des chevauchements et fusion à blanc complète (`npm run verify`) faits sur
  **`63a330c`** (K et N intégrés) et, avant, sur `8b5107d`. Même verdict sur `105bd29`. Au dernier `git fetch`,
  l'assemblage est à `de868f7` (revue de L publiée, lecteur XLSX ; 7 fichiers, aucun commun avec M ;
  `git merge-tree` avec M : code 0) ; non revérifié par `npm run verify`.
- **Référentiel** : demande LIV-20260928-1450-M (`docs/coordination/LIVRAISONS.md:740` de `63a330c` ; texte de la
  demande : `msg_M_m2r4.txt`) ; suite de R-31, « Donnée supprimée par la conservation pendant son envoi »
  (`docs/coordination/REGISTRE_DECISIONS.md:409`) ; revue précédente `revues/2026-09-28-moment-C-mission2r3-M.md`
  (M2R3-M-1 à M2R3-M-7, essais E1 à E33) ; essai W8 de la revue de K
  (`revues/essais-2026-09-28-mission2r2-K.test.ts.txt:446`) ; compte rendu de M
  (`docs/chantiers/M-fournisseurs.md:725-761` de `422eb77`).

## Verdict

**Intégrable avec réserves écrites.**

Les six demandes sont faites. Chacune est prouvée par la lecture du code et par l'exécution :
- audio supprimé par la conservation pendant sa transcription : transcription non conservée, cause tracée
  (décision M2R3-M-4) ; même résultat entre la réception et la conservation ;
- libellé neutre « reçu après l'arrêt de l'envoi : non conservé », avec la cause, dans les messages, le journal de
  l'assistant et la trace `discarded` (champ `cause` en plus) (M2R3-M-5) ;
- repère `consentId` inconnu ou d'une autre réunion : refus, jamais « permis » (M2R3-M-1) ;
- taille réellement envoyée dans la trace (0, une partie, deux parties, tout) (M2R3-M-2) ;
- tests de M « refus puis nouvel accord » et « horloge reculée » pendant l'envoi (M2R3-M-3) ;
- jeton d'accord lié au compte émetteur : W8 rejoué, refus, rien n'est envoyé (M2R2-K-4).

Les 46 essais E1 à E33 sont rejoués ; 16 essais nouveaux (E34 à E39). Les 62 essais réussissent sur la tête de M et sur
les fusions avec `8b5107d`, avec `8b5107d` et K, et avec `63a330c`. Sur 32 mutations, 31 sont détectées ; chaque demande a un test
de M qui échoue sans elle. Aucune migration nouvelle ; `recordings.0001_init` inchangée.
Aucun chevauchement. `npm run verify` passe sur M et sur la fusion avec la tête courante `63a330c` (K et N intégrés).
Sur la fusion avec `8b5107d`, il passe au second passage (au premier, un test de N instable échoue : M2R4-M-8). Les
tests de K passent sur la fusion.

**Réserves (non bloquantes)** :
1. **M2R4-M-1 (mineur, message)** : audio supprimé entre l'émission du jeton et sa remise : refus correct, mais le
   message et la trace accusent le jeton et « ce compte », pas la suppression.
2. **M2R4-M-2 (mineur, tests)** : deux parties des corrections de libellés ne sont couvertes par aucun test de M
   (mutations PF et PM survivantes, détectées par la revue).

Informations : M2R4-M-3 à M2R4-M-8.

**Verdict du contrôle des chevauchements (P-3)** : « aucun chevauchement trouvé ».

## Points demandés

| N° | Point | Résultat | Preuve |
|---|---|---|---|
| 1 | M2R3-M-4 (décision) : audio supprimé pendant sa transcription, non conservé ; variantes avant, pendant, après | **Conforme** (voir M2R4-M-1) | `recordings/service.ts:598-607` (relecture de `audio_deleted_at` à la réception, avant l'accord) ; test E29c de M (`recordings.test.ts:582`) ; essais E29c, E34a à E34f ; mutations PD, PN |
| 2 | M2R3-M-5 : libellé neutre avec la cause, aussi dans `discarded` | **Conforme** (voir M2R4-M-2, M2R4-M-7) | `recordings/service.ts:120-123` (`SendStop`), `:329-337`, `:344-359`, `:605-606` ; `providers/service.ts:686`, `:693`, `:696`, `:753`, `:755` ; essais E35a, E35b ; aucun reste de l'ancien texte dans `src/` ; mutations PI à PN |
| 3 | M2R3-M-1 : repère inconnu ou d'une autre réunion → refus | **Conforme** (voir M2R4-M-3) | `recordings/service.ts:346-347` ; test de M `:640` ; essais E28, E36a, E36b ; mutations PB, PC |
| 4 | M2R3-M-2 : taille réellement envoyée | **Conforme** (voir M2R4-M-2, M2R4-M-4) | `providers/service.ts:684-700`, `:717` ; tests E14 et E24 de M (`:457`, `:576`) ; essais E33, E37a ; mutations PE, PF |
| 5 | M2R3-M-3 : test « refus puis nouvel accord pendant l'envoi » | **Conforme** | test de M `:605` (refus puis accord ; horloge reculée à 08:30 pendant un envoi commencé à 10:00) ; mutations PG et PH détectées par M (en M2R3, NG survivait et NH n'était détectée que par l'égalité des heures) |
| 6 | Jeton lié au compte émetteur (M2R2-K-4) ; mode individuel ; changement de compte ; migration | **Conforme** (voir M2R4-M-6) | `recordings/service.ts:117` (`sha256(<compte>\0<jeton>)`), `:583`, `:643` ; test de M `:651` ; W8 d'origine et E39a à E39e ; mutation PA ; **aucune migration** (colonne `token_sha256` existante) |
| 7 | E1 à E33 rejoués ; mutations | **Conformes** (voir M2R4-M-2) | 62 essais réussis (4 arbres) ; 32 mutations : 31 détectées, dont 29 par un test de M ; PO non détectable (contrôle redondant) (tableau « Mutations ») |
| 8 | Défauts nouveaux | 2 réserves mineures, 6 informations | M2R4-M-1 à M2R4-M-8 |

Détail des points 1 et 6 (lecture du code) :
- **Réception d'une transcription** (`recordings/service.ts:598-607`) : dans l'ordre, audio supprimé
  (`audio_deleted_at` relu), accord d'enregistrement en vigueur, retrait ou refus depuis l'accord d'envoi. Aucune
  attente entre la relecture et l'écriture (`:604-632`). La cause est une donnée (`SendStop.cause`), écrite dans le
  résumé et dans le champ `cause` de la trace.
- **Avant l'envoi** : `sendContext` refuse un audio déjà supprimé (`:538`), avant tout accord d'envoi ; la remise du
  jeton refuse aussi un audio supprimé (`:647`), puis un fichier absent (`:653`).
- **Jeton** : l'empreinte gardée est `sha256(<identifiant du compte courant>\0<jeton>)` à l'émission (`:583`) et à la
  remise (`:643`). Le compte courant est `session.actor`, resynchronisé par K à chaque appel en mode équipe
  (`access/service.ts:249-253`). En mode individuel, c'est le profil du poste (identifiant stable, même après un
  changement de nom). Un jeton émis avant la relance (empreinte du jeton seul) est refusé (E39e) ; il vivait
  15 minutes au plus.

## Constats

### M2R4-M-1 — Mineur (message) : audio supprimé entre l'émission du jeton et la remise ; le refus accuse le jeton et « ce compte »

- **Où** : `recordings/service.ts:647` (`if (r.audio_deleted_at) throw refused();`) et `:638` (message commun :
  « Aucun accord d'envoi tracé et valable pour cet enregistrement, ce moteur et ce compte : rien n'est envoyé… »).
- **Preuve (essai E34b)** : conservation de l'audio appliquée par un crochet juste avant l'appel imbriqué
  `providers.transcribe` (jeton émis, non expiré). Résultat :
  - refus `VALIDATION`, **0 envoi**, accord d'envoi non consommé (`used_at` nul), une trace `failed` : correct ;
  - message et trace : « Aucun accord d'envoi tracé et valable pour cet enregistrement, ce moteur et ce compte… ».
    La cause réelle (suppression par la conservation) n'apparaît nulle part.
- **Portée** : aucun envoi. La fenêtre est étroite : aucune attente propre à M entre l'émission et la remise ; seul le
  passage par le répartiteur les sépare. L'essai la force par un crochet. Le contrôle existait avant la relance ; la
  mention « ce compte », ajoutée par la relance, rend le message trompeur (elle oriente vers un problème de compte).
  Mutation PO (contrôle retiré) : aucun test n'échoue, ni de M ni de la revue ; rien ne part non plus (le fichier
  absent donne `NOT_FOUND`, `:653`).
- **Action proposée (M)** : un message propre à ce cas (« L'audio a été supprimé (conservation) : rien n'est
  envoyé »), repris dans la trace `failed`.

### M2R4-M-2 — Mineur (tests) : deux libellés corrigés ne sont vérifiés par aucun test de M

- **Mutation PF** (nombre de parties retiré du message d'une relecture en erreur, M2R3-M-2) : **aucun test de M
  n'échoue**. Le test E24 de M n'a qu'une partie : la mention n'apparaît jamais. E30b et E37a de la revue échouent.
- **Mutation PM** (ancien texte « reçu après le retrait : non conservé » dans l'arrêt entre les parties, M2R3-M-5) :
  **aucun test de M n'échoue**. Le motif du test E14 de M (`/Envoi arrêté avant la partie 2 .*non conservé/`) accepte
  les deux textes. Cinq essais de la revue échouent (E14, E18, E30b, E35b, E37a).
- **Même famille** : les causes « refusé », « retiré pendant l'envoi » et « refusé pendant l'envoi » de la trace
  `discarded` ne sont vérifiées que par la revue (E35a). Les tests de M vérifient « retiré » (E13) et « audio
  supprimé » (E29c).
- **Action proposée (M)** : dans un test d'extraction en 3 parties, vérifier le texte exact de l'arrêt entre les
  parties et d'une relecture en erreur avant la 2e partie ; vérifier les quatre causes d'accord dans `discarded`.

### M2R4-M-3 — Information (latent) : une décision « refusé » (ou « retiré ») prise comme repère, suivie d'un accord, donne « permis »

- **Où** : `recordings/service.ts:346-352`. Le repère doit exister et appartenir à la réunion ; sa nature n'est pas
  contrôlée.
- **Preuve (essai E36a)** : refus à 09:07, accord à 09:08. `sendAllowed` avec le refus comme repère :
  `{"allowed":true,"reason":null}`. Un retrait pris comme repère, suivi d'un refus, est bien refusé.
- **Portée** : aucun chemin de M ne transmet un tel repère (`extractActions` passe l'accord en vigueur ; la remise
  passe l'accord d'envoi). Seul un appel direct de `providers.run` avec une garde fabriquée y arrive ; cet appelant
  peut déjà omettre la garde (M2R2-M-5, limite écrite).
- **Proposition** : exiger un repère « accordé » (accord d'enregistrement ou d'envoi).

### M2R4-M-4 — Information : trace d'un envoi arrêté ; empreinte des parties prévues ; panne sans nombre de parties

- **Empreinte** (`providers/service.ts:671`, `:718`) : `sent_sha256` reste l'empreinte de **toutes les parties
  prévues**, même quand `sent_chars` compte seulement les parties réellement envoyées (E37a : les 7 envois portent l'empreinte de
  l'ensemble). L'empreinte n'est pas rendue par l'API (`toRun`) ; elle reste en base.
- **Panne du fournisseur à la 2e partie** (E37a, `panne2`) : `sentChars` = 41 132 (2 parties, exact). Le message
  « Le fournisseur a rencontré une erreur (500)… » ne dit pas qu'une partie avait déjà reçu sa réponse, non conservée.
- **Compte des parties** : une partie est comptée « envoyée » avant `sendHttp` (`:699-701`). Une connexion refusée
  compterait donc une partie qui n'est jamais partie. Écart prudent (la trace surestime).
- **Proposition** : empreinte des parties envoyées (ou libellé « empreinte de l'envoi prévu ») ; nombre de parties
  déjà envoyées dans le message d'une panne.

### M2R4-M-5 — Information (documentation) : commentaires du contrat non mis à jour

- `src/core/contracts/api/recordings.ts:114-118` (`recordings.redeemSendConsent`) : « jeton valable une seule fois,
  pour cet enregistrement et cette connexion » ; le compte n'y figure pas.
- `:120-124` (`recordings.sendAllowed`) : le refus d'un repère inconnu ou d'une autre réunion n'y figure pas.
- `:112-113` (`recordings.transcribe`) : la non-conservation d'un résultat reçu après l'arrêt de l'envoi n'y figure pas.
- Forme des méthodes inchangée (additif) ; fichier de M. À compléter à la prochaine relance.

### M2R4-M-6 — Information : le premier compte d'équipe porte l'identifiant du profil du poste

- **Où** : `access/service.ts:430-446` (K) : le premier compte est créé avec l'identifiant du profil.
- **Preuve (essai E39c)** :
  - jeton émis par Lou, puis retour au mode individuel avant la remise : **refusé**, rien n'est envoyé ;
  - jeton émis par le premier compte, puis retour au mode individuel : **accepté** (même identifiant).
- **Conclusion** : cohérent (même personne, même poste). Le compte rendu de M le dit pour le mode individuel. À écrire
  aussi pour le premier compte (limite K-5 : pas d'authentification sur le poste).

### M2R4-M-7 — Information : libellés redondants

- « La transcription a été supprimée (conservation) le … pendant l'envoi : envoi arrêté. Envoi arrêté avant la partie 2
  sur 3 … » ; de même « Repère de l'envoi introuvable pour cette réunion : envoi arrêté. Envoi arrêté avant la
  partie 1 sur 1 … » (E35b, E36b).
- Entre les parties, « reçu après l'arrêt de l'envoi » désigne des réponses reçues **avant** l'arrêt, puis écartées.
  C'est le texte de la décision ; lecture un peu approximative.

### M2R4-M-8 — Information (coordination, N) : un test de N intégré échoue parfois sous charge

- **Où** : `tests/integration/extensions-code.test.ts:662-673` (N, intégré dans `8b5107d`), essai « même version,
  contenu différent … (essai E6) ».
- **Constat** : premier `npm run verify` de la fusion : 1 échec (`expected [ 'version_content_changed', … ] to not
  include 'version_content_changed'`). Rejoué seul 3 fois sur `8b5107d` et 3 fois sur la fusion : réussi. Second
  `npm run verify` de la fusion : réussi. `npm run verify` de la fusion avec `63a330c` : réussi au premier passage.
- **Cause probable** : `ZipWriter.add` date chaque entrée avec `new Date()` (`src/backend/util/zip.ts:88`, précision
  de 2 s). Deux paquets « identiques » construits dans deux tranches de 2 s différentes ont des empreintes
  différentes (constructeur de test `tests/fixtures/extensions/builder.ts:95`). Machine
  chargée (charge de 12 à 21).
- **Sans lien avec M** (aucun fichier commun). À transmettre à N (P-9) : date fixe dans le constructeur de paquets de
  test.

## Essais

Fichier : `revue-m2r4-M-essais.test.ts.txt` (62 essais, copié dans `tests/integration/zz-revue-m2r4.test.ts`).
Journaux : `revue-m2r4-M-essais.log` (tête `422eb77`), `revue-m2r4-M-essais-fusion.log` (`8b5107d` + M),
`revue-m2r4-M-essais-triple.log` (`8b5107d` + M + K `b67214d`), `revue-m2r4-M-essais-fusion63.log` (`63a330c` + M) :
**62 réussis** dans les quatre arbres.

Adaptations de E1 à E33 au comportement décidé (mêmes scénarios, mêmes mesures) :
- libellé neutre : motifs des messages de E13, E14, E17, E18, E19 bis, E24, E26, E27b, E27c, E27d, E30a ;
- anciens essais d'information devenus des vérifications : E28 (refus), E29c (non conservée), E30b (nombre de
  parties), E33 (taille réellement envoyée).
Sur la tête, l'ancien fichier `revue-m2r3-M-essais.test.ts.txt` non adapté donne 36 réussis et 10 échecs, tous sur
un motif de message (`revue-m2r4-M-anciens-essais.log`).

| Essai | Objet | Résultat |
|---|---|---|
| E1 à E27i, E29a, E29b, E30a, E30c, E31, E32 | Rejeu (jetons, retraits, refus, horloge, parties, conservation de la transcription, frontière, règle « ce poste ») | Conformes (libellés adaptés) |
| E28 | Repère inconnu ou d'une autre réunion (avant ou après le retrait) | **Refusés** : « Repère de l'envoi introuvable pour cette réunion : envoi arrêté. » |
| E29c | Audio supprimé pendant la transcription | **Non conservée** ; `CONFLICT` « L'audio a été supprimé (conservation) le 2026-10-05 09:00 pendant sa transcription. Reçu après l'arrêt de l'envoi : non conservé. » ; trace `discarded` |
| E30b | Relecture en erreur avant la 2e partie | Message « … (1 partie(s) sur 3 déjà envoyée(s) ; reçu après l'arrêt de l'envoi : non conservé) … » |
| E33 | Taille tracée | 0 pour 0 partie ; 20 567 pour 1 partie (48 394 auparavant) |
| E34a | Audio supprimé **avant** l'envoi (après l'aperçu) | Refus « … a été supprimé (conservation) : plus rien à transcrire » ; aucun accord d'envoi émis ; 0 envoi |
| E34b | Audio supprimé **entre le jeton et la remise** | Refus, 0 envoi, jeton non consommé, échec tracé ; message trompeur (M2R4-M-1) |
| E34c | Audio supprimé **et** accord retiré pendant l'envoi | Non conservée ; cause retenue : « audio supprimé (conservation) » |
| E34d | Audio supprimé **entre la réception et la conservation** | Non conservée ; message et trace exacts |
| E34e | Audio supprimé **après** la conservation | Transcription gardée (règle distincte) ; extraction permise (2 propositions) |
| E34f | Audio supprimé pendant une **extraction** (l'audio n'est pas envoyé) | Extraction conservée (3 parties) |
| E35a | Transcription : retrait, refus, retrait puis accord, refus puis accord, audio supprimé | Cinq causes exactes dans le message et dans `discarded` (`cause` et résumé) ; aucun ancien texte |
| E35b | Extraction en 3 parties : retrait, refus, retrait puis accord, transcription supprimée | Cause en tête de l'erreur ; « (1 partie(s) sur 3 déjà envoyée(s) ; reçu après l'arrêt de l'envoi : non conservé) » ; même texte au journal |
| E36a | Repères variés | Inconnu, autre réunion (avant, après) : refus ; accord d'envoi antérieur au retrait : refus ; transcription inconnue : `NOT_FOUND` ; refus pris comme repère puis accord : **permis** (M2R4-M-3) |
| E36b | `providers.run` direct, garde fabriquée (inconnu, autre réunion) | 0 envoi, `sentChars` 0, échec tracé |
| E37a | Taille : arrêt avant 1, après 1, après 2 ; erreur avant 2 ; erreur finale ; panne HTTP 500 à la 2e ; complet | 0 ; 20 567 ; 41 132 ; 20 567 ; 48 394 ; 41 132 ; 48 394 (= aperçu). Empreinte : toujours celle de l'ensemble (M2R4-M-4) |
| E39a | **W8 rejoué** : jeton de Lou (écriture) utilisé par Rémi (lecteur), puis par Nul (sans droit) | Refusés (`VALIDATION` « … ce moteur et ce compte »), **0 envoi**, remise directe refusée, jetons non consommés ; Lou : accepté une fois, puis refusé |
| E39b | Compte courant changé **entre l'émission et la remise** (Rémi, lecture et écriture) | Refus, 0 envoi, échec tracé, jeton non consommé ; nouvel envoi de Lou : réussi |
| E39c | Retour au mode individuel entre l'émission et la remise | Jeton de Lou : refusé ; jeton du premier compte : accepté (M2R4-M-6) |
| E39d | Mode individuel : jeton intercepté, profil renommé, même profil | Accepté une fois, puis refusé ; envoi normal réussi |
| E39e | Empreinte à l'ancien format | Refusée |

**W8 d'origine** (`essais-2026-09-28-mission2r2-K.test.ts.txt`, fichier copié tel quel) rejoué sur la fusion `8b5107d` + M et sur
la fusion `8b5107d` + M + K : W7 réussi ; W8 **échoue sur son attente d'observation**, comme voulu : Rémi et Nul reçoivent
`VALIDATION`, `audioSent` 0 (au lieu de `ok: true`, `audioSent: 1`). Journaux `revue-m2r4-M-W8-origine-*.log`.

## Mutations

Script : `revue-m2r4-M-mutations.py` ; sortie : `revue-m2r4-M-mutations.out`. Copie `422eb77` détachée. Tests de M
rejoués à chaque mutation (6 fichiers, 102 tests) : `tests/integration/recordings.test.ts` (31),
`tests/unit/recordings.test.ts` (11), `tests/integration/providers.test.ts` (25),
`tests/integration/providers-simulated.test.ts` (11), `tests/unit/providers.test.ts` (23),
`tests/integration/providers-loopback.test.ts` (1). Essais de la revue (62) comptés à part. Témoin sans mutation :
**164 réussis**. Le fichier est restauré après chaque mutation.

| Mutation | Ce qui est retiré | Tests de M en échec | Essais de la revue en échec |
|---|---|---|---|
| PA | Jeton non lié au compte (empreinte du jeton seul) (M2R2-K-4) | **1** : M2R2-K-4 | 4 (E39a, E39b, E39c, E39e) |
| PB | Repère non contrôlé (M2R3-M-1) | **1** : M2R3-M-1 | 3 (E28, E36a, E36b) |
| PC | Repère inconnu refusé, autre réunion acceptée (M2R3-M-1) | **1** : M2R3-M-1 | 3 |
| PD | Audio supprimé ignoré à la réception (M2R3-M-4) | **1** : E29c | 4 (E29c, E34c, E34d, E35a) |
| PE | Taille prévue au lieu de la taille envoyée (M2R3-M-2) | **2** : E14, E24 | 3 (E33, E36b, E37a) |
| PF | Nombre de parties absent du message d'une relecture en erreur (M2R3-M-2) | **0** | 2 (E30b, E37a) — M2R4-M-2 |
| PG | Refus ignoré, seul le retrait compte (M2R3-M-3) | **1** : M2R3-M-3 | 3 (E27e, E35a, E36a) |
| PH | Ordre par l'heure du poste (M2R3-M-3) | **2** : M2R1-M-6, M2R3-M-3 | 3 (E11, E27f, E35a) |
| PI | Champ `cause` retiré de la trace `discarded` (M2R3-M-5) | **1** : E29c | 3 (E34c, E34d, E35a) |
| PJ | Ancien résumé de la trace `discarded` (M2R3-M-5) | **2** : E13, E29c | 4 |
| PK | Ancien message de la transcription non conservée (M2R3-M-5) | **3** : E13, E26, E29c | 4 |
| PL | Ancien message de l'extraction à la dernière relecture (M2R3-M-5) | **1** : E13 bis | 4 (E17, E19 bis, E27b, E27d) |
| PM | Ancien texte « reçu après le retrait » entre les parties (M2R3-M-5) | **0** | 5 (E14, E18, E30b, E35b, E37a) — M2R4-M-2 |
| PN | Cause « audio supprimé » remplacée par « retrait » (M2R3-M-5) | **1** : E29c | 4 |
| PO | Contrôle de l'audio supprimé à la remise du jeton (antérieur) | **0** | **0** : contrôle redondant ; le fichier absent donne `NOT_FOUND`, rien ne part (M2R4-M-1) |
| NA | `sendAllowed` sans « retrait depuis le début » (M2R2-M-2) | **2** : E26, M2R3-M-1 | 12 |
| NB | Réception sans « retrait depuis le début » (M2R2-M-2) | **2** : E26, M2R3-M-3 | 5 |
| NC | Remise du jeton sans « retrait depuis l'accord d'envoi » (M2R1-M-6) | **1** : M2R1-M-6 | 2 (E11, E27i) |
| ND | Transcription supprimée non contrôlée (M2R2-M-3) | **1** : E21 | 4 |
| NE | Dernière relecture hors du bloc tracé (M2R2-M-4) | **1** : E24 | 4 |
| NF | `*.localhost` de nouveau « ce poste » (M2R1-K-2) | **2** : test unitaire, `providers-loopback` | 2 (E31, E32) |
| NI | Repère de départ inconnu transmis par `extractActions` | **8** | 24 |
| MA | Relecture avant chaque partie (M2R1-M-1) | **4** | 19 |
| MB | Relecture après la dernière partie (M2R1-M-2) | **2** : E24, E13 bis | 10 |
| MC | Relecture à la réception de la transcription (M2R1-M-2) | **4** : E13, E26, E29c, M2R3-M-3 | 10 |
| MD | Accord en vigueur non relu à la remise (M2R1-M-3) | **1** : E10 | 1 |
| ME | Contrôle de `recordings.transcribe` seul (M2R1-M-3) | **1** : E3 | 0 |
| MF | Dernière décision par l'heure (M2R1-M-5) | **1** : E15 | 2 |
| MG | Garde non transmise par `extractActions` (M2R1-M-1) | **5** | 20 |
| MH | `sendAllowed` toujours « permis » | **5** | 20 |
| MI | Frontière : variantes présentes ignorées (M2R1-M-4) | **1** : M2R1-M-4 | 1 |
| MJ | Frontière sans le délimiteur « z » (M2R1-M-4) | **1** : M2R1-M-4 | 2 |

Bilan :
- les 14 mutations des corrections de la relance 4 (PA à PN) sont toutes détectées ; **12 par un test de M** ; PF et
  PM seulement par la revue (M2R4-M-2) ;
- chaque demande a au moins un test de M qui échoue sans elle : M2R2-K-4 (PA), M2R3-M-1 (PB, PC), M2R3-M-4 (PD),
  M2R3-M-2 (PE, taille), M2R3-M-3 (PG, PH), M2R3-M-5 (PI à PL, PN) ;
- les 17 mutations des relances précédentes (NA à NF, NI, MA à MJ ; motifs adaptés) restent détectées par M ; NG et
  NH de la revue M2R3 sont devenues PG et PH, désormais détectées par M ;
- PO n'est détectée par aucun test : le contrôle retiré est doublé par celui du fichier absent (`:653`).
- `git status` après restauration : seul le fichier d'essais ajouté.

## Chevauchements

- **Contrôle automatique** (`node scripts/controle/check-overlaps.mjs --chantier M`, copie de **`63a330c`**) : code 0 ;
  bloquants nouveaux 0, connus 0, à examiner 0, informations 0 ; **« aucun chevauchement trouvé »** (K `5a3c5b2` :
  2 commits non intégrés ; L `fdc2863` : 21 ; M : 2 ; N `25c39f0` : 2). Même résultat sur `8b5107d` et sur `105bd29`.
- **`--statique`** (copies de `63a330c` et de `8b5107d`) : code 0 ; 0 bloquant, 0 à examiner ; 5 informations, toutes
  étrangères à M (`FICHIER_PARTAGE` CH-08 et CH-33 : A, E, F, COORD).
- **Fichiers modifiés par M** (`git diff 66f22b3 422eb77`, 4) : `docs/chantiers/M-fournisseurs.md`,
  `src/backend/modules/providers/service.ts`, `src/backend/modules/recordings/service.ts`,
  `tests/integration/recordings.test.ts`. Tous attribués à M (fiche, « Fichiers attribués », `:126-140` :
  `src/backend/modules/providers/**`, mission 2 `src/backend/modules/recordings/**` et
  `tests/integration/recordings*.test.ts` ; registre `UC30.enregistrement`, `UC31.transcription`).
- **Intersections** : aucun fichier commun avec K (`b67214d`, 10 fichiers, intégrée dans `63a330c` ; `5a3c5b2`,
  8 fichiers), L (`fdc2863`, 45), N (`9fe8918`, 1 ; `25c39f0`, 17), ni avec le delta de l'assemblage
  `66f22b3..63a330c` (N et K intégrés).
- **Contrats partagés** : aucun modifié (`src/core/contracts/**` inchangé ; voir M2R4-M-5). Le jeton lié au compte lit
  `session.actor`, tenu par K ; aucun fichier de K modifié. Aucun fichier de la coordination ; `package.json` et
  `package-lock.json` inchangés.
- **Seconde implémentation** : aucune nouvelle.

## Vérifications exécutées

| Commande | Résultat |
|---|---|
| `git fetch origin` (début, pendant, fin) ; têtes | M `422eb77` (inchangée) ; assemblage `105bd29`, puis `8b5107d`, puis **`63a330c`**, puis `de868f7` (7 fichiers, aucun commun avec M) ; K `b67214d` (intégrée dans `63a330c`), puis `5a3c5b2` ; L `4752ec4`, puis `fdc2863`, puis `c88e9c6` ; N `7598c63` (intégrée dans `8b5107d`), puis `9fe8918`, puis `25c39f0` |
| `npm run verify` (copie `422eb77`) | **code 0** ; typage vert ; frontières « conformes » ; chevauchements « aucun chevauchement trouvé » ; vitest : **108 fichiers réussis, 1 ignoré (109) ; 1 145 tests réussis, 4 ignorés (1 149)** ; e2e : **59 réussis, 1 ignoré** (`extensions-host.spec.ts:190`, utilisateur non root), dont `recordings.spec.ts:34` et `sync.spec.ts:12` ; 10 min 39 s. Mêmes nombres que le compte rendu de M |
| Fusion à blanc `8b5107d` + `422eb77` (`git merge-tree --write-tree`, code 0, aucun conflit, arbre `24bf24e…` ; copie détachée, `read-tree`, aucun commit), `npm run verify`, 1er passage | code 1 : vitest **1 échec** (test de N, M2R4-M-8), 1 174 réussis, 4 ignorés (1 179) ; e2e non lancés |
| Même fusion, 2e passage | **code 0** ; mêmes contrôles ; vitest : **110 fichiers réussis, 1 ignoré (111) ; 1 175 tests réussis, 4 ignorés (1 179)** ; e2e : **60 réussis, 1 ignoré** (`extensions-host.spec.ts:217`) ; 9 min 36 s |
| Test de N en échec, rejoué seul (3 fois sur `8b5107d`, 3 fois sur la fusion) | 6 réussis sur 6 |
| **Fusion à blanc `63a330c` + `422eb77`** (tête courante, K et N intégrés ; `git merge-tree --write-tree`, code 0, aucun conflit, arbre `a7fd59b…` ; copie détachée, `read-tree`, aucun commit), `npm run verify` | **code 0** ; typage vert ; frontières « conformes » ; chevauchements « aucun chevauchement trouvé » ; vitest : **111 fichiers réussis, 1 ignoré (112) ; 1 184 tests réussis, 4 ignorés (1 188)** ; e2e : **60 réussis, 1 ignoré** (`extensions-host.spec.ts:217`) ; 8 min 47 s |
| Essais de la revue, tests de K et de M sur cette fusion (62 + 38 + 31) | **131 réussis** |
| Fusion à blanc `8b5107d` + M + K `b67214d` (lecture d'arbres à trois voies, base `66f22b3`, aucun fichier non fusionné ; 14 fichiers : 4 de M, 10 de K ; même code que `63a330c` + M, seuls 6 documents diffèrent), `npm run check` | **code 0** ; typage, frontières, chevauchements (« aucun chevauchement trouvé ») ; vitest : **111 fichiers réussis, 1 ignoré (112) ; 1 184 tests réussis, 4 ignorés (1 188)** ; 4 min 33 s |
| Tests de K et de M sur cette fusion (`access-recordings` 3, `access-precisions-m` 3, `access-review-m2r1` 3, `sync-review-m2r2` 3, `access` 17, `sync-point` 6, `sync` 3 ; `recordings` 31) | **69 réussis** |
| `git merge-tree --write-tree 422eb77` avec `8b5107d`, `63a330c`, `de868f7`, K `b67214d` et `5a3c5b2`, L `fdc2863` et `c88e9c6`, N `9fe8918` et `25c39f0` | code 0 pour tous ; aucun conflit |
| `node scripts/controle/check-overlaps.mjs --chantier M` et `--statique` (copies `8b5107d` et `63a330c`) | code 0 ; « aucun chevauchement trouvé » |
| `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` (copie `422eb77`) | **1 fichier, 24 tests réussis** ; 22 empreintes, **identiques** à la revue M2R3 ; `recordings.0001_init` = `8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5` ; aucune migration ajoutée |
| Essais de la revue (`--reporter=verbose`) : tête, fusion `8b5107d`, fusion avec K, fusion `63a330c` | **62 réussis** dans chaque arbre |
| W7 et W8 d'origine (revue de K) : fusion, fusion avec K | W7 réussi ; W8 : échec attendu (jeton refusé) |
| Mutations (32) et témoin | Témoin 164 réussis ; 31 détectées sur 32 (29 par un test de M ; PF, PM par la revue seulement) ; PO non détectable (contrôle redondant) |

Journaux (`scratchpad/gen/`) :
- `revue-m2r4-M-verify.log`, `revue-m2r4-M-fusion63-verify.log`, `revue-m2r4-M-fusion-verify-1.log`,
  `revue-m2r4-M-fusion-verify.log`, `revue-m2r4-M-triple-check.log`, `revue-m2r4-M-triple-tests-K.log` ;
- `revue-m2r4-M-overlaps-63a330c.log`, `revue-m2r4-M-overlaps-statique-63a330c.log`, `revue-m2r4-M-overlaps.log`
  (`8b5107d`), `revue-m2r4-M-overlaps-statique.log`, `revue-m2r4-M-mt.txt`,
  `revue-m2r4-M-fichiers.txt`, `revue-m2r4-M-assemblage-delta.txt` ;
- `revue-m2r4-M-frozen.log`, `revue-m2r4-M-fp.json` ;
- `revue-m2r4-M-essais.test.ts.txt` (et son générateur `revue-m2r4-M-construire-essais.py`,
  `revue-m2r4-M-essais-nouveaux.ts.part`), `revue-m2r4-M-essais.log`, `revue-m2r4-M-essais-fusion.log`,
  `revue-m2r4-M-essais-triple.log`, `revue-m2r4-M-essais-fusion63.log`, `revue-m2r4-M-essais-nouveaux.log`, `revue-m2r4-M-anciens-essais.log`,
  `revue-m2r4-M-W8-origine-fusion.log`, `revue-m2r4-M-W8-origine-triple.log` ;
- `revue-m2r4-M-mutations.py`, `revue-m2r4-M-mutations.out`.

## Non vérifié

- **Réel** : service de transcription réel, coffre réel (`safeStorage`), Windows. L'envoi depuis l'écran n'est pas
  couvert par un parcours e2e (pas de coffre en e2e).
- **Fenêtres forcées** : E34b, E34d, E39b, E39c placent la suppression, le changement de compte ou le retour au mode
  individuel par un crochet sur l'appel imbriqué. Dans l'application, ces fenêtres ne s'ouvrent que si un autre appel
  s'intercale dans le répartiteur ; non observé.
- **Interception du jeton** : simulée comme en W8 (appel imbriqué arrêté). Aucun chemin réel d'exposition du jeton
  n'est connu.
- **Masquage** : la clé de l'essai contient le mot « transcription » ; le masquage prudent de `scrubSecrets` remplace
  donc ce mot par `••••` dans les messages de l'assistant. Artefact de l'essai, pas un défaut.
- **Fusions** : L (`fdc2863`, `c88e9c6`), K (`5a3c5b2`) et N (`25c39f0`), non intégrées, seulement par
  `git merge-tree` (aucun fichier commun). L'assemblage `de868f7`, apparu en fin de revue, seulement par
  `git merge-tree` (code 0, aucun fichier commun avec M).
- **`npm run licenses`** : non relancé ; `package.json` et `package-lock.json` identiques à l'assemblage.
- **Durées** : machine partagée avec d'autres revues (charge de 12 à 21). Valeurs indicatives.

## Demandes au coordinateur

1. **Intégration** : possible du point de vue des chevauchements et des vérifications (tête `422eb77`, sur
   `63a330c`). Au passage :
   - aucune migration à figer en plus (`recordings.0001_init` inchangée ; 22 empreintes identiques) ;
   - registre : M2R3-M-1 à M2R3-M-5 et M2R2-K-4 à passer à « résolu » après l'intégration vérifiée ;
   - la fusion à blanc avec la tête courante `63a330c` passe `npm run verify` (e2e compris).
2. **Corrections courtes, dans les fichiers de M** (relance suivante, non bloquantes) :
   - M2R4-M-1 : message propre quand l'audio est supprimé avant la remise du jeton ;
   - M2R4-M-2 : tests des libellés entre les parties, du nombre de parties d'une relecture en erreur et des quatre
     causes d'accord dans `discarded` ;
   - M2R4-M-5 : commentaires du contrat (`redeemSendConsent`, `sendAllowed`, `transcribe`) ;
   - facultatif : M2R4-M-3 (repère « accordé » exigé), M2R4-M-4 (empreinte des parties envoyées, nombre de parties
     dans le message d'une panne), M2R4-M-7 (libellés redondants).
3. **K (P-9)** :
   - l'essai W8 de la revue M2R2-K décrit l'ancien comportement : ne plus le rejouer tel quel (remplacé par E39a et
     par le test de M `recordings.test.ts:651`) ;
   - M2R4-M-6 : écrire la limite « le premier compte porte l'identifiant du profil du poste » (jeton, historique).
4. **N (P-9)** : M2R4-M-8, test `extensions-code.test.ts` « même version, contenu différent (essai E6) » instable sous
   charge ; date fixe dans le constructeur de paquets de test.
