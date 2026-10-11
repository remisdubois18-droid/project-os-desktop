# 2. Espace de travail et sauvegarde

Cas d’usage : UC-02, UC-03. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `afef7f9`) |
|---|---|
| Espace local, réouverture automatique, changement d’espace — UC-02 | Vérifié sous Linux (e2e `tranche1.spec.ts`) |
| Espace ouvert sur un autre poste : reprise confirmée — UC-02 | Vérifié sous Linux (e2e `workspace-lock.spec.ts`) |
| Mise à jour d’un ancien espace avec sauvegarde de sécurité — UC-03 | Vérifié sous Linux (e2e `opening-progress.spec.ts`) |
| Sauvegarder, vérifier, restaurer à l’identique ou comme copie — UC-03 | Vérifié sous Linux (e2e `resilience.spec.ts`) |
| Nom de fichier réservé par Windows dans une sauvegarde | Refus expliqué sous Windows : **Windows non vérifié** |

## L’espace de travail

Un **espace** est un dossier de votre PC qui contient tous vos projets, méthodes, documents et l’historique. Il
fonctionne sans réseau.

- À chaque démarrage, l’application **rouvre le dernier espace utilisé**.
- **Changer d’espace** (pied du menu latéral) affiche les **Espaces récents** et permet d’ouvrir un autre dossier
  (**Chemin d’un espace existant**, puis **Ouvrir**). Un dossier qui ne contient pas d’espace est refusé avec un
  message. Avant de quitter l’espace, l’application consulte la **garde de sortie** : si l’écran ouvert a une saisie
  non enregistrée (par exemple un brouillon de méthode au Studio), une confirmation est demandée, et refuser laisse
  l’écran en place.
- Un espace s’utilise **par une seule personne à la fois**. S’il est resté ouvert sur un autre poste (par exemple
  après une coupure), l’application l’indique et vous demande de confirmer que l’autre poste ne l’utilise plus avant
  de le reprendre. La reprise est inscrite au journal. Un espace placé dans un dossier réseau est signalé, sans
  blocage.

![Espace ouvert sur un autre poste](images/ec24-reprise-verrou.webp)

- Quand une nouvelle version de l’application doit **mettre à jour** un espace ancien, elle crée d’abord une
  **sauvegarde de sécurité** en affichant la progression (fenêtre « Mise à jour de l’espace »). Vous pouvez **Annuler
  l’ouverture** : rien n’est modifié.

![Mise à jour d’un espace ancien](images/ec25-mise-a-jour-espace.webp)

## Sauvegarder

Menu **Sauvegarde et restauration**, **Créer une sauvegarde…**, choisissez l’emplacement (hors du dossier de
l’espace). L’application vérifie la sauvegarde aussitôt : « Sauvegarde créée et vérifiée ».

![Sauvegarde créée et vérifiée](images/a-01-sauvegarde.webp)

**Vérifier une sauvegarde…** contrôle un fichier existant (empreintes) sans rien restaurer. Un fichier qui n’est pas
une sauvegarde Project OS, tronqué ou altéré est refusé sans rien laisser. Les sauvegardes ne sont **jamais purgées**
automatiquement.

> **Contenu complet — fichier sensible, non chiffré** : la sauvegarde contient **toutes les données de l’espace, y
> compris celles des autres comptes** (historique, opérations de synchronisation, transcriptions) **et le journal
> des opérations du poste** (paramètres des appels, envois aux assistants, destinataires des courriels, appels
> d’extensions). Elle est écrite **en clair** : à remettre seulement à une personne ayant le droit de tout lire, et à
> conserver comme un actif sensible (emplacement protégé, disque chiffré). L’export JSON suit le même principe, sauf
> si l’option d’anonymisation est cochée (voir [Exporter](#exporter)). Les secrets d’accès (clés, jetons) n’y sont
> jamais : ils restent dans le coffre chiffré du poste, hors de l’espace.
>
> **Authenticité** : les empreintes vérifient que le fichier n’est ni tronqué ni altéré ; elles ne prouvent pas son
> origine — une sauvegarde peut être fabriquée de toutes pièces. Ne restaurez que des fichiers dont vous connaissez
> la provenance.

## Restaurer

Depuis l’accueil (nouvelle installation) ou le menu **Sauvegarde et restauration** : **Restaurer une sauvegarde…**,
**Parcourir…**, puis choisissez le **Dossier du nouvel espace** et le mode :

- **Comme copie** (proposé par défaut) : nouvel identifiant d’espace et nom distinct (par exemple « … (copie) ») ;
  l’historique est conservé et la restauration est inscrite au journal ;
- **À l’identique** : l’espace est restitué tel qu’il était.

![Restaurer une sauvegarde](images/a-02-restauration.webp)

**Ouvrir l’espace restauré** : projets, versions, relations et historique sont présents.

![Restauration comme copie tracée au journal](images/a-04-restauration-copie.webp)

## Exporter

Menu **Sauvegarde et restauration**, **Exporter les données (JSON)…** : fichier lisible reprenant tout l’espace
(méthodes, projets, objets, liens, propositions, historique et tables des modules) **ainsi que les journaux du
poste** (opérations de synchronisation, tests et exécutions des assistants, envois des connecteurs, appels
d’extensions — aucun secret de coffre n’y figure jamais). À ne pas confondre avec la sauvegarde `.posbackup`, qui
est toujours complète et sert à restaurer l’espace. Le fichier exporté n’est **pas chiffré** : conservez-le comme
un actif sensible.

- **Export complet** (par défaut) : contient les noms et identifiants de tous les comptes — comme la sauvegarde,
  à remettre seulement à une personne ayant le droit de tout lire.
- **« Anonymiser les données des autres comptes »** (recommandé pour transmettre l’export) : les noms et
  identifiants des autres comptes sont remplacés par des pseudonymes stables — « Personne 1 », « Personne 2 »…,
  le même libellé partout pour un même compte — y compris dans les transcriptions et les textes qui les citent.
  Votre nom reste (c’est vous qui exportez) ; le fichier le déclare lui-même (`anonymized: true`). Les noms de
  personnes qui ne sont pas des comptes de l’espace et n’apparaissent que dans des textes libres peuvent subsister.

L’export du journal en CSV est décrit au [chapitre 14](14-historique.md).
