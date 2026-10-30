# Format `.posprojet` — le fichier du projet

Statut : **v1, intégré (Linux), postes simulés** (chantier F1A-FICHIER-PROJET, tranche T1 de l'axe « Partage de projet » ; D-59, D-61). Jamais essayé sous Windows, sur un vrai dossier réseau, ni entre deux ordinateurs réels. Contrat : `src/core/contracts/project-file.ts` (constantes, schémas, familles de refus) ; fonctions pures : `src/core/domain/project-file.ts` ; fabrication, vérification et application : `src/backend/modules/projectfile/` ; méthodes : `projectfile.build`, `projectfile.inspect`, `projectfile.apply` (`src/core/contracts/api/projectfile.ts`).

Un fichier du projet contient **toutes les informations d'un projet** — éléments, liens, historique complet et son auteur, réunions et comptes rendus publiés, commentaires, étiquettes, tableau, budget, phases, références, lots d'import, la version de méthode — pour le reconstituer dans un autre espace individuel. Il ne contient **ni les documents, ni les pièces jointes, ni les enregistrements** : ils sont inventoriés et signalés (D-61 : « les documents ne voyagent pas »).

## Disposition

Texte UTF-8, **deux lignes** séparées par un seul `\n` (LF) : `<en-tête JSON>\n<corps JSON>`. Pas de BOM, pas de fin de ligne CRLF, extension `.posprojet`. L'en-tête se lit seul (la première ligne fait 64 Kio au plus) ; le corps est couvert par la longueur et le code de contrôle (SHA-256) que l'en-tête annonce. Ni compression, ni chiffrement en v1 : **le fichier est en clair** (voir « Sécurité »).

## En-tête (`strictObject`)

| Champ | Contenu |
|---|---|
| `format`, `formatVersion` | `project-os/project-file`, `1` |
| `createdAt`, `appVersion` | date ISO de fabrication, version du logiciel |
| `createdBy { id, name }` | profil de l'installation qui a fabriqué le fichier |
| `origin { workspaceId, workspaceName }` | espace d'origine |
| `project { id, name, code, status, methodKey, methodVersion }` | le projet (`code` vide si le projet n'en a pas) |
| `schema { migrations }` | identifiants des migrations appliquées à l'origine, dans l'ordre |
| `history { events, head }` | nombre d'événements repris et **tête d'historique** (`{ eventId, at }` du dernier, `null` sans événement), hors événements propres au poste |
| `counts { <table>: n }` | lignes reprises par table (toute table reprise, même vide) |
| `body { bytes, sha256 }` | longueur exacte du corps en octets, SHA-256 du corps |
| `relay` (facultatif) | emplacement de 4 Kio au plus **réservé à la tranche des relais (T3)**, jamais interprété par T1 |

Tout ce que l'en-tête affirme est **recoupé avec le corps** : l'en-tête n'est pas couvert par le code de contrôle.

## Corps (`strictObject`)

- `meta` : copie de `project`, `migrations`, `history` et `counts` de l'en-tête (recoupement) ;
- `method` : la définition de la version de méthode du projet (jugée par `validateMethodDefinition`, ≤ 10 Mio) ;
- `tables` : un élément par table reprise, **même vide**, dans l'ordre des clés étrangères : `{ name, columns, rows }`. Les colonnes sont **lues du schéma** de l'espace d'origine, jamais listées en dur dans le code (une colonne ajoutée par une migration future voyage sans changement) ; `events.seq` n'est pas écrit (numéro local). Valeurs : texte, nombre ou rien ; **jamais de booléen, d'objet ni de binaire** ; un entier au-delà de ±2^53 est refusé à la fabrication ;
- `files` : inventaire des fichiers désignés par les lignes (documents, pièces de réunion et de carte) : `{ table, rowId, itemRef, name, size, sha256, location, presentAtOrigin }`, `location` = `workspace` (dans l'espace) ou `shared` (Dossier des documents partagé), `presentAtOrigin` = `found`, `size-differs`, `missing`, `unreachable` ; relevé par existence et taille, sans lire le contenu ;
- `notCarried` : décomptes (nombres seulement) de ce qui n'est pas repris : `links` (liens vers d'autres projets), `connector_mail_*`, `meeting_minutes_drafts` (brouillons qui reprennent du texte parlé ou un résumé d'assistant), `station:<table>`, `unclassified:<table>`.

## Ce qui est repris, ce qui ne l'est pas

Repris : les tables de portée *projet* ou *lien* **déclarées par les modules** (`tableScopes`), à l'exception des exclusions de principe nommées (`PRINCIPLE_EXCLUSIONS` dans `projectfile/select.ts`) : extrémités de lien posées, partages d'enregistrements (équipe seulement), messagerie du projet, préférences d'interface. Jamais reprises : les tables propres au poste (`stationTables`), les événements d'un genre ou d'une action propre au poste (`sync.`, `backup.`, `security.`…), les colonnes propres au poste (`stationColumns`, remises à rien), les tables de portée espace (droits, méthodes autres que celle du projet, modèles de documents, extensions…). Une proposition d'origine enregistrement part **avec la mention neutre** à la place de sa citation, y compris dans les événements qui la recopient, même si la transcription a été purgée par la conservation. **Garde de complétude** : une table du schéma que ce code ne sait pas classer fait refuser la fabrication si elle peut porter des données d'un projet (colonne `project_id`, ou clé étrangère vers `projects`, `items` ou une table reprise).

## Bornes de départ (constantes uniques du contrat)

| Borne | Valeur |
|---|---|
| fichier | 64 Mio |
| en-tête (première ligne) ; emplacement `relay` | 64 Kio ; 4 Kio |
| tables ; colonnes par table | 64 ; 64 |
| lignes au total ; par table | 250 000 ; 150 000 |
| chaîne | 2 Mio (unités UTF-16) |
| identifiants de migration ; entrées d'inventaire | 2 000 ; 50 000 |

Un projet au-delà est **refusé à la fabrication**, avec la phrase qui dit la borne, jamais tronqué. **Mesure** (projet synthétique de 5 000 éléments et 60 000 événements) : 16,6 Mo, fabrication 0,9 s, aperçu 1,5 s, application 2,0 s, mémoire résidente +186 à +257 Mo ; à cette densité la borne de lignes correspond à ≈ 65 Mio, soit la borne de fichier.

## Ordre des contrôles d'un fichier reçu (`inspect`, puis `apply`)

Du moins cher au plus cher ; **rien n'est écrit** tant que tout n'est pas passé.

1. Source : fichier ordinaire, ouvert sans suivre de lien (`O_NOFOLLOW`), type et taille relevés sur le **même descripteur**, taille ≤ borne **avant** lecture, taille et date relevées avant et après la lecture (un fichier qui change est refusé) — `unreadable_source`, `too_big` ;
2. En-tête : première ligne ≤ 64 Kio, JSON, `format` puis `formatVersion` (`too_new` si supérieure), schéma strict — `not_project_file`, `too_new`, `truncated` ;
3. Corps : longueur exacte, puis SHA-256, **avant** toute analyse — `truncated`, `altered` ; analyse JSON, schéma strict et borné (clés `__proto__`, `constructor`, `prototype` refusées à toute profondeur, aucun caractère nul ni moitié isolée de paire UTF-16) — `hostile` ;
4. Recoupement de l'en-tête avec le corps — `altered` ;
5. Compatibilité : **mêmes migrations** que le receveur (sinon `schema_differs` avec la conduite à tenir de chaque côté), même ensemble de tables et de colonnes ; une table inconnue est `hostile` ;
6. Base de contrôle en mémoire dont le schéma est copié de celui du receveur : contraintes (`NOT NULL`, `CHECK`, `UNIQUE`, clés étrangères), colonnes JSON, forme des chemins de fichiers, **verdict de portée de chaque ligne** avec le projet du fichier pour seule vue (une ligne d'un autre projet, de portée espace ou « origine seule » est refusée) — `hostile` ;
7. Règles de ligne : identifiants en forme d'UUID ; chaque référence désigne une ligne du fichier ; chaque chemin de fichier est égal au chemin **dérivé** de ses identifiants et de son nom (jamais un chemin lu tel quel) ; `import_batches.stored_path` est vide ; événements : projet du fichier, aucune action ni genre du poste, `toProjectId` absent ou égal au projet, date au plus un jour après l'horloge du receveur — `hostile` ;
8. Comparaisons avec le receveur, en lecture : clés déjà prises chez le receveur (`hostile`), identifiants cités qui sont ceux d'un autre projet du receveur (`hostile`) ; **obstacles** (`blockers`, le fichier est valide) : `already_present` (avec la relation des historiques ; un projet présent peut être **mis à jour par `projectfile.take`** quand ce poste l'a donné ou rendu, jamais par `apply`), `update_unknown`, `changed_here`, `already_current`, `history_older`, `history_diverged`, `in_trash` (mise à jour d'un projet présent), `code_taken`, `method_conflict`, `method_unavailable`, `documents_folder_required` ; avertissements : éléments supprimés, fichiers non retrouvés, auteurs de même nom.

Aucun message ne recopie une valeur du fichier au-delà du nom du projet.

## Application (`apply`)

Après une revérification complète (le code de contrôle du corps doit être celui de l'aperçu), en **une transaction** : version de méthode jointe si absente (publiée, d'origine « importée », immuable) ; événements insérés avec leur identifiant, leur auteur, leur date, leur contenu, un **numéro local nouveau** dans l'ordre d'origine ; **un seul** événement `project_file` / `received` au nom du receveur (texte fixe dans `data.summary`, nombres et identifiants seulement) ; les autres lignes par `INSERT` simples (jamais `OR REPLACE`) avec `project_migrations.event_seq` remappé ; liens vers un modèle de document absent chez le receveur vidés et signalés ; auteurs inscrits parmi les personnes vues si absents (sans modifier une ligne existante) ; `PRAGMA foreign_key_check`. Aucune ligne existante n'est modifiée. Un projet déjà présent est **refusé** (jamais écrasé), avec la relation entre les deux historiques (`identical`, `file-newer`, `local-newer`, `diverged`).

## Compatibilité et évolution

Un champ ajouté plus tard est **facultatif** et nommé au contrat par la tranche qui l'ajoute ; un lecteur refuse un `formatVersion` supérieur au sien (`too_new` : « Mettez Project OS à jour ») ; tout changement non additif incrémente `formatVersion`. Les deux espaces doivent avoir **exactement les mêmes migrations** : sinon le refus dit quel côté mettre à jour. La version 2 ajouterait la compression et le chiffrement par une enveloppe, sans changer le contenu.

## Sécurité — limites écrites

- **Aucune authenticité** : toute personne qui peut écrire dans le dossier peut déposer un faux fichier bien formé ; les gardes sont la validation ligne à ligne, le refus de tout écrasement, l'absence d'effet sur les autres projets et le code de contrôle attendu, qui n'empêche que la **substitution entre l'aperçu et l'application**, pas l'application d'un faux fichier jamais inspecté.
- **Le fichier est en clair** : toute personne qui peut le lire lit tout le projet, **y compris les éléments supprimés et le texte des commentaires supprimés** (gardés dans `events.changes`). La fabrication exige `plain: true` et le crée en mode `0600`, dans un fichier temporaire voisin `<nom>.project-os-tmp` (un lecteur de dossier doit ignorer ces noms).
- Un nom de fichier qui est un programme est accepté comme donnée mais n'est jamais ouvert.

## Dossier partagé (F2-DEPOT-DOSSIER) — le format ne change pas

**`formatVersion` reste 1** : aucun champ de l'en-tête ni du corps n'est ajouté. F2 range et lit ces fichiers dans le dossier partagé.

- **Le dossier réservé** : `projets-partages`, à la **racine du Dossier des documents** de ce poste (constante `PROJECT_FILES_DIR`). Il est créé au premier dépôt, jamais un lien ni un fichier, jamais suivi s'il en est un. Il ne suit pas un changement de Dossier des documents (les fichiers restent dans l'ancien). `documents/folder.ts` le reconnaît, avec `modeles` et tout nom de dossier racine de forme identifiant (un document d'un autre poste).
- **Le nom de fichier du dépôt** : `AAAAMMJJ-<nom portable, 40 signes au plus>-<8 premiers signes du code de contrôle>.posprojet`. Deux enregistrements du même contenu le même jour portent le même nom : le second n'écrit rien (« déjà enregistré tel quel » après relecture entière et recoupement du corps) ; un fichier de même nom de contenu différent n'est jamais remplacé.
- **Lire pour lister** : la liste ne lit que **les 64 premiers Kio + 1** de chaque fichier (l'en-tête), jamais le corps ; elle ne suit aucun lien, ouvre en lecture non bloquante (un tube nommé ne gèle rien), n'examine que les noms portables de suffixe `.posprojet` (casse indifférente) et ignore les temporaires `.project-os-tmp` et les programmes. Bornes : 5 000 entrées examinées, 200 fichiers lus (les plus récents), 8 s au total.
- **L'état d'une entrée** (taille et en-tête seuls) : `ok` quand la taille du fichier vaut `longueur de l'en-tête + 1 + body.bytes` ; `incomplete` (copie en cours ou coupée, un octet de moins ou de plus compris) ; `too-big` au-delà de `fileBytes` ; `not-project-file` ; `too-new` (`formatVersion` plus grand) ; `unreadable` (droits). Les décomptes, l'auteur et le nom du projet de la liste viennent de l'en-tête, **non couvert par le code de contrôle** : indications recoupées à l'aperçu.
- **Le mode du fichier déposé** : 0640 (propriétaire en écriture, groupe en lecture), posé explicitement sur le descripteur avant publication hors Windows ; il dépend du système, de l'umask du poste, des ACL et du groupe de l'autre personne. `build` garde 0600.
- **La compatibilité par la liste des versions** : `schema.migrations` de l'en-tête est comparée à celles de ce poste **sans lire le corps** (`same`, `file-newer`, `here-newer`, `both`, fonction `migrationSides`, la même règle que l'ouverture). Deux logiciels aux versions égales mais aux colonnes différentes sont dits `same` par la liste et refusés à l'ouverture sans nommer de côté. Un fichier d'avant une migration ne s'applique pas après : il se refait.

## Relais d'un projet (F3-RELAIS-PROJET) — le format ne change pas

**`formatVersion` reste 1.** L'en-tête porte déjà un champ facultatif `relay` (offre) : `{ v: 1, kind: 'give' | 'return' | 'copy', relayId (UUID), from: { id, name }, to: { id?, name } | null, until: AAAA-MM-JJ | null, inReplyTo: UUID | null, headEventId, takeover }`. L'offre est **recoupée avec la tête d'historique** (`headEventId` doit être celle de l'en-tête) ; une offre illisible, hors bornes ou incohérente est ignorée (fichier ordinaire), jamais refusée, hormis les clés `__proto__` et un `relay` de plus de 4 Kio, qui font refuser le fichier entier. **L'offre n'est qu'une indication** : elle n'est pas couverte par le code de contrôle du corps, ne donne aucun droit et ne remplace aucune garde ; un nom d'expéditeur n'est pas authentifié.

- **Mise à jour d'un projet présent** (`projectfile.take`, `update.ts`) : jamais sans que (U3) une ligne de relais de ce poste porte un état commun, (U4) l'état d'ici — tête, nombre d'événements, empreinte des lignes **sur la forme collectée**, celle du don — soit cet état commun, (U5) le fichier soit strictement plus récent, (U6) chaque événement d'ici soit dans le fichier avec le même contenu. Les tables **en ajout seul** (déclencheurs lus de `sqlite_master`) ne reçoivent que des lignes nouvelles ; les autres reçoivent, modifient et retirent des lignes **de la projection seulement** ; une clé du fichier qui désigne une ligne d'un autre projet ou hors projection est `hostile`. Colonnes propres au poste, `event_seq` d'une ligne existante et citations neutralisées ne sont jamais écrites sur une ligne existante. Tout ou rien, une transaction.
- **Ce que l'offre ne donne pas** : ni authenticité, ni verrou, ni droit de lecture ; le fichier reste en clair.

## Exemple minimal (forme)

```
{"format":"project-os/project-file","formatVersion":1,"createdAt":"2026-10-29T10:00:00.000Z","createdBy":{"id":"…","name":"Paul"},"appVersion":"0.9.0","origin":{"workspaceId":"…","workspaceName":"Espace de Paul"},"project":{"id":"…","name":"Déménagement","code":"DEM","status":"active","methodKey":"builtin.simple","methodVersion":"1.6.0"},"schema":{"migrations":["core.0001_init","…"]},"history":{"events":1,"head":{"eventId":"…","at":"…"}},"counts":{"projects":1,"items":0,"events":1},"body":{"bytes":12345,"sha256":"<64 signes>"}}
{"meta":{…},"method":{…},"tables":[{"name":"projects","columns":["id","code","name","…"],"rows":[["…","DEM","Déménagement","…"]]},{"name":"items","columns":["…"],"rows":[]},{"name":"events","columns":["id","at","…"],"rows":[["…","…"]]}],"files":[],"notCarried":{}}
```

(Les points de suspension remplacent des valeurs ; un fichier réel porte toutes les tables reprises.)
