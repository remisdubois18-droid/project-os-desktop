# Coordination — protocole des questions, réponses et livraisons

> **PAUSE LEVÉE le 2026-10-23 (décision du propriétaire)** : plan de reprise validé (`docs/revue/PLAN_REPRISE_2026-10-20.md`), trois sessions nouvelles STU, SAV et PIL, un tour de relecture de plus pour la fiche UC08. Les avis ci-dessous sont historiques.
>
> **PAUSE GÉNÉRALE (décision du propriétaire, 2026-10-20 vers 16:30Z).** Jusqu'à la reprise décidée par le
> propriétaire : aucune réponse n'est envoyée, aucune session n'est relancée, aucune question n'est traitée par la veille
> ni par une session. Les questions en attente restent en attente.

Publié le 2026-09-27 par la coordination (session `session_01DicSTsgHcvBZyier39WbgU`, branche de référence
`claude/cool-curie-c6snmd`). Ce dossier est la **seule boîte de questions** du projet. Tout agent (coordination,
chantier, veille horaire) et le propriétaire s'y réfèrent.

## Principe directeur

« L'outil ne doit pas être une limite pour l'utilisateur. » Quand la technique actuelle ne permet pas encore de
répondre à un besoin, on consigne un **écart** (`ECARTS.md`) et le travail à faire. On ne réduit jamais le cas
d'usage, ni la vision. On n'invente aucune règle métier officielle. Les méthodes, seuils et modèles d'exemple ne sont
jamais des règles approuvées ; les réponses et les méthodes restent modifiables.

## Fichiers

| Fichier | Rôle | Qui écrit |
|---|---|---|
| `README.md` | Ce protocole | Coordination |
| `QUESTIONS.md` | Boîte de réception : une entrée par question, avec ID stable et statut exact | Coordination |
| `reponses/` | Un rapport complet par réponse, jamais modifié ensuite ; index dans `reponses/README.md` | Coordination, veille horaire, propriétaire |
| `LIVRAISONS.md` | Messages envoyés aux sessions Cloud, avec preuve de livraison ou échec | Coordination, veille horaire |
| `REGISTRE_DECISIONS.md` | Décisions du propriétaire : proposées, confirmées ou reportées | Coordination (sous la dictée du propriétaire) |
| `ECARTS.md` | Besoins non encore couverts par la technique, et travail à faire | Coordination |

## Identifiants stables

Un identifiant n'est **jamais réattribué, renuméroté ni supprimé**.

- **Question d'un chantier** : `<lettre>-<n>`, par exemple `D-7` ou `G-1`, numérotées dans la fiche du chantier.
  Question d'un chantier pour le propriétaire : `<lettre>-Q<n>`. Questions de la reprise du chantier B :
  `D-B<n>` (historique). Les ID `X-Qn` des fiches antérieures au protocole ont été attribués le 2026-09-27 dans
  l'ordre de leurs listes « Questions ouvertes ».
- **Décision du propriétaire** : `R-<nn>` (`REGISTRE_DECISIONS.md`).
- **Réponse** : `REP-<AAAAMMJJ>-<HHMM>-<ID de la question>`, heure UTC de la réponse, par exemple
  `REP-20260927-0014-R-16`. Le fichier porte ce nom : `reponses/REP-20260927-0014-R-16.md`.
- **Livraison** : `LIV-<AAAAMMJJ>-<HHMM>-<chantier>`, ou une référence explicite citée dans le message envoyé
  (`LIV-20260927-D-R16`).
- **Écart** : `EC-<nn>`.

## Statut d'une question (valeurs exactes)

Le champ `Statut` prend une seule de ces valeurs, écrite exactement ainsi, apostrophe droite comprise :

| Statut | Sens |
|---|---|
| `en attente d'une réponse` | Aucune réponse en vigueur. **Seul statut traité par la veille horaire.** |
| `répondue` | Une réponse est en vigueur (`Réponse en vigueur`) ; des travaux peuvent rester à faire (`Travaux`). |
| `traitée` | La réponse est mise en œuvre et vérifiée (commit et vérification cités), ou il n'y avait rien à faire. |
| `rattachée` | Question regroupée sous un autre ID (`Rattachée à`), qui seul est traité. |
| `sans objet` | Question devenue sans objet (motif consigné). |

`Répondant attendu` vaut `propriétaire` (décision produit) ou `coordination` (question technique).
`Pris en charge par` indique qu'une session répond déjà. La veille ne répond pas à une question prise en charge
depuis moins de 2 heures par une session active ; elle vérifie seulement.

## Format d'une question

Même format dans la fiche du chantier (section « Demandes au coordinateur ») et dans `QUESTIONS.md`. Un champ par
ligne, libellés exacts :

```
### G-1 — Titre court
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier G — session session_01… — branche claude/chantier-… — commit abc1234 — 2026-09-26T23:55Z
- Session destinataire : session_01…
- Question exacte : « … »
- Contexte : …
- Options : …
- Bloqué : … (ce qui attend la réponse)
- Peut continuer : … (ce qui avance sans elle)
- Réponse en vigueur : aucune
- Historique des réponses : aucune
```

`Session destinataire` est l'ID de la session Cloud qui doit **recevoir** la réponse. C'est en général la session qui
a posé la question. Si ce chantier est clos, c'est la coordination (`session_01DicSTsgHcvBZyier39WbgU`), qui applique
la réponse. Le chantier écrit la question dans sa fiche, pousse sa branche, puis poursuit ce qui ne dépend pas de la
réponse. La coordination recopie la question dans `QUESTIONS.md`, avec son statut, à son point suivant, au moins
toutes les heures tant qu'un chantier est actif.

