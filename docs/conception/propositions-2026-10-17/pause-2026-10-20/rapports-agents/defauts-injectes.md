# CF1a — défauts injectés : essai → défaut → rouge constaté

Arbre : `…/scratchpad/wt-cf1a`, branche `cf1a-build`. Code vert de référence : commit `0ab7bf6e` (puis inchangé pour le code
pendant les injections). Méthode : `scripts/jouer.py` (sous `…/scratchpad/cf1a/scripts/`) remplace un texte exact (une seule
occurrence exigée, sinon arrêt), lance les fichiers d'essai entiers (`npx vitest run <fichiers>`, ou construction + e2e pour R-12),
garde la sortie complète dans `defauts/<id>.txt`, rétablit le fichier, puis vérifie `git status` propre (« arbre après
rétablissement : propre » à la fin de chaque passage : `defauts/jouer-2.log`, et passage e2e). La liste exacte des
remplacements est `scripts/defauts.py` (52 défauts unitaires et d'intégration + 2 défauts e2e). Un défaut compte « rouge » si la
commande échoue **et** si chaque essai attendu figure parmi les essais rouges (`resultats.jsonl`, champ `manquants` vide).

Un premier passage (`defauts/passage-1-invalide/`, `resultats-passage-1-invalide.jsonl`) est **invalide** : la liste désignait
les fichiers sources au lieu des fichiers d'essai (« No test files found ») ; il est gardé pour la trace, aucun résultat n'en est tiré.

## Rouges « à la tête » (comportement qui existe à la tête)

Sortie : `rouge-tete.txt` (commit `f1546f38` : essais et modules nouveaux présents ; `service.ts`, `usable.ts` et
`spreadsheet.ts` de la tête `4cd5738a` ; la zone des connecteurs y est identique à `bedbb95e`, vérifié par `git diff --quiet bedbb95e 4cd5738a -- src/backend/modules/connectors src/core/connectors src/renderer/features/connectors …` ; hors de cette zone, `4cd5738a` porte les intégrations d’autres domaines).

| Essai | Rouge constaté |
|---|---|
| R-1 | création refusée par la règle 1 : « Le connecteur « rest » n’est pas encore testé : il ne peut pas être utilisé. Rien n’est lu ni écrit. » ; aucune requête (création refusée avant tout échange) |
| R-2 | même refus à la création (règle 1), aucune requête |
| R-9 a | 5 rouges sur 17 dans `connectors-usage-guard.test.ts` (création « gitlab-issues », rangée, rangée après synchronisation, rangée sans sens, modification qui laisse la forme invalide) : motif de la règle 1 au lieu des motifs exacts des règles 5 et 2 ; les 12 autres verts |

Les autres essais nouveaux étaient aussi rouges à ce stade (création refusée par la règle 1) ou verts (essais qui n'emploient que
les modules nouveaux : R-4 a, R-6 pur, R-7, R-10, R-11) : ces rouges-là ne comptent pas ; leur preuve est le défaut nommé ci-dessous.

## Défauts nommés (un par ligne, chacun joué)

| Essai | Défaut injecté | Rouge constaté | Essais rouges (sortie) | Fichier de sortie |
|---|---|---|---|---|
| R-1 et R-2 | règle d’usage ouverte sans moteur (service, règle et moteur du tableur de la tête ; TREATED_REMOTE_KINDS += rest, TREATED_SOURCE_DIRECTIONS = [incoming]) | oui | R-1 : création par la requête de `sourceCreateRequest`, analyse, application confirmée ; `analysis.source` rendu ; `GET` seulement<br>R-2 : test de connexion d’une source : un `GET` de la première page, jamais `PROPFIND`<br>pages rendues dans un autre ordre et champ non relié (`updated_at`) changé entre analyse et application → application acceptée<br>colonne reliée changée entre analyse et application → `CONFLICT`, rien d’écrit<br>quota restant qui baisse à chaque requête (relecture v13 tour 3, défaut 1) → analyse puis application acceptée<br>autre origine (second serveur) : `refused-url`, analyse refusée, aucune requête ni jeton reçus par l’autre serveur<br>hors du chemin de base (« /api/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/../v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>(+22) | `defauts/R1-ouverte-sans-moteur.txt` |
| R-2 | test de connexion d’une source par `remoteProbe` (PROPFIND) au lieu du module de la source | oui | R-2 : test de connexion d’une source : un `GET` de la première page, jamais `PROPFIND` | `defauts/R2-test-par-propfind.txt` |
| R-3 (premier cas) | empreinte des octets reçus (au lieu de la forme canonique) | oui | pages rendues dans un autre ordre et champ non relié (`updated_at`) changé entre analyse et application → application acceptée | `defauts/R3-empreinte-octets.txt` |
| R-3 (second cas, R-3 b unitaire) | forme canonique réduite à l’identifiant | oui | colonne reliée changée → forme différente | `defauts/R3-canonique-identifiant.txt` |
| R-3 (second cas, service) | lecture de l’analyse réutilisée à l’application, sans relecture | oui | R-1 : création par la requête de `sourceCreateRequest`, analyse, application confirmée ; `analysis.source` rendu ; `GET` seulement<br>colonne reliée changée entre analyse et application → `CONFLICT`, rien d’écrit<br>quota rendu par l’analyse, ou `null` s’il n’est pas annoncé<br>R-7 f : précondition (synchronisation appliquée, pages 1 et 2 reliées), puis coupure au milieu de la page 2 → analyse refusée avec motif, aucune ligne « disparue »<br>enregistrement disparu : signalé, jamais supprimé (seule décision : garder)<br>ticket fermé : changement de statut repris<br>transition interdite par le workflow : erreur de ligne, statut inchangé<br>lien orphelin (objet qui n’est plus sur ce poste) : ni rapproché ni recréé | `defauts/R3-lecture-reutilisee.txt` |
| R-3 (quota, relecture tour 3 défaut 1) | quota dans l’empreinte | oui | quota restant qui baisse à chaque requête (relecture v13 tour 3, défaut 1) → analyse puis application acceptée | `defauts/R3-quota-empreinte.txt` |
| R-4 a | arrêt après la première page | oui | `link-header` (RFC 8288, plusieurs `rel`)<br>`next-page-header` (`X-Next-Page`)<br>`offset-total` (décalage et total lus dans le corps)<br>`body-cursor` (curseur lu dans le corps)<br>`odata-next-link` (`@odata.nextLink`)<br>jeton déjà vu : fin (une source qui rend toujours le même curseur s’arrête à la deuxième page)<br>51e page : motif (liste incomplète, rien n’est conclu), 50 pages demandées | `defauts/R4a-premiere-page.txt` |
| R-4 a | jeton déjà vu non retenu | oui | jeton déjà vu : fin (une source qui rend toujours le même curseur s’arrête à la deuxième page) | `defauts/R4a-jeton-non-retenu.txt` |
| R-4 b et R-7 d | contrôle d’adresse retiré de l’échange | oui | autre origine (second serveur) : `refused-url`, analyse refusée, aucune requête ni jeton reçus par l’autre serveur<br>hors du chemin de base (« /api/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/../v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/%2e%2e/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>base sans « / » final (`…/api/v4`) : `/api/v4evil/x`, `/api/v4/../v4evil/x`, `/api/v4/%2e%2e/v4evil/x` refusées avant l’envoi, aucun jeton ; `/api/v4/…` permise<br>R-7 d : adresse refusée → `refused-url`, `no`, `null` ; 0 requête | `defauts/R4b-controle-retire.txt` |
| R-4 b | racine sans « / » final (racine = chemin de base, comme pour CalDAV) | oui | hors du chemin de base (« /api/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/../v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/%2e%2e/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>base sans « / » final (`…/api/v4`) : `/api/v4evil/x`, `/api/v4/../v4evil/x`, `/api/v4/%2e%2e/v4evil/x` refusées avant l’envoi, aucun jeton ; `/api/v4/…` permise | `defauts/R4b-racine-sans-barre.txt` |
| R-5 a | borne de 5 000 non appliquée dans la lecture | oui | R-5 a : plus de 5 000 enregistrements (10 pages de 1 000) → refus avec le motif de la lecture après la page 6, 6 requêtes, rien d’écrit | `defauts/R5a-borne-5000.txt` |
| R-5 b | `maxBytes` par échange au lieu du budget restant (somme après lecture gardée, forme de caldav.ts) | oui | R-5 b : 50 pages de 1 Mio → refus « … dépasse la taille maximale de 10 Mo … », 11 requêtes au plus ; l’échange k reçoit le budget moins les corps déjà lus ; appels observés = requêtes reçues ; tas borné | `defauts/R5b-par-echange.txt` |
| R-5 b | aucun budget total, seule la borne de 10 Mio par échange | oui | R-5 b : 50 pages de 1 Mio → refus « … dépasse la taille maximale de 10 Mo … », 11 requêtes au plus ; l’échange k reçoit le budget moins les corps déjà lus ; appels observés = requêtes reçues ; tas borné | `defauts/R5b-sans-budget.txt` |
| R-5 b (relecture tour 3 défaut 5) | lecture par `exchangeTyped` (hors de l’enveloppe observée), avec `maxBytes` par échange | oui | autre origine (second serveur) : `refused-url`, analyse refusée, aucune requête ni jeton reçus par l’autre serveur<br>hors du chemin de base (« /api/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/../v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/%2e%2e/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>R-5 b : 50 pages de 1 Mio → refus « … dépasse la taille maximale de 10 Mo … », 11 requêtes au plus ; l’échange k reçoit le budget moins les corps déjà lus ; appels observés = requêtes reçues ; tas borné<br>R-7 f : précondition (synchronisation appliquée, pages 1 et 2 reliées), puis coupure au milieu de la page 2 → analyse refusée avec motif, aucune ligne « disparue » | `defauts/R5b-contournement.txt` |
| R-6 | quota absent lu comme 0 | oui | quota non annoncé : `null`, jamais 0 ni déduit<br>403 avec `X-RateLimit-Remaining: 0` : quota atteint ; 403 sans quota épuisé : non<br>R-1 : création par la requête de `sourceCreateRequest`, analyse, application confirmée ; `analysis.source` rendu ; `GET` seulement<br>quota rendu par l’analyse, ou `null` s’il n’est pas annoncé | `defauts/R6-quota-absent-zero.txt` |
| R-6 | attente sans plafond | oui | `Retry-After: 30` → arrêt lisible, jamais une attente au-delà de 10 s<br>429 avec `Retry-After: 30` → arrêt lisible, sans attendre | `defauts/R6-attente-sans-plafond.txt` |
| R-6 | 403 lu comme refus d’accès | oui | 403 avec `X-RateLimit-Remaining: 0` → arrêt pour quota, pas un refus d’accès | `defauts/R6-403-acces.txt` |
| R-7 a | reprise sans échange préalable (`mayReuseConnection` ignorée) | oui | R-7 a : `GET` coupé au premier échange avec l’origine → `reset`, `maybe` ; un seul `GET` reçu | `defauts/R7a-sans-echange-prealable.txt` |
| R-7 b | écriture reprise (PATCH ajouté à RETRYABLE_METHODS) | oui | R-7 b : précondition (`GET` abouti, puis `GET` coupé repris une fois), puis PATCH coupé → `reset`, `maybe` ; un seul envoi | `defauts/R7b-ecriture-PATCH.txt` |
| R-7 b | écriture reprise (PUT ajouté à RETRYABLE_METHODS) | oui | R-7 b : précondition (`GET` abouti, puis `GET` coupé repris une fois), puis PUT coupé → `reset`, `maybe` ; un seul envoi | `defauts/R7b-ecriture-PUT.txt` |
| R-7 b | écriture reprise (POST ajouté à RETRYABLE_METHODS) | oui | R-7 b : précondition (`GET` abouti, puis `GET` coupé repris une fois), puis POST coupé → `reset`, `maybe` ; un seul envoi | `defauts/R7b-ecriture-POST.txt` |
| R-7 b | écriture reprise (DELETE ajouté à RETRYABLE_METHODS) | oui | R-7 b : précondition (`GET` abouti, puis `GET` coupé repris une fois), puis DELETE coupé → `reset`, `maybe` ; un seul envoi | `defauts/R7b-ecriture-DELETE.txt` |
| R-7 b | reprise retirée (la précondition échoue) | oui | R-7 b : précondition (`GET` abouti, puis `GET` coupé repris une fois), puis PATCH coupé → `reset`, `maybe` ; un seul envoi<br>R-7 b : précondition (`GET` abouti, puis `GET` coupé repris une fois), puis PUT coupé → `reset`, `maybe` ; un seul envoi<br>R-7 b : précondition (`GET` abouti, puis `GET` coupé repris une fois), puis POST coupé → `reset`, `maybe` ; un seul envoi<br>R-7 b : précondition (`GET` abouti, puis `GET` coupé repris une fois), puis DELETE coupé → `reset`, `maybe` ; un seul envoi | `defauts/R7b-reprise-retiree.txt` |
| R-7 c | échec de connexion classé `sent: 'maybe'` | oui | R-7 c : port fermé → `unreachable`, `no`, `ECONNREFUSED` | `defauts/R7c-connexion-maybe.txt` |
| R-7 e | délai classé `sent: 'no'` | oui | R-7 e : délai dépassé → `timeout`, `maybe` | `defauts/R7e-delai-no.txt` |
| R-7 f | page coupée lue comme la fin de la liste | oui | autre origine (second serveur) : `refused-url`, analyse refusée, aucune requête ni jeton reçus par l’autre serveur<br>hors du chemin de base (« /api/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/../v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/%2e%2e/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>R-5 b : 50 pages de 1 Mio → refus « … dépasse la taille maximale de 10 Mo … », 11 requêtes au plus ; l’échange k reçoit le budget moins les corps déjà lus ; appels observés = requêtes reçues ; tas borné<br>R-7 f : précondition (synchronisation appliquée, pages 1 et 2 reliées), puis coupure au milieu de la page 2 → analyse refusée avec motif, aucune ligne « disparue » | `defauts/R7f-coupure-fin.txt` |
| R-8 (identifiant exact) | mode `calendar-incoming` pour une source (contrôle UID) | oui | R-1 : création par la requête de `sourceCreateRequest`, analyse, application confirmée ; `analysis.source` rendu ; `GET` seulement<br>pages rendues dans un autre ordre et champ non relié (`updated_at`) changé entre analyse et application → application acceptée<br>colonne reliée changée entre analyse et application → `CONFLICT`, rien d’écrit<br>quota restant qui baisse à chaque requête (relecture v13 tour 3, défaut 1) → analyse puis application acceptée<br>autre origine (second serveur) : `refused-url`, analyse refusée, aucune requête ni jeton reçus par l’autre serveur<br>hors du chemin de base (« /api/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/../v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>hors du chemin de base (« /api/v4/%2e%2e/v4evil/x ») : refusée, analyse refusée, aucune requête de plus<br>(+12) | `defauts/R8-mode-agenda.txt` |
| R-8 (titre) | rapprochement par titre (première synchronisation d’une source par le plan de l’import) | oui | identifiant distant exact (« AB-1 » et « ab-1 » sont deux enregistrements), clé « Identifiant », aucun contrôle `UID`<br>jamais rapproché par titre : un objet de même titre reste à part, un objet est créé<br>identifiant en double : les deux lignes en erreur (R2 a), rien de créé | `defauts/R8-rapprochement-titre.txt` |
| R-8 (doublon) | première des deux lignes gardée | oui | identifiant en double : les deux lignes en erreur (R2 a), rien de créé | `defauts/R8-premiere-ligne-gardee.txt` |
| R-8 (disparu) | disparition proposée en suppression | oui | enregistrement disparu : signalé, jamais supprimé (seule décision : garder) | `defauts/R8-disparition-suppression.txt` |
| R-8 (ticket fermé) | colonne de statut lue à la création seulement | oui | ticket fermé : changement de statut repris<br>transition interdite par le workflow : erreur de ligne, statut inchangé | `defauts/R8-statut-creation-seule.txt` |
| R-8 (transition interdite) | écriture de service sans contrôle du workflow (conditions de transition non vérifiées par le plan) | oui | transition interdite par le workflow : erreur de ligne, statut inchangé | `defauts/R8-workflow-non-controle.txt` |
| R-8 (lien orphelin) | lien orphelin recréé | oui | lien orphelin (objet qui n’est plus sur ce poste) : ni rapproché ni recréé | `defauts/R8-orphelin-recree.txt` |
| R-8 (première synchronisation) | première synchronisation non signalée | oui | R-1 : création par la requête de `sourceCreateRequest`, analyse, application confirmée ; `analysis.source` rendu ; `GET` seulement<br>première synchronisation sensible (une politique ne l’appliquerait pas) | `defauts/R8-premiere-non-signalee.txt` |
| R-8 (garde de run) | garde `SOURCE_MANUAL` absente de `run` | oui | mode politique refusé (`setPolicy`), et `run` refusé même avec une politique rangée en base : `reasons` = [`SOURCE_MANUAL`], rien d’écrit | `defauts/R8-garde-run.txt` |
| R-8 (garde de setPolicy) | garde `SOURCE_MANUAL` absente de `setPolicy` | oui | mode politique refusé (`setPolicy`), et `run` refusé même avec une politique rangée en base : `reasons` = [`SOURCE_MANUAL`], rien d’écrit | `defauts/R8-garde-setpolicy.txt` |
| R-8 (secret masqué) | en-tête `authorization` repris dans le motif d’un 401 (lecture et test de la source) | oui | secret masqué : un 401 ne reprend ni le jeton, ni `Bearer`, ni `authorization` (lecture et test, avant tout masquage du service) | `defauts/R8-authorization-401.txt` |
| R-9 b | sens permis, non exigé (règle de la v3) | oui | `rest` rangé sans `spreadsheet.direction` → refus partout, 0 requête<br>création sans sens → refus ; création entrante → acceptée ; modification qui retire le sens → refus ; qui l’ajoute → acceptée | `defauts/R9b-sens-non-exige.txt` |
| R-9 b | règle 6 absente | oui | version du descripteur changée → refus partout, 0 requête<br>version changée après une synchronisation : `update` à la version à jour accepté, liens gardés, analyse permise | `defauts/R9b-regle6-absente.txt` |
| R-9 b | `both` traité | oui | `both` rangé → refus partout, 0 requête | `defauts/R9b-both-traite.txt` |
| R-10 | sans `encodeURIComponent` | oui | la valeur `../../../x` est encodée : l’adresse reste sous le chemin de base<br>« ... », « a..b » et « %2e%2e » gardés, sous le chemin de base | `defauts/R10-sans-encodage.txt` |
| R-10 | contrôle d’en-tête sensible à la casse | oui | en-tête interdit refusé sous les deux formes : « Authorization » et « authorization »<br>en-tête interdit refusé sous les deux formes : « Cookie » et « cookie »<br>en-tête interdit refusé sous les deux formes : « Proxy-Authorization » et « proxy-authorization »<br>en-tête interdit refusé sous les deux formes : « Host » et « host » | `defauts/R10-casse-entete.txt` |
| R-10 | `~1` non décodé | oui | `~1` vaut « / », `~0` vaut « ~ », index de tableau, absent = undefined | `defauts/R10-tilde1.txt` |
| R-10 | seconde défense retirée de `resourceUrl` | oui | valeur « .. », valeur « . » et deux valeurs « . » accolées refusées (seconde défense) | `defauts/R10-seconde-defense.txt` |
| R-10 | `..` admis par la règle 6 | oui | valeur « .. » refusée avec son motif (alors que le motif du paramètre admet les points) | `defauts/R10-regle6-dotdot.txt` |
| R-11 a | descripteur offert dès qu’une entrée le porte, sans lire `activatable` | oui | catalogue de la version, et entrée REST « conçue » portant un descripteur : `offeredSourceKinds` vide<br>`RestSourceForm` lit le catalogue : rien avec le catalogue de la version ni avec une entrée « conçue » ; le descripteur avec une entrée activable | `defauts/R11a-rest-sans-activatable.txt` |
| R-11 a | genre standard proposé dès qu’une entrée porte son identifiant, sans lire `activatable` | oui | catalogue de la version, et entrée REST « conçue » portant un descripteur : `offeredSourceKinds` vide | `defauts/R11a-standard-sans-activatable.txt` |
| R-11 b | version non comparée | oui | → `['rest']`, et `restDescriptorsOffered` rend ce descripteur ; version différente → rien | `defauts/R11b-version.txt` |
| R-11 c | envoi sans `direction` | oui | objet exact : tableur, `rest` avec `source`, colonne des identifiants distants, sens entrant, maîtres « la source » | `defauts/R11c-sans-direction.txt` |
| R-11 c | maîtres laissés à `project` | oui | objet exact : tableur, `rest` avec `source`, colonne des identifiants distants, sens entrant, maîtres « la source » | `defauts/R11c-maitres-project.txt` |
| R-11 d | motif du paramètre non rendu | oui | vue rendue en statique : libellé du descripteur, paramètre, motif affiché et attribut `pattern` | `defauts/R11d-motif.txt` |
| R-11 d | descripteurs fournis rendus sans lire le catalogue (avec `vi.mock`) | oui | `RestSourceForm` lit le catalogue : rien avec le catalogue de la version ni avec une entrée « conçue » ; le descripteur avec une entrée activable | `defauts/R11d-sans-catalogue.txt` |
| R-12 (e2e) | choix « Depuis un outil » rendu sans condition | oui | 1 tests/e2e/connectors-sources.spec.ts:11:5 › R-12 : aucun choix « Depuis un outil » sans entrée de source activable (11.4s)<br>tests/e2e/connectors-sources.spec.ts:11:5 › R-12 : aucun choix « Depuis un outil » sans entrée de source activable | `defauts/R12-sans-condition.txt` |
| R-12 (e2e, variante) | genre standard proposé dès que son entrée est au catalogue, sans lire `activatable` (catalogue chargé dans l’application assemblée) | oui | 1 tests/e2e/connectors-sources.spec.ts:11:5 › R-12 : aucun choix « Depuis un outil » sans entrée de source activable (11.4s)<br>tests/e2e/connectors-sources.spec.ts:11:5 › R-12 : aucun choix « Depuis un outil » sans entrée de source activable | `defauts/R12-sans-activatable.txt` |

## Sorties caractéristiques (extraits des fichiers `defauts/<id>.txt`)

- `R1-ouverte-sans-moteur` : `PosError: La connexion est incomplète ou invalide.` à la création par `sourceCreateRequest` (R-1, R-2 ; 30 rouges du fichier).
- `R2-test-par-propfind` : R-2 seul rouge (`PROPFIND` envoyé au lieu du `GET` de la première page).
- `R3-empreinte-octets` : `PosError: Le fichier, les objets du projet ou la connexion ont changé depuis l’analyse` sur le premier cas de R-3 seul.
- `R3-canonique-identifiant` : rouge **sur l'essai unitaire** R-3 b (« colonne reliée changée → forme différente »). Le second cas de
  R-3 dans le service reste **vert** avec ce défaut (1 rouge sur 65) : l'empreinte d'application couvre aussi les lignes publiées,
  comme l'annonçait la relecture du tour 3 (défaut 3) ; c'est pourquoi la preuve est l'essai unitaire.
- `R3-lecture-reutilisee` (défaut nommé pour le cas de service, relecture tour 3, défaut 3) : rouge sur « colonne reliée changée entre
  analyse et application » (l'analyse rend la lecture gardée, la ligne mise à jour n'apparaît pas : `expected undefined to be 'Ticket 1'`) ;
  rouges aussi R-1 (2 `GET` au lieu de 4), quota, R-7 f… (8 rouges).
- `R3-quota-empreinte` : `CONFLICT` sur « quota restant qui baisse à chaque requête », seul rouge.
- `R4b-controle-retire` : l'autre serveur reçoit la requête ; 6 rouges (R-4 b ×5, R-7 d).
- `R4b-racine-sans-barre` : `/api/v4evil/x: expected { ok: true … }` (requête et jeton reçus) ; les trois cas de service hors du chemin de base rouges.
- `R5a-borne-5000` : motif de `planSheetSync` à la place de celui de la lecture (« Le fichier contient 10 000 lignes : la limite est de 5 000. » et « Le fichier réécrit compterait 10 000 lignes… ») ; l'essai s'arrête à cette assertion, avant celle du nombre de requêtes (6 attendues).
- `R5b-par-echange` : `échange 2: expected 10485760 to be 9437317`.
- `R5b-sans-budget` : aucun refus (`expected [] to deeply equal [ StringMatching{…} ]`), 50 pages lues.
- `R5b-contournement` (relecture tour 3, défaut 5) : `appels observés = requêtes reçues: expected +0 to be 11`.
- `R6-attente-sans-plafond` : unitaire `{ kind: 'wait', ms: 30000 }` ; intégration : délai de l'essai dépassé (20 s) pendant l'attente de 30 s.
- `R6-403-acces` : motif « accès refusé par l’outil (403) » au lieu du quota.
- `R7*` : chaque défaut rend rouge son seul cas (R-7 a : deux `GET` ; R-7 b : deux envois de la méthode ; reprise retirée : les 4 préconditions ; R-7 c ; R-7 e).
- `R7f-coupure-fin` : analyse acceptée, lignes « disparues » (et, conséquence de la forme du défaut, R-4 b et R-5 b rouges aussi : toute erreur après la page 1 avalée).
- `R8-garde-run` : `reasons` vaut les raisons de la politique (première synchronisation…) au lieu de `[SOURCE_MANUAL]`.
- `R8-garde-setpolicy` : `promise resolved … instead of rejecting` (politique acceptée).
- `R8-authorization-401` : `expected 'Lecture de la source « 127.0.0.1:… » …' not to contain 'jeton-essai-4242'` (lecture directe, avant le masquage du service).
- `R8-workflow-non-controle` : `expected 'update' to be 'error'`.
- `R9b-sens-non-exige` : la connexion rangée sans sens est lue (`promise resolved "{ ok: true, … }" instead of rejecting` au test de connexion), et la création sans sens est acceptée.
- `R12-sans-condition`, `R12-sans-activatable` (e2e, application assemblée) : trois libellés au lieu de deux, « Depuis un outil » rendu.

## Non joué, et pourquoi

- R-11 d, variante « sans `vi.mock` » (la fiche note que le défaut reste vert sans lui) : non rejouée ; ce n'est pas un défaut nommé
  de la table, seulement l'explication du `vi.mock`.

---

# Reprise 1 (relecture adverse 1, 2026-10-20)

Code de la reprise : commit `f859ffa3` (branche `cf1a-build`), puis inchangé pendant les injections (seule la fiche change ensuite).
Même méthode (`scripts/jouer.py`, sortie choisie par `CF1A_OUT`), sorties sous `defauts-reprise-1/` : `<id>.txt`,
`resultats.jsonl`, journaux `jouer-nouveaux.log`, `jouer-anciens.log`, `jouer-r3-dernier.log`, `jouer-e2e.log` ; chaque passage
finit par « arbre après rétablissement : propre ». Liste des remplacements : `scripts/defauts-reprise-1.py` (12 défauts nouveaux)
et `scripts/defauts.py` (52 défauts unitaires et d'intégration, 2 défauts e2e), tous rejoués sur le code de la reprise.

**Bilan** : 76 passages, **64 défauts distincts**, **tous rouges** et chacun rouge sur chaque essai attendu (`manquants` vide) :
12 nouveaux + 52 précédents (dont `R3-canonique-identifiant`, rejoué sous sa forme nouvelle, qui exige aussi le cas de service) ;
e2e : `R12-sans-condition` et `R12-sans-activatable` rouges (construction puis `run-e2e.mjs`).

## Défauts nommés nouveaux (relecture 1, défauts 1 à 7)

| Essai | Défaut injecté | Rouge constaté | Essais rouges (sortie) | Fichier de sortie |
|---|---|---|---|---|
| R-3 (second cas : R-3 b unitaire et cas de service de l’empreinte publiée) | forme canonique réduite à l’identifiant (dans `canonicalSource`) | oui | colonne reliée changée → forme différente<br>empreinte publiée de la source (`analysis.file.sha256`) : égale si les pages changent d’ordre ou si des colonnes non reliées changent ; différente si une colonne reliée change (relecture 1, défaut 1) | `defauts-reprise-1/R3-canonique-identifiant.txt` |
| R-3 (cas de service de l’empreinte publiée) | forme canonique réduite à l’identifiant par le service (colonnes reliées non transmises à la lecture, `linked: []`) | oui | empreinte publiée de la source (`analysis.file.sha256`) : égale si les pages changent d’ordre ou si des colonnes non reliées changent ; différente si une colonne reliée change (relecture 1, défaut 1) | `defauts-reprise-1/R3-colonnes-non-transmises.txt` |
| R-4 a dans le moteur (plus de 50 pages) | motif de pagination lu comme la fin (`step.kind === 'problem'` → fin de la boucle) | oui | plus de 50 pages lues par le moteur → analyse refusée avec le motif de la pagination, 50 requêtes, aucune disparition conclue | `defauts-reprise-1/R4m-motif-pagination-fin.txt` |
| R-4 a dans le moteur (page écartée par `skipIf`) | page dont tous les enregistrements sont écartés par `skipIf` lue comme une page vide (fin) | oui | première page faite seulement d’enregistrements écartés par `skipIf` (demandes de fusion) : la lecture continue à la page 2 | `defauts-reprise-1/R4m-page-ecartee-vide.txt` |
| R-6 (une seule attente) | plusieurs attentes de quota par lecture (`waited = true` retiré) | oui | une seule attente par lecture (relecture 1, défaut 4) : deux 429 `Retry-After: 1` de suite → arrêt « de nouveau après une attente », deux requêtes | `defauts-reprise-1/R6-attentes-repetees.txt` |
| R-1 (doublon, §3.2 point 9) | doublon refusé pour la même adresse de base et le même genre, quelles que soient les valeurs (forme qui passe le contrôle de types) | oui | doublon (§3.2, point 9 ; relecture 1, défaut 5) : la **même** source refusée ; même adresse de base avec d’autres valeurs (autre projet, filtre) acceptée | `defauts-reprise-1/R1-doublon-par-adresse.txt` |
| R-5 b (pic pendant la lecture) | corps des pages gardés jusqu’à la fin (JSON lu de chaque page gardé dans un tableau local) | oui | R-5 b (pic, relecture 1, défaut 6) : pendant la lecture de 16 pages de 1 Mio, le pic du tas et des tampons reste sous 6 Mio (corps brut libéré page à page ; meilleure de trois mesures) | `defauts-reprise-1/R5b-corps-gardes.txt` |
| R-5 b (pic pendant la lecture, variante) | octets reçus de chaque page gardés jusqu’à la fin (`res.body` gardé) | oui | R-5 b (pic, relecture 1, défaut 6) : pendant la lecture de 16 pages de 1 Mio, le pic du tas et des tampons reste sous 6 Mio (corps brut libéré page à page ; meilleure de trois mesures) | `defauts-reprise-1/R5b-octets-gardes.txt` |
| R-10 (motif refusé par le drapeau `v`) | schéma qui compile le motif avec `u` seulement (forme livrée au tour précédent) | oui | motif invalide sous le drapeau `v` du navigateur refusé (relecture 1, défaut 7) : `[a-z0-9-]*`, permis en `u`, refusé avec son motif ; `[a-z0-9\-]*` permis<br>motif propre au drapeau `v` (`[\w--\d]+`, différence de classes) : accepté par le schéma, appliqué par la règle 6 comme par le navigateur (relecture 1, défaut 7) | `defauts-reprise-1/R10-motif-u-seulement.txt` |
| R-10 (règle 6 et drapeau `v`) | règle 6 compilée avec `u` (autre compilation que le navigateur) | oui | motif propre au drapeau `v` (`[\w--\d]+`, différence de classes) : accepté par le schéma, appliqué par la règle 6 comme par le navigateur (relecture 1, défaut 7) | `defauts-reprise-1/R10-regle6-en-u.txt` |
| R-11 d (motif rendu permis par le navigateur) | motif du descripteur d’essai du formulaire invalide en `v` (`^[a-z0-9-]+$`, ignoré par Chromium) | oui | vue rendue en statique : libellé du descripteur, paramètre, motif affiché et attribut `pattern`<br>motif rendu permis par le navigateur (relecture 1, défaut 7) : le descripteur passe le schéma, et chaque attribut `pattern` se compile comme le navigateur le compile (`^(?:motif)$`, drapeau `v`) | `defauts-reprise-1/R11d-motif-essai-u.txt` |
| R-10 (descripteur générique des essais) | motifs du profil générique invalides en `v` (`[a-z0-9-]*`, forme du tour précédent) | oui | témoin : le descripteur générique des essais d’intégration passe le schéma | `defauts-reprise-1/R10-profil-generique-u.txt` |

Raisons des rouges (lues dans les sorties) :
- `R3-canonique-identifiant` : **le cas de service est maintenant rouge** (« colonne reliée « Titre » changée: expected 'f778b45a…'
  not to be 'f778b45a…' »), avec R-3 b unitaire (2 rouges). Avant la reprise : 1 rouge sur 65, le cas de service vert.
- `R3-colonnes-non-transmises` (I3 de la relecture, `linked: []` dans `sourceContext`) : même rouge sur le cas de service. Avant : 105
  verts sur 105.
- `R4m-motif-pagination-fin` (I1) : `expected [] to deeply equal [ Array(1) ]` (analyse acceptée sans motif).
- `R4m-page-ecartee-vide` (I2) : `expected { kind: 'rest', … } to match object { pages: 2, records: 2 }` (lecture arrêtée à la page 1).
- `R6-attentes-repetees` (I5) : `promise resolved "{ …(7) }" instead of rejecting`.
- `R1-doublon-par-adresse` (I6b, forme qui passe le contrôle de types) : `PosError: La connexion est incomplète ou invalide.` à la
  création pour l'autre projet.
- `R5b-corps-gardes` (I4) : pics 15,96 / 14,07 / 15,04 Mio, 14,07 Mio au mieux (16 pages ; seuil 6 Mio). `R5b-octets-gardes` (variante,
  `res.body` gardé) : 13,95 / 15,06 / 15,02 Mio. Au premier passage, à 10 pages : 8,93 / 10,05 / 9,05 et 8,92 / 10,05 / 8,05 Mio,
  marge jugée trop faible (voir « Calibrage »).
- `R5b-contournement` (rejoué) : toujours « appels observés = requêtes reçues: expected +0 to be 11 » ; d'autres cas rouges aussi, par
  la forme du défaut (l'échange typé rend `refused-url` ou `reset` sans lever).
- `R10-motif-u-seulement` : `expected [Function] to throw an error` (schéma qui accepte `[a-z0-9-]*`) et le cas du motif propre à `v`.
- `R10-regle6-en-u` : `SyntaxError: Invalid regular expression: /^(?:[\w--\d]+)$/u: Invalid character class`.
- `R11d-motif-essai-u`, `R10-profil-generique-u` : « Motif invalide : expression régulière attendue, compilable avec le drapeau « v »
  du navigateur ».

## Calibrage de la mesure du pic (R-5 b, défaut 6 de la relecture)

- Première forme (copiée du témoin de la relecture) : la dernière mesure, après la lecture, était prise **sans** collecte ; elle comptait
  les déchets de la dernière page (pics de 3 à 11 Mio avec le code corrigé, `calibrage-pic-2.txt`). Corrigé : collecte avant la dernière
  mesure. Ensuite, code corrigé : 1,96 à 2,13 Mio au mieux (`calibrage-pic-4.txt`, `pic-code-corrige.txt` : cinq passages, 1,96 /
  1,97 / 1,96 / 1,96 / 1,97 Mio au mieux).
- Mesure retenue : tas **et** tampons (`heapUsed + arrayBuffers`), pour voir aussi des octets reçus gardés (`Uint8Array`, hors du
  tas) ; 16 pages de 1 Mio (10 pages laissaient une marge de 2 Mio seulement avec les défauts) ; seuil 6 Mio.

## Électron : motifs appliqués par le navigateur (relecture 1, défaut 7)

`scripts/pattern-electron-reprise/main.js`, Electron 44.7.0 / Chromium 152.0.7977.130 (binaire `electron-dist`, somme vérifiée par la
construction et par la relecture 1) : les motifs livrés (`[a-z0-9][a-z0-9.\-]*`, `[a-z0-9\-]*`, `^[a-z0-9\-]+$`) et le motif propre à
`v` (`[\w--\d]+`) rendent `checkValidity` faux pour une valeur hors motif et vrai pour une valeur conforme ; le témoin `[a-z0-9-]*`
reste ignoré (vrai pour « ABC »). Sortie : `pattern-electron-reprise.txt` (« RÉSULTAT : conforme », code 0).

## Non joué, et pourquoi

- La variante N2b (« borne de 5 000 contrôlée seulement après la dernière page ») a été jouée par la relecture 1, pas par la reprise.

---

# Reprise 2 (relecture adverse 2, 2026-10-20)

Code de la reprise : commit `3778c2ea` (branche `cf1a-build`), inchangé pendant les injections (la fiche change ensuite, commit
`a46a5b12`). Méthode : `scripts/jouer2.py`, copie de `jouer.py` qui **contrôle les types du défaut** (`tsc -p tsconfig.node.json`)
avant l'essai quand le défaut porte `tsc=True` ; un défaut ne compte rouge que si ce contrôle rend 0, si la commande échoue et si chaque
essai attendu est rouge (`manquants` vide). Chaque remplacement est écrit en tête de sa sortie. Liste : `scripts/defauts-reprise-2.py`
(10 défauts nommés, 3 variantes, et le rejeu de la variante N2b). Les défauts précédents sont rejoués par `jouer.py` avec
`scripts/defauts.py` et `scripts/defauts-reprise-1.py`. Sorties sous `defauts-reprise-2/` :
- `<id>.txt` et `resultats.jsonl` pour les défauts de la reprise 2 ;
- `anciens/` (défauts de `defauts.py`, dont les deux e2e) et `reprise-1/` (défauts de la reprise 1) ;
- journaux `jouer-nouveaux.log`, `jouer-variantes.log`, `jouer-n2b.log`, `jouer-anciens.log`, `jouer-reprise-1.log`, `jouer-e2e.log` ;
  chaque passage finit par « arbre après rétablissement : propre » ;
- `bilan.txt` : décompte relu par script.

**Bilan** : 80 passages, **79 défauts distincts, tous rouges**, chacun sur chaque essai attendu :
- 13 défauts nouveaux (10 nommés, 3 variantes), contrôle de types à 0 pour chacun ;
- 63 défauts unitaires et d'intégration précédents (52 de `defauts.py`, 12 de la reprise 1, `R3-canonique-identifiant` commun aux deux
  listes, joué deux fois) ;
- la variante N2b de R-5 a (« borne contrôlée seulement après la dernière page »), jouée jusqu'ici par les relectures seules ;
- les 2 défauts e2e (`R12-sans-condition`, `R12-sans-activatable` : construction puis `run-e2e.mjs`, trois libellés au lieu de deux).

**Passage invalide** : le premier passage e2e a échoué avant tout essai, parce que `TMPDIR=/tmp/cf1ae` n'existait pas (`mkdtemp`
ENOENT). Il est gardé sous `defauts-reprise-2/e2e-passage-invalide/` et n'est pas compté. Le dossier a été créé, puis le passage
rejoué (rouge, `jouer-e2e.log`), puis le dossier retiré.

## Défauts nommés nouveaux (relecture 2, défauts 1 à 5 et 7)

| Essai | Défaut injecté | `tsc` | Rouge constaté | Essais rouges | Raison (première assertion) | Sortie |
|---|---|---|---|---|---|---|
| R-4 a (`offset-total`, total illisible) | total non numérique lu comme 0 (`Number(total)`, forme livrée avant la reprise 2) | 0 | oui | `offset-total`, total illisible (null) → motif, jamais la fin (relecture 2, défaut 1)<br>`offset-total`, total illisible ("") → motif, jamais la fin (relecture 2, défaut 1)<br>`offset-total`, total illisible (false) → motif, jamais la fin (relecture 2, défaut 1)<br>`offset-total`, total illisible ([]) → motif, jamais la fin (relecture 2, défaut 1)<br>`offset-total`, total illisible (-1) → motif, jamais la fin (relecture 2, défaut 1)<br>`offset-total`, total illisible ("1e3") → motif, jamais la fin (relecture 2, défaut 1) | AssertionError: expected { kind: 'end' } to deeply equal { kind: 'problem', …(1) } | `defauts-reprise-2/R4a-total-lu-comme-0.txt` |
| R-1 (clé et colonnes d’une source) | clé d’une source non contrôlée (`idColumn` libre ; forme I5 de la relecture 2) | 0 | oui | clé et colonnes d’une source (§2.3, §3.2 point 9 ; relecture 2, défaut 2) : colonne des identifiants autre que « Identifiant », ou colonne r | AssertionError: création, clé « Adresse »: expected undefined to be 'VALIDATION' // Object.is equality | `defauts-reprise-2/R1-cle-non-controlee.txt` |
| R-1 (clé et colonnes d’une source) | colonne hors du descripteur acceptée (forme I6 de la relecture 2) | 0 | oui | clé et colonnes d’une source (§2.3, §3.2 point 9 ; relecture 2, défaut 2) : colonne des identifiants autre que « Identifiant », ou colonne r | AssertionError: création, colonne « Inconnue »: expected undefined to be 'VALIDATION' // Object.is equality | `defauts-reprise-2/R1-colonne-hors-descripteur.txt` |
| R-3 (nombre de pages changé) | nombre de pages dans l’empreinte d’application (quota restant exclu ; forme I1 de la relecture 2) | 0 | oui | nombre de pages changé sans changement des enregistrements retenus (demandes de fusion ajoutées après l’analyse, écartées par `skipIf` ; rel | PosError: Le fichier, les objets du projet ou la connexion ont changé depuis l’analyse : rien n’a été modifié. Vérifiez la nouvelle analyse puis confirmez à nou | `defauts-reprise-2/R3-pages-empreinte.txt` |
| R-6 (budget de temps) | budget de temps de la lecture ignoré (contrôle de `budget.deadline` retiré de `readRest` ; forme I2) | 0 | oui | budget de temps de la lecture (§2.5 ; relecture 2, défaut 4) : déjà épuisé → refus avec motif, aucune requête ; épuisé entre deux pages → re | AssertionError: promise resolved "{ …(8) }" instead of rejecting | `defauts-reprise-2/R6-budget-temps-ignore.txt` |
| R-6 (attente au-delà du temps restant) | `rateDecision` sans le temps restant de la lecture (`+∞` ; forme I3) | 0 | oui | attente demandée au-delà du temps de lecture restant (`Retry-After: 5`, 2 s restantes ; relecture 2, défaut 4) → arrêt sans attendre, motif  | AssertionError: expected PosError: Lecture de la source « 127.0.0.… { …(2) } to match object { code: 'CONFLICT', …(1) } | `defauts-reprise-2/R6-attente-hors-budget.txt` |
| descripteurs du service (`connectors-descriptor-source.test.ts`) | version non comparée par le service (`d.id === ref.id` seul ; forme I4) | 0 | oui | même identifiant et même version → rendu, avec son entrée ; version différente → rien (ni descripteur, ni entrée) | AssertionError: expected [ { descriptor: { …(14) }, …(3) } ] to deeply equal [] | `defauts-reprise-2/DS-version-non-comparee.txt` |
| descripteurs du service (`connectors-descriptor-source.test.ts`) | `activatable` non lu de l’entrée du catalogue (vrai partout, liste et contexte) | 0 | oui | même identifiant et même version → rendu, avec son entrée ; version différente → rien (ni descripteur, ni entrée)<br>`activatable` lu de l’entrée du catalogue (état testé), pour la liste comme pour le contexte de la règle | AssertionError: expected [ [ 'essai-rest', …(4) ] ] to deeply equal [ [ 'essai-rest', …(4) ] ] | `defauts-reprise-2/DS-activatable-non-lu.txt` |
| R-5 (cellule coupée) | coupure non comptée par la lecture (`cut` de la page ignoré, forme livrée avant la reprise 2) | 0 | oui | cellule de plus de 10 000 caractères : coupée, coupure comptée par la lecture et signalée par l’analyse (relecture 2, défaut 7) ; 10 000 car | AssertionError: expected +0 to be 1 // Object.is equality | `defauts-reprise-2/R5-coupure-non-comptee.txt` |
| R-5 (cellule coupée) | coupure comptée mais non signalée par l’analyse (avertissement absent pour une seule cellule) | 0 | oui | cellule de plus de 10 000 caractères : coupée, coupure comptée par la lecture et signalée par l’analyse (relecture 2, défaut 7) ; 10 000 car | AssertionError: expected [] to deeply equal [ Array(1) ] | `defauts-reprise-2/R5-coupure-non-signalee.txt` |
| R-6 (budget de temps, variante) | budget de temps contrôlé seulement avant la première page (jamais entre deux pages) | 0 | oui | budget de temps de la lecture (§2.5 ; relecture 2, défaut 4) : déjà épuisé → refus avec motif, aucune requête ; épuisé entre deux pages → re | AssertionError: promise resolved "{ …(8) }" instead of rejecting | `defauts-reprise-2/R6-budget-avant-premiere-page.txt` |
| R-1 (clé et colonnes, variante) | clé d’une source contrôlée à la création seulement (modification libre) | 0 | oui | clé et colonnes d’une source (§2.3, §3.2 point 9 ; relecture 2, défaut 2) : colonne des identifiants autre que « Identifiant », ou colonne r | AssertionError: modification, clé « Adresse »: expected undefined to be 'VALIDATION' // Object.is equality | `defauts-reprise-2/R1-cle-creation-seulement.txt` |
| R-1 (clé et colonnes, variante) | colonnes du descripteur contrôlées à la création seulement (modification libre) | 0 | oui | clé et colonnes d’une source (§2.3, §3.2 point 9 ; relecture 2, défaut 2) : colonne des identifiants autre que « Identifiant », ou colonne r | AssertionError: modification, colonne « Inconnue »: expected undefined to be 'VALIDATION' // Object.is equality | `defauts-reprise-2/R1-colonnes-creation-seulement.txt` |
| R-5 a (variante) | borne de 5 000 contrôlée seulement après la dernière page | 0 | oui | R-5 a : plus de 5 000 enregistrements (10 pages de 1 000) → refus avec le motif de la lecture après la page 6, 6 requêtes, rien d’écrit | AssertionError: expected [ '1', '2', '3', '4', '5', '6', …(4) ] to deeply equal [ '1', '2', '3', '4', '5', '6' ] | `defauts-reprise-2/R5a-borne-en-fin.txt` |

Ce que prouvent les variantes :
- `R6-budget-avant-premiere-page` est rouge à la ligne 493 (second appel : budget épuisé entre deux pages). `R6-budget-temps-ignore`
  est rouge à la ligne 489 (budget déjà épuisé). Les deux moitiés du cas peuvent donc échouer chacune.
- `R1-cle-creation-seulement` et `R1-colonnes-creation-seulement` sont rouges sur « modification, … » : la partie « en modification »
  du cas peut échouer seule.
- `R5a-borne-en-fin` (N2b) : « expected [ '1', …, '6', …(4) ] to deeply equal [ '1', …, '6' ] » (10 requêtes au lieu de 6).

## Rejeu des défauts précédents sur le code de la reprise 2

Tous rouges, `manquants` vide : `anciens/resultats.jsonl` (52 lignes et 2 e2e) et `reprise-1/resultats.jsonl` (12 lignes). Tables
et raisons détaillées : sections « Construction » et « Reprise 1 » ci-dessus ; les sorties nouvelles sont sous
`defauts-reprise-2/anciens/` et `defauts-reprise-2/reprise-1/`.

## Non joué, et pourquoi

- Défaut 6 de la relecture 2 (documentation) : pas d'essai, texte corrigé dans la fiche.
- Information 8 (doublon comparé sur l'objet `source` rangé) : pas de changement en CF1a, renvoyée à CF1b.
- R-11 d, variante « sans `vi.mock` » : comme avant, ce n'est pas un défaut nommé.

# Reprise 3 (relecture adverse 3, 2026-10-20)

Code de la reprise : commit `ec0ea5d3` (branche `cf1a-build`), inchangé pendant les injections (la fiche change ensuite). Méthode :
`scripts/jouer2.py` (contrôle de types du défaut, `tsc -p tsconfig.node.json`, avant l'essai ; un défaut ne compte rouge que si ce
contrôle rend 0, si la commande échoue et si chaque essai attendu est rouge). Listes : `scripts/defauts-reprise-3.py` (12 défauts) et
`scripts/defauts-reprise-3-rejeu.py` (rejeu ciblé). Sorties sous `defauts-reprise-3/` : `<id>.txt`, `resultats.jsonl`,
`jouer-nouveaux.log` (finit par « arbre après rétablissement : propre ») ; rejeu sous `defauts-reprise-3/rejeu/` et
`jouer-rejeu.log`.

**Bilan des défauts de la reprise 3** : 12 passages, **12 rouges**, contrôle de types à 0 pour chacun, aucun essai attendu manquant.

## Défauts nommés de la reprise 3 (relecture 3, défauts 1 à 4)

| Essai | Défaut injecté | `tsc` | Rouge | Essais rouges | Raison (première assertion) | Sortie |
|---|---|---|---|---|---|---|
| R-5 b (pic, 40 pages, seuil 20 Mio) | corps des pages gardés jusqu'à la fin (chaînes à jour : `recordsOfPage(d, body, ctx.linked)`) | 0 | oui | R-5 b (pic) | pics 39,01 / 39,10 / 40,07 Mio ; « expected 40910134 to be less than 20971520 » | `defauts-reprise-3/R5b-corps-gardes.txt` |
| R-5 b (pic, variante) | octets reçus de chaque page gardés (`res.body`) | 0 | oui | R-5 b (pic) | pics 39,03 / 39,11 / 39,09 Mio ; « expected 40923257 to be less than 20971520 » | `defauts-reprise-3/R5b-octets-gardes.txt` |
| R-5 c et `recordsOfPage` | coupures de toutes les colonnes comptées, reliées ou non (forme de comptage de la reprise 2) | 0 | oui | R-5 c ; unitaire « seules celles des colonnes reliées comptées » | « colonne non reliée coupée : expected 1 to be +0 » ; unitaire « expected 4 to be 3 » | `defauts-reprise-3/K1-coupures-toutes-colonnes.txt` |
| R-3 (avertissement hors de l'empreinte) | avertissement de coupure dans l'empreinte d'application (comptage des colonnes reliées gardé) | 0 | oui | « avertissement de coupure hors de l'empreinte » | `PosError: Le fichier, les objets du projet ou la connexion ont changé depuis l'analyse` | `defauts-reprise-3/K2-avertissement-dans-empreinte.txt` |
| R-3 (W7) et R-5 c | forme exacte de la reprise 2 (`a46a5b12`) : toutes les colonnes comptées **et** avertissement dans l'empreinte | 0 | oui | W7 ; « avertissement hors de l'empreinte » ; R-5 c | W7 : `PosError … ont changé depuis l'analyse` (le défaut 2 de la relecture 3) ; R-5 c : « expected 1 to be +0 » | `defauts-reprise-3/K3-forme-a46a5b12.txt` |
| R-5 c (compte) | J1 : avertissement figé à « 1 valeur(s) » | 0 | oui | R-5 c | « expected [ Array(1) ] to deeply equal [ Array(1) ] » (l. 499 : « 1 valeur(s) » au lieu de « 2 ») | `defauts-reprise-3/J1-compte-coupures-fige.txt` |
| R-5 c (compte) | J4 : coupures de la dernière page seulement (`cut = page.cut`) | 0 | oui | R-5 c ; « avertissement hors de l'empreinte » | « deux cellules reliées coupées, une par page : expected 1 to be 2 » | `defauts-reprise-3/J4-coupures-non-cumulees.txt` |
| R-3 (une coupure signalée) | coupure non signalée pour une seule cellule (`cut > 1` ; défaut de la reprise 2, chaîne à jour) | 0 | oui | « avertissement hors de l'empreinte » | « une coupure signalée : expected [] to deeply equal [ Array(1) ] » | `defauts-reprise-3/R5-coupure-non-signalee.txt` |
| R-6 (budget, horloge d'essai) | I2 : contrôle de `budget.deadline` retiré | 0 | oui | budget de temps | « promise resolved … instead of rejecting » (l. 534) | `defauts-reprise-3/R6-budget-temps-ignore.txt` |
| R-6 (budget, horloge d'essai) | J2 : budget contrôlé après l'échange | 0 | oui | budget de temps | « aucune requête : expected [ { method: 'GET', … } ] to deeply equal [] » (l. 535) | `defauts-reprise-3/R6-budget-apres-echange.txt` |
| R-6 (budget, horloge d'essai ; variante) | budget contrôlé seulement avant la première page | 0 | oui | budget de temps | « promise resolved … instead of rejecting » à la l. 545 : la moitié « horloge d'essai » du cas échoue seule | `defauts-reprise-3/R6-budget-avant-premiere-page.txt` |
| R-3 (quota) | quota dans l'empreinte (chaîne à jour : ligne d'empreinte changée par la reprise 3) | 0 | oui | quota qui baisse ; nombre de pages changé ; avertissement hors de l'empreinte | `PosError … ont changé depuis l'analyse` | `defauts-reprise-3/R3-quota-empreinte.txt` |

Ce que prouvent ces passages :
- R-5 b : avec 40 pages, un défaut de mémoire donne 39 à 41 Mio au mieux, soit **2 fois au-dessus** du seuil ; le code livré reste à
  11,1 Mio au plus en mesure isolée et à 8,06 Mio au mieux de trois sous charge, soit **2,5 fois au-dessous** (voir la stabilité).
- K1 et K2 sont chacun rouges seuls : la règle « colonnes reliées seules » et la règle « avertissement hors de l'empreinte » ont
  chacune leur essai. K2 n'est observable que lorsque les données retenues ne changent pas et que le compte change : une valeur reliée
  de 10 000 caractères finissant par « … » devient plus longue et se coupe à la même forme (cas ajouté à R-3).
- J1 (le défaut 4 de la relecture 3, vert sur les 508 essais de la reprise 2) est rouge : le compte est essayé à deux, sur deux pages.
- R-6 : la variante est rouge à la l. 545, c'est-à-dire sur la moitié qui utilise l'horloge d'essai, sans délai réel.

## Témoins de la relecture 3 sur le code de la reprise 3

`relecture-3/temoins/sonde-relecture-r3.test.ts`, copié dans l'arbre le temps du passage puis retiré (`reprise-3-temoins-relecture-3.txt`) :
- **W7 vert** (colonne non reliée qui franchit la coupure → application acceptée). Il est repris tel quel dans R-3.
- **W8 rouge, voulu** : W8 attend « 2 valeur(s) » pour deux coupures de la colonne « Étiquettes », que ses champs ne relient pas. La
  reprise 3 ne compte plus les colonnes non reliées (voie préférée du défaut 2). La même forme (deux coupures, deux pages) est essayée
  dans R-5 c sur une colonne reliée, et J1 y est rouge.

## Stabilité sous charge (relecture 3, défaut 1)

Script `scripts/stabilite-reprise-3.sh`, sorties sous `stabilite-reprise-3/` (`journal.txt`, `tous-<i>.txt`, `rest-<i>.txt`).
Chaque passage : les 41 fichiers des connecteurs et des fuites d'accès, et en même temps un second Vitest sur
`connectors-rest.test.ts` (la charge du rouge « D-charge-1 » de la relecture 3).

| Passage | 41 fichiers | `connectors-rest.test.ts` en même temps | Pics R-5 b (Mio), meilleur |
|---|---|---|---|
| 1 | 511 sur 511, code 0 | 55 sur 55 | 7,85 ; 8,05 ; 3,72 → 3,72 |
| 2 | 511 sur 511, code 0 | 55 sur 55 | 7,94 ; 7,99 ; 8,06 → 7,94 |
| 3 | 511 sur 511, code 0 | 55 sur 55 | 11,02 ; 2,11 ; 2,09 → 2,09 |
| 4 | 511 sur 511, code 0 | 55 sur 55 | 2,12 ; 8,04 ; 8,07 → 2,12 |
| 5 | 511 sur 511, code 0 | 55 sur 55 | 10,96 ; 11,02 ; 8,06 → 8,06 |

Le passage 5 aurait été rouge avec l'ancien seuil (6 Mio) : le bruit sous charge reste au-dessus de 6 Mio pour les trois tours. Les
pics du cas joué dans les 41 fichiers ne sont pas imprimés par le rapporteur par défaut ; le cas y est vert dans les cinq passages.

# Relecture 4 (relecture adverse 4, 2026-10-23, « Verdict : approuvée »)

Code relu : `1e6f63f7` (reprise 3 `ec0ea5d3` plus des fusions de la coordination qui ne touchent pas aux connecteurs), dans la
copie `…/cf1a/sonde-r4`, retirée depuis. Méthode : `relecture-4/scripts/sonder4.py` (remplacement exact, `tsc -p tsconfig.node.json`,
essais visés, puis les 43 fichiers des connecteurs et des fuites d'accès si tout est vert ; `git diff --quiet HEAD` vrai après chaque
passage). Sorties : `relecture-4/defauts/<id>.txt`, `relecture-4/defauts/resultats.jsonl`, `relecture-4/defauts-journal.txt`.
Détail et constats : `relecture-4.md`, §2 et §3.

**Bilan** : 19 défauts (9 nommés rejoués, 10 inventés), `tsc` à 0 pour tous ; **17 rouges, N3 vert (M1), N4 vert (information I1)**.

| Id | Défaut | Résultat |
|---|---|---|
| R5b-corps-gardes | corps des pages gardés jusqu'à la fin | rouge, R-5 b (pic) : 40,03 / 39,09 / 40,09 Mio |
| R5b-octets-gardes | octets reçus (`res.body`) gardés jusqu'à la fin | rouge, R-5 b (pic) : 40,03 / 39,11 / 42,05 Mio |
| W7 | avertissement de coupure dans l'empreinte (filtre retiré) | rouge, R-3 « avertissement de coupure hors de l'empreinte » |
| K1 | coupures des colonnes non reliées comptées | rouge, unitaire et R-5 c |
| K3 | forme exacte de la reprise 2 | rouge, 3 cas (W7, R-3, R-5 c) |
| I2 | contrôle de `budget.deadline` retiré | rouge, R-6 budget |
| J2 | budget contrôlé après l'échange | rouge, R-6 budget |
| J1/W8 | avertissement figé à « 1 valeur(s) » | rouge, R-5 c |
| Q | quota restant dans l'empreinte | rouge, R-3 « quota restant qui baisse » |
| N1 | coupures comptées par ligne | rouge (unitaire : « expected 2 to be 3 ») |
| N2 | `readRest` passe toutes les colonnes comme reliées | rouge, R-5 c |
| **N3** | **avertissement de coupure à la première synchronisation seulement** (`if (cutWarning && first)`) | **vert : 55 sur 55, puis 588 sur 588 sur les 43 fichiers** (M1) ; rouge avec le témoin T1 (`relecture-4/defauts/N3-temoin-T1.txt`) |
| N4 | empreinte d'une source sans aucun avertissement | vert : sans conséquence aujourd'hui (I1, aucune correction demandée) |
| N5 | colonnes comptées décalées d'un rang | rouge (unitaire) |
| N6 | sécurité : adresse suivante non contrôlée si elle commence par l'adresse configurée | rouge, 4 cas R-4 b |
| N7 | sécurité : motif d'un refus qui reprend `www-authenticate` | rouge, R-8 « secret masqué » |
| N8 | `<` au lieu de `<=` (10 000 caractères tout juste coupés) | rouge, 3 cas |
| N9 | budget d'octets jamais décompté | rouge, R-5 b (50 pages) |
| N10 | coupures de la dernière page non ajoutées | rouge, R-5 c |

Témoins (`relecture-4/temoins/sonde-relecture-r4.test.ts`, jamais livré) : 3 sur 3 sur le code livré ; T1 rouge avec N3 ; T2 et T3
sont des constats sur REV-DR-11 (création par un compte qui ne voit pas tout le projet), sans attente imposée.

# Finitions (2026-10-23, d'après la relecture 4)

Code et essais : un seul fichier changé, `tests/integration/connectors-rest.test.ts` (aucun code de production). Copie d'essai :
`…/cf1a/sonde-fin`, recopie de `wt-cf1a` sans `.git`, dont `node_modules` est un dossier de liens vers celui du dépôt principal **sans
`.vite` ni `.vite-temp`** ; aucun Vitest n'est lancé dans `wt-cf1a`. Méthode : `finitions-scripts/sonder-fin.py` (copie de
`sonder4.py` ; rétablissement contrôlé par `diff -rq` de `src` et `tests` entre la copie et `wt-cf1a`). Sorties :
`finitions/defauts/<id>.txt` et `finitions/defauts/resultats.jsonl`.

**Ajouts** :
- M1 : cas « coupure signalée aussi à une seconde synchronisation (relecture 4, M1, témoin T1) » dans le bloc R-5 : synchronisation
  appliquée sans coupure (« Étiquettes » reliée à la description), puis cellule reliée de 12 000 caractères ; à l'analyse suivante,
  `first` faux, aucun problème, avertissement exact « Source : 1 valeur(s) … ».
- M2 : R-5 b (pic) s'arrête à la première mesure sous le seuil (`if (peak < 20 * MIB) break;`, forme
  `relecture-4/proposition/r5b-arret-premiere-mesure.diff`). Même assertion (la meilleure de trois est sous le seuil si et seulement si
  l'une l'est) ; un défaut reste mesuré trois fois.

| Id | Défaut | `tsc` | Résultat | Raison | Sortie |
|---|---|---|---|---|---|
| N3 | avertissement de coupure à la première synchronisation seulement | 0 | **rouge**, 1 cas sur 56 : « seconde synchronisation » | « expected [] to deeply equal [ Array(1) ] » | `finitions/defauts/N3-coupure-premiere-seulement.txt` |
| R5b-corps-gardes | corps des pages gardés (avec l'arrêt à la première mesure) | 0 | **rouge**, R-5 b (pic), 5 065 ms | pics 40,03 / 40,10 / 40,08 Mio ; « expected 41977830 to be less than 20971520 » | `finitions/defauts/R5b-corps-gardes.txt` |
| R5b-octets-gardes | octets reçus gardés (avec l'arrêt à la première mesure) | 0 | **rouge**, R-5 b (pic), 5 517 ms | pics 40,03 / 39,11 / 40,09 Mio ; « expected 41008769 to be less than 20971520 » | `finitions/defauts/R5b-octets-gardes.txt` |

Chaque passage est rétabli (`retabli: true`). Code sain, même copie : `connectors-rest.test.ts` 56 sur 56 ; R-5 b (pic) une seule
lecture, pic 7,95 Mio, 1 729 ms (`finitions/rest-sain.txt`) ; sous 12 boucles `node` sur 4 cœurs : 6,45 Mio, 11 227 ms, vert
(`finitions/r5b-sature-node12.txt` ; avant l'arrêt : 17,4 à 19,6 s sous 8 boucles, délai de 20 s dépassé sous 12 ; relecture 4,
M2).
