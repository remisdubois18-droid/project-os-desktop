# 9. Réunions et enregistrements

Cas d’usage : UC-29 à UC-35. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `afef7f9`) |
|---|---|
| Préparer une réunion (ordre du jour, dossier) — UC-29 | Vérifié sous Linux (e2e `meetings.spec.ts`) |
| Tenir la réunion : participants, notes, pièces jointes — UC-30 | Vérifié sous Linux, sans audio (e2e `meetings.spec.ts`) |
| Accord d’enregistrement, notice, import d’un fichier audio — UC-30 | Intégré sous Linux (`STATUS.md` : « vérifié (Linux) sans audio ; enregistrement … intégrés ») ; e2e `recordings.spec.ts` avec un fichier audio fabriqué pour le test |
| Capture du micro dans l’écran de la réunion — UC-30 | **Simulé seulement** : testé avec une source audio simulée ; micro réel et Windows non vérifiés (`STATUS.md` : « enregistrement et capture du micro intégrés (Linux, source audio simulée ; micro réel et Windows non vérifiés) ») |
| Transcription par un moteur externe — UC-31 | **Simulé seulement** (serveur simulé ; jamais activée dans le parcours à l’écran) |
| Transcription locale — UC-31 | **Conçu, non disponible** (moteur non inclus) |
| Compte rendu par type de réunion — UC-32 | Vérifié sous Linux (rédaction manuelle) |
| Examiner les propositions — UC-33, UC-34 | Vérifié sous Linux (e2e `meetings.spec.ts`, `proposals.spec.ts`) |
| Retrouver les éléments validés dans le projet — UC-35 | Vérifié sous Linux |
| Gains rapides du lot U1 (ergonomie) | `STATUS.md`, paragraphe sur l’ergonomie : « Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`, `ux-droits-sans-trace.spec.ts`, essais unitaires de U) » ; **Windows non vérifié** |
| Réunion en trois zones nommées « avant / pendant / après » (lot UI) | Intégré à l’assemblage local (branche `devin/ui-tranche-d`, tranche C du lot UI) ; vérifié par les tests automatisés du lot (essai unitaire `ux-reunion-avant-pendant-apres.test.ts`, zones retrouvées à l’écran par `ux-mon-travail-liste.spec.ts`) ; état non encore recopié dans STATUS.md ; **Windows non vérifié par la recette humaine** |

Tout ce chapitre, hors transcription par un moteur externe, fonctionne **sans IA et sans réseau**.

L’entrée **Réunions** du menu latéral liste aussi, hors d’un projet, les réunions de tous les projets actifs que
votre compte peut lire, et ouvre la réunion choisie dans son projet (voir le [chapitre 1](01-installer-demarrer.md)).

![Réunions de tous les projets](images/s-01-reunions-globales.webp)

## L’écran d’une réunion : trois zones

L’écran d’une réunion range ses onglets sous **trois zones nommées**, dans l’ordre du déroulement :

- **Avant — préparation** : ordre du jour, dossier ;
- **Pendant — notes** : la tenue (participants, notes, pièces jointes, propositions) ;
- **Après — compte rendu et suites** : propositions à examiner et compte rendu.

L’en-tête de la réunion résume l’essentiel sans ouvrir une zone : type, date, état, nombre de participants, marque
« compte rendu publié », lecture seule éventuelle. Passer d’une zone à l’autre reste votre choix — aucune transition
n’est forcée ; les noms des onglets eux-mêmes sont inchangés.

![Réunion en trois zones : avant, pendant, après](images/ui-d-04-reunion-zones.webp)

## Préparer une réunion

1. Ouvrez le projet, onglet **Réunions**, puis **Planifier une réunion**.
2. Donnez un **Objet** (par exemple « Comité de suivi ») ; la **Date de la réunion** est proposée à aujourd’hui.
   **Planifier** : la réunion reçoit une référence (R-1).
3. L’application propose des éléments réels du projet : actions ouvertes, en retard ou à échéance proche, décisions à
   instruire, suites de la réunion précédente. Le bouton **Ajouter à l’ordre du jour**, en face d’un élément (par exemple A-1), le reprend.
4. Ajoutez vos propres points avec **Nouveau point** puis **Ajouter le point** ; réordonnez-les avec les boutons
   **↑** et **↓**.

![Ordre du jour préparé](images/c01-preparation.webp)

## Tenir la réunion

Onglet **Tenue** de la réunion :

- **Participants** : **Nom du participant**, puis **Ajouter le participant** ; la **Présence** (présent, excusé,
  absent) se règle à l’ajout ou ensuite.
- **Notes** : une zone par point, puis **Enregistrer les notes**. Tant que ce n’est pas fait, « Modifications non
  enregistrées » s’affiche. Cochez **Point incertain** si un point reste à confirmer. Les **Notes générales** ont leur
  propre bouton.
- **Pièces jointes** : indiquez le **Chemin du fichier à joindre**, puis **Joindre**. Le fichier est copié dans
  l’espace. Un fichier introuvable est signalé (« Fichier introuvable ou illisible. »).
- Si l’application se ferme avant l’enregistrement d’une saisie, elle la retrouve au retour : « Saisie non enregistrée
  retrouvée », bouton **Reprendre la saisie**.

## Proposer des actions et des décisions

Sur un point, **Proposer une action ou une décision** ouvre un dialogue : nature (action ou décision), **Intitulé**,
**Responsable**, **Échéance**. L’**Extrait source** reprend la note du point. Si l’intitulé ressemble à un élément
existant, une alerte de doublon s’affiche (sans bloquer). **Enregistrer la proposition**.

![Dialogue de proposition](images/c02-proposition.webp)

**Rien n’entre dans le projet à ce stade** : l’onglet de la réunion affiche « Propositions (2 en attente) » et la liste
des actions du projet est inchangée.

## Rédiger et publier le compte rendu

Onglet **Compte rendu**, **Générer le brouillon**. Les sections dépendent du type de réunion ; par exemple :
« Participants », « Faits et échanges », « Décisions et actions validées », « Propositions en attente », « Points
incertains ». Corrigez le texte, **Enregistrer les corrections**.

![Brouillon du compte rendu](images/c03-compte-rendu-brouillon.webp)

**Publier la version 1** fige le compte rendu. Une correction ultérieure crée une version 2 avec un **Motif de la
correction** ; la version 1 reste intacte. L’application indique quelles sections changeront avant la publication.

![Compte rendu publié et figé](images/c05-compte-rendu-publie.webp)

## Examiner les propositions

Onglet **Propositions** de la réunion. Chaque carte montre l’extrait source et le point d’origine. Pour chaque
proposition :

- **Accepter** : l’élément est créé dans le projet (par exemple A-2) ;
- **Modifier puis accepter** : corrigez (échéance, responsable…), puis **Accepter avec ces modifications** ;
- **Rejeter** : un **Motif du rejet** est obligatoire, puis **Confirmer le rejet**.

Les doublons possibles entre propositions sont signalés ; accepter demande alors une confirmation (« J’ai vérifié :
accepter »).

![Propositions examinées](images/c04-examen.webp)

L’élément accepté apparaît sous **la même référence** dans les onglets Actions, Kanban, Planning et Calendrier ; sa
fiche indique « validée par … » et « modifiée avant validation ». L’onglet **Propositions** du projet regroupe aussi
les propositions venant d’autres sources (assistants, extensions) ; une proposition devenue périmée (objet modifié
depuis) ne peut plus être acceptée, seulement rejetée.

## Réunion suivante et statuts

Une nouvelle réunion rappelle la **réunion précédente** et suggère ses suites (par exemple A-2).

![Réunion suivante](images/c06-reunion-suivante.webp)

Une fois le compte rendu publié, l’écran de la réunion propose **Marquer la réunion comme tenue** ; si la méthode
exige un commentaire, refuse le passage (les raisons sont alors affichées) ou propose plusieurs états terminés, il
propose à la place **Changer le statut dans « Fiche et statut »**. Le bouton **Fiche et
statut** fait passer la réunion à **Tenue** (l’ordre du jour est alors figé) ou **Annulée** (lecture seule).

![Réunion annulée en lecture seule](images/c08-reunion-annulee.webp)

## Enregistrer une réunion (facultatif)

L’enregistrement n’est jamais fait par défaut. Il exige, pour chaque réunion, un **accord d’enregistrement** tracé.

### Régler la conservation et la notice

Section **Enregistrements** du menu latéral :

- **Conservation** : l’en-tête de la page l’indique, aucune durée de conservation n’est réglée par défaut (rien n’est
  supprimé). Le responsable de
  l’espace peut fixer une **Durée (jours) — vide : aucune règle** séparément pour l’audio et pour la transcription, avec une **Justification
  (finalité)** obligatoire. **Aperçu de ce qui serait supprimé** montre l’effet avant tout.
- **Notice aux participants** : rédigée par vous (**Finalité**, **Responsable**, **Destinataires**, **À qui
  s’adresser**), puis **Enregistrer la notice**. L’application ne fournit aucun texte juridique.

### Donner l’accord et importer un fichier audio

Choisissez le **Projet** et la **Réunion**. Cochez « Les participants ont reçu l’information ci-dessus », puis
**Accorder l’enregistrement**. Vous pouvez alors **Importer un fichier audio…** existant.

![Notice, accord et audio importé](images/m04-enregistrement.webp)

**Retirer l’accord** est toujours possible ; l’historique des accords est conservé.

### Capturer le micro — simulé seulement

Dans l’écran de la réunion, le panneau **Enregistrement** propose **Démarrer l’enregistrement** seulement si un accord
est en vigueur. Pendant la capture, « ● Enregistrement en cours » s’affiche, avec **Pause**, **Reprendre** et
**Arrêter et conserver**. Un retrait d’accord arrête la capture.

![Capture en cours (source audio simulée)](images/m05-capture.webp)

> Ce parcours n’est prouvé qu’avec une **source audio simulée** par le navigateur intégré. Le micro réel et Windows ne
> sont pas vérifiés (recette `VERIFICATION_WINDOWS.md`, étapes H6).

### Transcription — non disponible en pratique

La section **Fournisseurs** affiche la transcription locale comme « conçu » (non disponible) et la transcription
externe comme « testé sur serveur simulé ». Dans le parcours testé, le moteur externe n’est jamais activé et aucun
audio n’est envoyé. Ne comptez pas sur la transcription dans cette version.
