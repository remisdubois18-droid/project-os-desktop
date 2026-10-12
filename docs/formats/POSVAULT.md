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
{ "version": 1, "vault": { "kind": "app-vault", "path": "<chemin du .posvault>" }, "risk": { "acceptedAt": "<ISO 8601>" } }
```

- `vault` : déclaration du coffre applicatif (créé par l'application ou **déclaré/incorporé** depuis
  un fichier existant choisi par l'utilisateur — changer de coffre = retirer la déclaration puis en
  déclarer un autre ; le fichier déclaré n'est jamais copié ni déplacé).
- `risk` : acceptation explicite et tracée du risque « sans coffre chiffré » — présente, les secrets
  sont gardés non chiffrés dans `secrets.plaintext.json` (même dossier, mode 0o600) et les
  sauvegardes automatiques sont écrites en clair ; absente, tout poste sans coffre chiffré
  **utilisable** refuse les écritures de secrets et la sauvegarde automatique échoue
  (`details.vaultRequired`).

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

Mot de passe faux, falsification ou troncature : **une seule erreur normalisée POSENC** (« Mot de
passe incorrect ou fichier modifié/endommagé ») — pas d'oracle. Chaque opération relit le fichier
(dérivation scrypt) : les secrets sont rares et la lenteur du KDF est voulue ; rien du contenu n'est
gardé en mémoire hors du mot de passe. Écriture atomique (temporaire + renommage, mode 0o600).

## Temporisation anti-force-brute (CH-95)

Chaque échec de vérification du mot de passe (`vault.unlock` — seule entrée qui en vérifie un ;
`vault.declare` ne fait que lire l'en-tête, `vault.create` pose le mot de passe initial) impose une
**fenêtre d'attente croissante appliquée avant la tentative suivante** : 0,5 s, 1 s, 2 s, 4 s, 8 s,
16 s, puis 30 s plafond (doublement à chaque échec, `min(500·2ⁿ⁻¹, 30 000)` ms). Pendant la fenêtre,
la tentative est refusée **sans dérivation** — `VALIDATION` avec `details.retryAfterMs` (attente
restante pour l'interface), message annonçant le délai, jamais le nombre d'échecs : mot de passe juste
ou faux rendent la même erreur, aucun oracle. Le refus d'attente ne compte pas comme un échec (la
fenêtre n'est jamais prolongée par les tentatives refusées).

État **en mémoire de session seulement**, indexé par chemin de coffre : remis à zéro par un
déverrouillage réussi ; `vault.lock`, `vault.forget` puis nouvelle déclaration ne le purgent pas.
**Limite assumée** : il disparaît au redémarrage de l'application — un attaquant peut repartir à 0,5 s
en relançant le processus ; la vraie défense reste le coût scrypt de chaque essai (~100 ms mesuré,
constat CH-90-C-6) et un mot de passe robuste, car la copie du fichier attaquée hors-ligne échappe de
toute façon à la temporisation applicative. La fenêtre ralentit la rafale interactive (script ou
saisie nerveuse) sans gêner l'utilisateur qui attend simplement le délai affiché.

## Traçabilité

L'acceptation du risque et sa révocation vivent à deux endroits : `vault.json` (poste) et le journal
de l'espace (`security.vault.risk_accepted`, `security.vault.risk_revoked` — inscrits par l'appelant
`vault.acceptRisk`/`vault.revokeRisk` ; sans espace ouvert, au premier espace ouvert ensuite). Une
sauvegarde automatique produite en clair sous acceptation est relevée :
`security.vault.cleartext_backup`.
