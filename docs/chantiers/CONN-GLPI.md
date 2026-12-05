# CONN-GLPI — Note de faisabilité : GLPI en lecture avec le moteur des sources REST actuel

- Chantier CF-FINALISATION, tranche **T4**, étape 0 (consigne `docs/chantiers/CF-FINALISATION.md`, passage CH-309). Rédigée le
  2026-12-05 sur la branche `claude/cf-fin-t4` (partie de `8af52b1`). UC-39.
- **Repères.** [V] vérifié (code du dépôt ou documentation et code de GLPI) · [D] décision du propriétaire · [H] hypothèse ·
  [P] proposition · [O] point ouvert.

## Conclusion

**Non exprimable sans changer un contrat ni le moteur.** Les deux API de GLPI exigent, avant toute lecture, un échange
d'authentification dont le résultat (jeton de session ou jeton d'accès) doit être relu puis renvoyé ; le moteur actuel n'envoie
qu'un secret du coffre, tel quel, sur chaque requête. Comme la consigne le prévoit, **la tranche s'arrête ici** : aucun descripteur,
aucune entrée de catalogue, aucun serveur simulé ni essai n'est construit. Un chantier sur le moteur serait une décision du
propriétaire (voir « Voies possibles »).

## 1. Ce que demande GLPI [V]

Source : documentation et code de GLPI (dépôt `glpi-project/glpi`, branche de correctifs courante : `apirest.md`,
`src/Glpi/Api/APIRest.php`, `resources/api_doc.MD`), consultés le 2026-12-05.

**API dite « historique » (`apirest.php`, présente dans GLPI 9.x, 10.x et encore servie par les versions suivantes, aussi sous
`api.php/v1`).**

1. Ouverture de session : `GET apirest.php/initSession` avec `Authorization: user_token <clé d'accès distant>` (clé saisie dans les
   préférences de l'utilisateur) **ou** `Authorization: Basic <identifiant:mot de passe>`, plus un en-tête `App-Token` (jeton
   d'application, facultatif selon la configuration de l'API). Réponse : `{ "session_token": "…" }`.
2. Toute autre adresse exige l'en-tête `Session-Token: <jeton rendu à l'étape 1>` (glossaire de la documentation : « except
   initSession endpoint who provide this token, all others require this string »). Le code lit `user_token` dans `Authorization`
   seulement pour l'ouverture de session.
3. Fermeture : `GET apirest.php/killSession` (sinon la session expire selon le réglage du serveur).
4. Pagination : paramètre `range=<début>-<fin>` (par défaut `0-49`), réponse `206` partielle et en-tête
   `Content-Range: <début>-<fin>/<total>` ; la liste d'une ressource (`GET apirest.php/Ticket/`) est un tableau JSON à la racine.

**API dite « de haut niveau » (`api.php/v2`, GLPI 11 et suivants).** Authentification « entièrement par OAuth2 » : jeton obtenu
par `POST api.php/token` (octroi par mot de passe avec identifiant et secret de client, ou octroi par code d'autorisation, secret de
client exigé), puis `Authorization: Bearer <jeton d'accès>` valable une heure par défaut.

## 2. Ce que sait le moteur actuel [V]

- `src/core/connectors/descriptor.ts` : un descripteur est une **donnée** ; `auth` ∈ `bearer`, `basic`, `key-token` (`oauth2` refusé
  par le schéma, l. ~100-103) ; `tokenHeader` nomme l'en-tête qui porte le secret du coffre ; `headers` fixes interdits pour
  `Authorization`, `Cookie`, `Host`, `Proxy-*`. Aucune notion d'étape préalable, de valeur lue dans une réponse puis renvoyée, ni
  de requête autre que la lecture de la ressource.
- `src/backend/modules/connectors/remote.ts`, `headers()` (l. ~51-71) : le secret du coffre part tel quel, en `Bearer`, dans
  `tokenHeader`, en `Basic` avec l'identifiant, ou en « clé et jeton » composé par `key-token.ts`. Jamais `user_token <secret>`.
- `src/backend/modules/connectors/sources/rest.ts` : `readRest` et `probeRest` ne font que des `GET` de la ressource et de ses pages ;
  aucune requête d'ouverture ni de fermeture.
- `src/core/connectors/paging.ts` : cinq genres de pagination ; `offset-total` écrit un nombre seul dans le paramètre de décalage et
  lit le total dans le **corps** ; aucun ne compose `range=a-b` ni ne lit `Content-Range`.

## 3. Écarts, un par un

