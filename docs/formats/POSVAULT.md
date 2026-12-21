# POSVAULT — coffre applicatif des secrets du poste (v1)

> Chantier CH-87 (SEC-01, décision propriétaire : « un coffre chiffré pour chaque système
> d'exploitation »). Implémentation : `src/backend/app/vault.ts` (`AppVaultSecretStore`,
> `VaultManager`) ; enveloppe POSENC `kind: 'vault'` (`docs/formats/POSENC.md`,
> `src/backend/modules/backup/crypto.ts`).

Un fichier `.posvault` est le **coffre des secrets du poste** quand le trousseau du système
(`safeStorage`) manque ou que l'utilisateur choisit un coffre applicatif : il tient les clés des
fournisseurs, des connecteurs, de l'hébergement et les clés `backup/auto-*` des sauvegardes
automatiques. Il vit **hors de tout espace** (dans les réglages du poste ou à l'emplacement choisi),
n'est jamais synchronisé, exporté ni embarqué dans une sauvegarde de l'espace.

## Choix du poste (`vault.json`, réglages, mode 0o600)

```json
{ "version": 1, "vault": { "kind": "app-vault", "path": "<chemin du .posvault>" } }
```

- `vault` : déclaration du coffre applicatif (créé par l'application ou **déclaré/incorporé** depuis
  un fichier existant choisi par l'utilisateur — changer de coffre = retirer la déclaration puis en
  déclarer un autre ; le fichier déclaré n'est jamais copié ni déplacé).
- Aucun mode « sans coffre » (D-325, constat SEC-05 de l'audit du 2026-12-11) : un poste sans coffre
  chiffré **utilisable** refuse les écritures de secrets et la sauvegarde automatique échoue
  (`details.vaultRequired`) ; aucun secret ni aucune sauvegarde n'est jamais écrit en clair. Un champ
  `risk` laissé par une version antérieure est ignoré (jamais relu), et un ancien fichier
  `secrets.plaintext.json` n'est jamais relu.

## Contenu

Enveloppe POSENC v1 complète (même format que les sauvegardes : en-tête JSON en clair `kind:
'vault'`, scrypt + AES-256-GCM par blocs authentifiés — aucun `keyId` : la clé vient du mot de
passe). Le contenu déchiffré est un document JSON :

```json
{ "version": 1, "secrets": { "providers/openai": "<valeur>", "backup/auto-<id>": "<clé base64>" } }
```

- Clés : même règle que le coffre du système (`<module>/<nom>`, bornes `assertSecretKey`).
- Bornes : contenu ≤ 4 Mio, ≤ 5000 secrets — un coffre tient des secrets, pas des mégaoctets.
- Toute entorse (forme, bornes, valeur non texte) : le fichier n'est **jamais lu comme vide ni
  réécrit** — erreur explicite, rien n'est perdu.

## États et erreurs

- **absent** → `vault.status: 'none'` (aucun coffre déclaré) ;
- **verrouillé** → `app-vault-locked` : déclaré, mot de passe pas encore fourni — chaque opération de
  secret rend `VALIDATION` avec `details.vaultLocked` ; l'interface invite à déverrouiller puis
  rejoue l'appel (déverrouillage paresseux, jamais de repli en clair) ;
- **déverrouillé** → `app-vault-unlocked` : le mot de passe vit en mémoire seule (jamais sur disque,
  dans les réglages, les journaux ni l'espace) ; `vault.lock` ou l'arrêt de l'application le retire.

Mot de passe (audit du 21/12/2026, SAP-05) : un **nouveau** mot de passe (`vault.create`, `vault.changePassword`) suit
la règle de l'espace — 12 caractères au moins, mots de passe courants refusés (`secretPasswordProblem`). Un coffre créé
avant avec 8 caractères s'ouvre toujours ; déverrouillé, `vault.status` rend `weakPassword: true` et l'écran propose d'en
changer. `vault.changePassword` vérifie l'actuel comme un déverrouillage (même temporisation), relit le contenu du
fichier et le réécrit d'un bloc sous le nouveau mot de passe (écriture durable) ; les secrets ne changent pas, l'événement
`security.vault.password_changed` est inscrit au journal de l'espace ouvert.

Mot de passe faux, falsification ou troncature : **une seule erreur normalisée POSENC** (« Mot de
passe incorrect ou fichier modifié/endommagé ») — pas d'oracle. Depuis `641c5bed` (décision 4C, scrypt
N = 2^17 : environ 1 s par dérivation sous Electron), le **contenu déchiffré est gardé en mémoire tant que le
coffre est déverrouillé**, avec l'**empreinte SHA-256 des octets du fichier** dont il vient (`919f0ac9`). Chaque
accès (`get`, `set`, `delete`, `keys`) relit le fichier en entier, sans dérivation, et compare son empreinte ; les
métadonnées (appareil, nœud, taille, date) ne servent jamais à valider le contenu gardé. Un fichier réécrit ailleurs,
altéré sur place ou remplacé est donc relu (dérivation), seule l'écriture redérive sinon, `vault.lock` oublie mot de
passe et contenu. Un vidage de la mémoire du processus déverrouillé révèle donc les secrets, comme il révélait déjà le
mot de passe. Écriture atomique et durable (temporaire + `fsync` + renommage, mode 0o600).

- **Pourquoi l'empreinte et non les métadonnées.** Constaté sur le poste Windows hébergé (windows-2022, 2026-10-15) :
  `set` sur un coffre altéré sur place ne levait aucune erreur (essai « fuzz POSVAULT (e) ») ; d'après le code, il
  réécrivait alors le coffre à partir du contenu gardé.
  Mécanisme **probable, établi par élimination, non mesuré sous Windows** : appareil, nœud et taille sont constants
  pour une altération sur place, seule la date de modification pouvait coïncider — date NTFS au pas d'horloge, quand
  l'altération suit l'écriture de quelques millisecondes. Reproduit sous Linux en figeant la date (`utimesSync`).
- **Coût** : proportionnel à la taille du fichier (lecture complète, SHA-256, une allocation de cette taille par
  accès). Mesuré sous Linux (Node 22, tmpfs, 2026-10-16) : environ 0,04 ms par `get` pour un coffre de quelques Kio,
  5 ms pour 1 Mio, 19 ms pour 3,9 Mo (près de la borne) — contre environ 1 s par dérivation. Non mesuré sous Windows ni
  sur un dossier réseau, où chaque accès devient une ouverture et une lecture distantes.
- **Limites connues** (point ouvert, non corrigé) : (1) au déverrouillage, l'empreinte vient d'une lecture **distincte**
  de celle que la couche POSENC déchiffre ; un remplacement « ABA » pendant la dérivation (autre coffre valide sous le
  même mot de passe, puis retour octet pour octet au fichier d'origine avant la seconde empreinte) ferait garder le
  contenu de l'autre coffre sous l'empreinte du premier. Le scénario suppose un accès en écriture au fichier ; la
  validation par métadonnées d'avant `919f0ac9` avait la même fenêtre. Fermeture possible : déchiffrer le tampon dont
  l'empreinte a été prise. (2) Sous Windows, un processus qui tient le fichier sans partage en lecture (agent de
  sauvegarde, client de synchronisation) fait échouer l'accès au lieu de servir le contenu gardé — hypothèse tirée du
  code, non essayée sous Windows.

## Temporisation anti-force-brute (CH-95)

Chaque échec de vérification du mot de passe (`vault.unlock` — seule entrée qui en vérifie un ;
`vault.declare` ne fait que lire l'en-tête, `vault.create` pose le mot de passe initial ; `backup.inspect` et
`backup.restore` refusent un coffre avant toute dérivation, quel que soit le mot de passe, depuis la revue
indépendante du 2026-10-15) impose une
**fenêtre d'attente croissante appliquée avant la tentative suivante** : 0,5 s, 1 s, 2 s, 4 s, 8 s,
16 s, puis 30 s plafond (doublement à chaque échec, `min(500·2ⁿ⁻¹, 30 000)` ms), comptée **depuis l'échec**
(`641c5bed` : la dérivation dure plus que la première fenêtre). Pendant la fenêtre,
la tentative est refusée **sans dérivation** — `VALIDATION` avec `details.retryAfterMs` (attente
restante pour l'interface), message annonçant le délai, jamais le nombre d'échecs : mot de passe juste
ou faux rendent la même erreur, aucun oracle. Le refus d'attente ne compte pas comme un échec (la
fenêtre n'est jamais prolongée par les tentatives refusées).

État **en mémoire de session seulement**, indexé par chemin de coffre : remis à zéro par un
déverrouillage réussi ; `vault.lock`, `vault.forget` puis nouvelle déclaration ne le purgent pas.
**Limite assumée** : il disparaît au redémarrage de l'application — un attaquant peut repartir à 0,5 s
en relançant le processus ; la vraie défense reste le coût scrypt de chaque essai (N = 2^17 : environ 0,5 s
sous Node, 1 s sous Electron, mesuré le 2026-10-15 ; ~100 ms en N = 2^15, constat CH-90-C-6 ; un coffre écrit avant 4C garde
N = 2^15 jusqu'à sa prochaine écriture : aucun rechiffrement au déverrouillage) et un mot de passe
robuste, car la copie du fichier attaquée hors-ligne échappe de
toute façon à la temporisation applicative. La fenêtre ralentit la rafale interactive (script ou
saisie nerveuse) sans gêner l'utilisateur qui attend simplement le délai affiché.

## Migration guidée `secrets.json` → coffre applicatif (CH-101)

Le magasin historique `secrets.json` (coffre du système `safeStorage`, ou repli fichier quand le
trousseau est absent/dégradé — `basic_text` déchiffre encore) n'est **jamais migré
automatiquement** : la bascule est proposée puis exécutée seulement sur consentement.

- **Proposition** : `vault.status` rend `legacyKeys` — nombre d'entrées encore gardées dans
  `secrets.json` (-1 : fichier illisible). Dès qu'un coffre applicatif est **déverrouillé** (créé,
  ou déclaré puis `vault.unlock`), l'interface affiche l'invitation ; la refuser (« Plus tard »)
  laisse le fichier intact et l'invitation reparaît à la prochaine lecture.
- **Bascule** (`vault.migrateSecrets`, poste, jamais captée) : pour chaque entrée — lecture
  déchiffrée (`FileSecretStore.readForMigration`, qui contourne la seule déclaration
  d'indisponibilité du chiffrement ; une entrée indéchiffrable — autre poste, autre session —
  échoue seule), écriture dans le coffre, **relecture et comparaison**, puis retrait du fichier
  (réécriture atomique). Les clés sont gardées telles quelles.
- **Sécurité** : avant la première suppression, le fichier d'origine est copié à côté sous
  `secrets.json.migrated-<horodatage>.bak` (mode 0o600) — filet de récupération manuelle, jamais
  relu par l'application.
- **Échec partiel** : `INTERNAL` avec `details.migratedKeys` (basculées, restent dans le coffre),
  `remainingKeys` et `failedKeys` **masquées** (`module/pr***`), `backupFile` ; l'invitation reste
  affichée tant que `legacyKeys > 0`. Coffre verrouillé → `details.vaultLocked` ; non déclaré →
  `VALIDATION` ; fichier du coffre disparu → `NOT_FOUND`, rien retiré.
- **Journal** : `security.vault.secrets_migrated` (ou `…_partial`) — compteurs et clés masquées
  seulement, jamais de valeur ni de clé complète ; sans espace ouvert, inscrite au premier espace
  ouvert ensuite (comme les autres événements du coffre).

## Traçabilité

Les méthodes `vault.acceptRisk` et `vault.revokeRisk`, et les événements `security.vault.risk_accepted`,
`security.vault.risk_revoked` et `security.vault.cleartext_backup`, sont retirés avec le mode « sans
coffre » (D-325).