## Réponses

Chaque réponse est un rapport **complet, daté et versionné** dans `reponses/`, avec ces champs :

- `ID` et `Question` (ID de la question et **question exacte**) ;
- `Posée par` : session, branche, commit ;
- `Auteur` : `propriétaire` ou agent (`coordination`, `veille horaire`), avec la session ;
- `Nature` : **`décision du propriétaire (confirmée)`** ou **`hypothèse technique réversible (agent)`**. Une réponse
  d'agent n'est jamais présentée comme une décision du propriétaire ;
- `Degré de certitude` ;
- `Preuves` : fichiers, commits, tests ;
- `Options` et `Recommandation` ;
- `Réponse exacte` : le texte envoyé ;
- `Portée` : chantiers, fichiers, cas d'usage ;
- `Conséquences` ;
- `Travaux` et `Tests` ;
- `Livraison` : ID `LIV-…` et résultat, ou `sans envoi` avec motif ;
- `État` : `en vigueur` ou `remplacée par REP-…` ;
- `Remplace` : ID de la réponse précédente, ou `aucune`.

**Révision** : on ajoute un nouveau rapport qui cite l'ancien (`Remplace`). L'ancien fichier n'est jamais modifié ni
supprimé ; seul l'index `reponses/README.md` indique qu'il est remplacé. `QUESTIONS.md` pointe vers la réponse en
vigueur et garde la liste complète dans `Historique des réponses`.

**Qui peut répondre à quoi.**

- Un agent peut répondre, de façon motivée, à une question **technique et réversible** qui découle des décisions
  confirmées : forme d'une API interne, attribution de fichiers, méthode de test, placement dans l'interface.
- Restent réservés au propriétaire, sans exception :
  - règles métier officielles, seuils et budgets réels ;
  - droits, identité, confidentialité, audio et conservation ;
  - licence, nom, signature, mode de mise à jour et diffusion ;
  - toute réduction d'un cas d'usage.

  L'agent prépare alors les options et une recommandation dans `REGISTRE_DECISIONS.md`, et signale la décision attendue.
- Le propriétaire répond comme il le souhaite : dans une session, ou par écrit dans le dépôt. Sa réponse est
  consignée telle quelle, en `décision du propriétaire (confirmée)`. Une réponse modifiée par le propriétaire donne un
  nouveau rapport qui remplace l'ancien.

## Livraison aux sessions Cloud

Une relance ou une réponse n'est **« livrée »** que si le message a réellement atteint l'ID de session destinataire.

**Mécanisme vérifié le 2026-09-27** (outils de l'environnement Cloud `claude-code-remote`), voir
`LIV-20260927-D-R16` :

1. `create_trigger`, avec `persistent_session_id` = l'ID de la session destinataire et le message en `prompt` ;
2. `fire_trigger` ;
3. `get_trigger` : la livraison est prouvée si
   - `last_run.status` vaut `ROUTINE_RUN_STATUS_SUCCEEDED` ;
   - `last_run.session_id` vaut `cse_` suivi du suffixe de l'ID de session (pour `session_01VD…`, `cse_01VD…`) ;
4. `delete_trigger`, puis inscription dans `LIVRAISONS.md` :
   - ID et date ;
   - destinataire (session et branche) ;
   - objet et texte exact du message, ou chemin du fichier qui le contient ;
   - identifiant du déclencheur, `fired_at`, `status` et `session_id`.

Si l'outil manque, si le statut diffère ou si la session ne correspond pas, la livraison est un **échec**. On inscrit
l'échec et son motif dans `LIVRAISONS.md`, on informe la coordination, et la question ne passe pas à « livrée ». Un
message à une session en cours de travail lui parvient pendant son tour, sans interruption. N'interrompre une
session (`interrupt_session`) que pour arrêter un travail devenu contradictoire, et le consigner.

**Accusé de réception** : le destinataire ajoute au journal de sa fiche la ligne « LIV-… reçu », avec la date et
l'heure UTC. Livré ne veut pas dire appliqué : l'application se prouve par un commit et une vérification.

## Règles pour la veille horaire

Routine du propriétaire « Project OS — veille des décisions ».

1. Lire ce protocole, `QUESTIONS.md`, l'index `reponses/README.md`, `LIVRAISONS.md` et `REGISTRE_DECISIONS.md` sur
   la branche de référence.
2. Ne traiter que les entrées dont la ligne `Statut` est exactement `en attente d'une réponse` et qui ne sont pas
   prises en charge (voir ci-dessus).
3. Avant toute action, vérifier qu'aucun rapport n'existe déjà pour cet ID, ni dans `reponses/`, ni dans
   `LIVRAISONS.md`. Vérifier aussi l'état de la session destinataire (`get_session`).
4. Si `Répondant attendu` vaut `propriétaire` : ne pas répondre. Signaler la décision attendue en renvoyant à
   l'entrée `R-…` du registre.
5. Si la question est technique et réversible, rédiger le rapport complet avant tout envoi.
   - La veille pousse ce rapport sur **sa branche de session** et cite cette branche et le commit.
   - Elle transmet aussi le rapport à la coordination par une livraison. La coordination le reporte sans le modifier
     dans `reponses/` sur la branche de référence et met à jour `QUESTIONS.md`.
   - Sur la branche de référence, la veille n'écrit jamais ailleurs que dans de nouveaux fichiers de `reponses/`.
6. Livrer selon le mécanisme ci-dessus ; en cas d'échec, consigner l'échec et ne pas marquer la relance comme faite.
7. Aucun secret dans le dépôt, aucune implémentation concurrente, aucune modification de code.