| # | Besoin de GLPI | Moteur actuel | Exprimable ? |
|---|---|---|---|
| E1 | Ouvrir une session (`initSession`), relire `session_token`, l'envoyer en `Session-Token` | Un seul secret du coffre, envoyé tel quel ; aucune valeur relue d'une réponse | **Non** (contrat du descripteur et échange de `remote.ts`) |
| E2 | `Authorization: user_token <clé>` à l'ouverture | `Bearer`, `Basic`, en-tête nommé ou « clé et jeton » ; `Authorization` interdit en en-tête fixe | **Non** (sauf `Basic` identifiant et mot de passe, que D-JT-4 écarte pour une source REST : le coffre y garde un jeton, pas un mot de passe) |
| E3 | `App-Token`, second secret propre à l'installation | Un en-tête fixe est une constante du descripteur, jamais un secret | **Non** pour une installation qui l'exige |
| E4 | Fermer la session (`killSession`) | Aucune requête hors lecture | **Non** (sans fermeture, la session reste ouverte jusqu'à son expiration) |
| E5 | Pagination `range=a-b`, total en `Content-Range` | Cinq genres, aucun ne convient | **En partie** : une seule page bornée (`range=0-999` fixe, `fullPageIsNotEnd`) contournerait, au plus 1 000 tickets [H] |
| E6 | API v2 : jeton OAuth2 (secret de client, octroi par mot de passe ou par code) | `oauth2` refusé par le schéma ; l'OAuth PKCE existant est propre à Microsoft 365 et ne porte pas de secret de client | **Non** |

**Contournements écartés.**
- Faire coller à l'utilisateur un `Session-Token` comme « jeton » (`tokenHeader: Session-Token`) : il faudrait l'obtenir hors de
  ProjectOS, il expire avec la session PHP, et la connexion tomberait sans explication ; c'est un faux connecteur. Écarté.
- `Basic` avec identifiant et mot de passe sur chaque requête : GLPI ne l'accepte qu'à l'ouverture de session (E1 reste), et D-JT-4
  ne garde pas de mot de passe pour une source REST. Écarté.

## 4. Licences

- **Aucune bibliothèque n'est ajoutée** par cette note ; le moteur n'en demanderait pas pour les voies A et B ci-dessous (échanges
  HTTP déjà faits par `remote.ts`).
- GLPI est distribué sous licence **GNU GPL** [H : version 3 ou ultérieure pour les versions récentes, non relue ici]. Il n'est qu'un **serveur appelé par HTTP** : aucun fichier,
  aucun extrait de son code n'entrerait dans le produit. Un serveur simulé d'essai devrait être écrit à partir de la documentation
  de l'API, sans recopier de code de GLPI.

## 5. Voies possibles (propositions, à trancher par le propriétaire) [P]

- **A. Étape d'ouverture de session dans le moteur** (la plus proche des installations sur site existantes, GLPI 9.x et 10.x) :
  1. contrat du descripteur : un bloc facultatif d'ouverture (chemin, forme de l'en-tête d'authentification `user_token`, pointeur du
     jeton rendu, en-tête où le renvoyer, chemin de fermeture), validé par le schéma, toujours **sous la même origine et le même
     chemin de base** que la ressource ;
  2. coffre : deux secrets (clé d'accès distant et jeton d'application facultatif), sur le modèle de « clé et jeton » (`key-token.ts`) ;
  3. échange (`remote.ts`, `sources/rest.ts`) : ouverture, lecture, fermeture même en cas d'échec, jeton de session jamais rangé
     ni affiché ni journalisé ;
  4. pagination : un genre `range-header` (`range=a-b`, total lu dans `Content-Range`).
  Touche le contrat `descriptor.ts` (noyau), `remote.ts`, `sources/rest.ts`, `paging.ts`, le formulaire des sources et leurs essais.
  Taille [H] : 0,8 à 1,4 unité de la fiche CF. Niveau de risque : secrets (niveau 3).
- **B. API v2 par OAuth2** (GLPI 11 et suivants seulement) : lever le refus `oauth2` du schéma et ajouter un octroi à secret de
  client ; demande au service informatique de déclarer un client OAuth dans GLPI. Taille [H] : 1,0 à 1,8. Écarte les
  installations antérieures à GLPI 11.
- **C. Import par fichier** (sans réseau) : un profil d'import pour l'export CSV d'une recherche de tickets de GLPI, dans le module
  des imports (`src/core/imports/profiles.ts`, **hors de la zone CF**, responsable à désigner). Aucun changement du moteur.
  Taille [H] : 0,2 à 0,4.
- **D. Pas de GLPI dans cette version** : l'entrée reste absente du catalogue ; réversible.

Recommandation de la session [P] : **C d'abord** (aucun secret, aucun contrat touché, utile tout de suite), puis **A** si une lecture
réseau est voulue, après avoir confirmé auprès du propriétaire la version de GLPI réellement installée (A pour 9.x et 10.x, B pour
11 et suivants).

## 6. Points ouverts [O]

- **O-G1** — Version de GLPI de l'installation du propriétaire (9.x, 10.x, 11) : décide entre A et B.
- **O-G2** — L'API REST et un jeton d'application (`App-Token`) y sont-ils activés ? (réglage de l'administrateur de GLPI).
- **O-G3** — Lancer un chantier sur le moteur (A ou B) : décision du propriétaire, puis passage au registre par la coordination.
- **O-G4** — Voie C : désignation d'un responsable dans le module des imports.

## 7. Vérifications faites

- Lecture de `descriptor.ts`, `paging.ts`, `remote.ts` (`headers`), `sources/rest.ts` sur `8af52b1`.
- Recherche de travaux existants : aucune occurrence de « glpi » dans `src/` ; aucune branche distante dont le nom contient
  « glpi » (`git ls-remote origin`, 602 références) ; aucun commit dont le message cite GLPI (`git log --all -i --grep=glpi`).
- Contrôle des chevauchements, mode statique, au début : « aucun chevauchement trouvé ».
- Aucun essai, aucune construction : rien n'a été construit (arrêt prévu par la consigne).
