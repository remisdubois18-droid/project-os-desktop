# Sous-lot COORD — distribution du composant ODB

- **Branche** : `codex/corrections-odb-pack`
- **UC** : UC-06
- **État** : clos le 2026-12-05 (D-282) ; revue A/B favorable avant code produit
- **Responsable** : COORD, réalisation bornée confiée à DATA
- **Base** : coordination ODB `61316d05`
- **Mission** : distribuer et inspecter uniquement la passerelle Python Project OS,
  son manifeste et les deux sondes synthétiques de capacité du lecteur ODB.
- **Intégration locale** : Distribution bornée des quatre ressources ODB intégrés dans 88be8801 le 13 octobre 2026 ; qualification composée favorable, preuves/QUALIFICATION_COMPOSEE.json et revue-moment-c-qualification-composee.md (dossier corrections-project-os-2026-10-12). Chantier clos le 2026-12-05 (D-282, voir la note d'état ci-dessous) ; limites ONE/XLSB/Windows et ODB partiel maintenues.
- **Note d'état (2026-12-05, D-282)** : accord A/B du 13 octobre ; chantier **clos le 2026-12-05 (D-282)**, rien ne reste dans ses fichiers ; les restes de l'ensemble ODB (documents, conduite hors Debian 13, essais réels préparés) sont repris par ODB-FINALISATION (`docs/chantiers/ODB-FINALISATION.md`). La preuve réelle sur Debian 13 attend la question ouverte P1 du propriétaire ; rien n'est dit « répondu » pour ce volet.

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
par noms et schéma ; leurs empreintes sont livrées dans `42e185bf`. La source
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

13 octobre 2026 — Revue indépendante A/B favorable, verdict « aucun chevauchement
trouvé » sur l’attribution Q `4817b034` ; démarrage borné autorisé. La cession de
configuration/inspection depuis UC-01 est explicitée au registre par COORD.

13 octobre — Extension technique relue A/B : déclaration inspectOdbComponent
dans le compagnon check-package.d.mts, signature identique au script ; seul
septième chemin ajouté, aucun contrat public du produit modifié.

## Livraison locale

Ressources canoniques AUDIO `42e185bf` consommées sans modification (commit local
`fcae2f05`). L’attribution/figement des octets COORD `4e78b5c2` est également
consommée (`d1806676`) ; les fins de ligne de Python/JSON et les bases binaires ne
sont plus susceptibles d’être transformées par un checkout Windows. Le présent
commit ne modifie que les sept chemins attribués. Aucune dépendance installée,
aucun runtime ni corpus ajouté aux ressources, aucun fichier d’essai exempté.

Preuves dans `/workspace/corrections-project-os-2026-10-12/preuves/` :

| Preuve | Résultat |
|---|---|
| `odb-packaging-final-tests` | 53 tests réussis, aucun ignoré : ODB réel copié, garde globale, ressources Access réellement préparées et transcription |
| `odb-packaging-licenses` | réussi ; manifeste et empreintes canoniques vérifiés, distinction explicite entre nos ressources et runtimes installés séparément |
| `odb-packaging-final-scope` | contrôle statique COORD réussi, aucun chevauchement trouvé ; notes historiques de coordination conservées |
| `odb-packaging-types-final` | seul diagnostic hérité : handler `imports.odbStatus` absent de cette base, raccord en cours chez COORD ; aucun diagnostic du lot |

Le premier passage `odb-packaging-targeted` avait 49 réussites et 4 tests Access
ignorés faute de build/access ; après réutilisation du composant préparé et
vérifié, le passage final exécute les 53. Le premier typage a aussi révélé le
compagnon de déclaration manquant et un accès d’index dans le test ; tous deux
sont corrigés avec l’extension A/B explicite, sans suppression d’assertion.

Les tests négatifs couvrent inventaire inattendu (runtime, natif, cache,
sous-dossier vide), liens de fichiers/dossiers, FIFO, absence, tailles, UTF-8,
clés/identité du manifeste, contenu modifié, manifeste et source remplacés
ensemble, MIME invalide, fixture renommée. Le contrôle compare un composant
présent à l’identité canonique du dépôt ; il ne transforme pas sa présence en
preuve de runtime disponible. Voir `docs/formats/ODB_PACKAGING.md`.

Limites : paquet témoin et configuration effective testés, pas d’installateur
complet construit dans ce sous-lot ; construction/recette finale et typage sur
assemblage sous responsabilité COORD. Le test historique `formats-tiers.test.ts`
énumérant les sources extraResources est repris par COORD, hors attribution
PACK, sans retrait des exclusions. Revue indépendante du commit final requise.
