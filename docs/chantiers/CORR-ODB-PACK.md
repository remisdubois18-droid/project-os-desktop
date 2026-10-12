# Sous-lot COORD — distribution du composant ODB

- **Branche** : `codex/corrections-odb-pack`
- **UC** : UC-06
- **État** : prévu ; proposition A/B avant code produit
- **Responsable** : COORD, réalisation bornée confiée à DATA
- **Base** : coordination ODB `61316d05`
- **Mission** : distribuer et inspecter uniquement la passerelle Python Project OS,
  son manifeste et les deux sondes synthétiques de capacité du lecteur ODB.

## Fichiers attribués (seuls modifiables)

- `electron-builder.yml`
- `scripts/check-package.mjs`
- `scripts/check-package.d.mts`
- `scripts/check-licenses.mjs`
- `tests/unit/package-odb.test.ts`
- `docs/formats/ODB_PACKAGING.md`
- `docs/chantiers/CORR-ODB-PACK.md`

## Découpage et contrat

Le lecteur ODB (AUDIO) conserve `scripts/odb/**`, `resources/odb/**`, ses fixtures,
ses tests et son document de format. Ses quatre ressources finales sont figées
par noms et schéma ; leurs empreintes finales attendent sa livraison. La source
Python reste `scripts/odb/project_os_odb.py` en développement ; manifeste et
sondes sont sous `resources/odb`. Dans l’application empaquetée, tout est placé
sous `resourcesPath/odb` : `component.json`, `project_os_odb.py`,
`probes/hsqldb.odb`, `probes/firebird.odb`.

Manifest strict : protocole 1, profil `debian13-amd64-base25.2-v1`, SHA-256 de la
passerelle, deux SHA-256 de sondes HSQLDB/Firebird. Aucun runtime LibreOffice,
UNO, Java, JAR, natif, cache ou générateur d’essai n’est livré. Aucune dépendance
installée par ce sous-lot. Les sondes produit sont distinctes du corpus tests ;
le contrôle global des empreintes de `tests/` reste actif sans exception ODB.

L’inspection compare tailles, types ordinaires, inventaire fermé, manifeste,
empreintes et type MIME des sondes à l’identité des ressources produit du dépôt.
Un composant facultatif absent ne prétend jamais fournir un runtime ; la capacité
réelle reste vérifiée par le lecteur et ses probes sous confinement obligatoire.
Les avis de licences distinguent notre source et les runtimes installés séparément.

## Validation prévue

Tests de configuration et d’inspection d’un composant réellement copié dans un
paquet témoin, mutations négatives (absence, ajout, substitution, lien, taille,
manifeste/empreinte, MIME, fixture déguisée), contrôle des anciennes ressources
Access/STT et garde globale des empreintes. Puis licences, typage pertinent et
revue indépendante avant livraison. Aucune publication ni recette Windows ODB
revendiquée.

## Journal

13 octobre 2026 — Sous-lot annoncé par COORD, clone distinct créé ; accord AUDIO
sur noms/chemins/schéma reçu. Proposition A/B soumise avant tout changement
d’empaquetage. Registre et levée de chevauchements sous responsabilité COORD.

13 octobre — Extension technique relue A/B : déclaration inspectOdbComponent
dans le compagnon check-package.d.mts, signature identique au script ; seul
septième chemin ajouté, aucun contrat public du produit modifié.
