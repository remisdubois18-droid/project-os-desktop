# Protocole physique — recette du comité « Tablettes » sur un poste Windows (mandat D-288, L2bis-R partie poste seul)

Tranche tablettes-e2e (vague 11, CH-391). Ce protocole décrit le **même parcours** que l'essai automatique
`tests/e2e/mandat-l2bis-tablettes.spec.ts`, joué cette fois par une personne sur un vrai poste Windows, avec un vrai second écran,
un vrai PowerPoint pour fabriquer le fichier reçu et le vrai relais de messagerie de l'organisation (question Q12 du SUIVI).

**Ce protocole ne clôt pas la recette.** Elle n'est close que lorsqu'une personne l'a jouée et a rempli la fiche de résultat
(§ 5). L'essai automatique ne remplace ni le matériel, ni le relais réel, ni le jugement de la personne qui recette.

Hors de ce protocole (hors V1, D-289) : participant à distance, deux postes, invité par navigateur, outil de partage d'écran.

## 1. Matériel et préparation

| Élément | Attendu | Noter dans la fiche |
|---|---|---|
| Poste | Windows 10 ou 11, Project OS installé (version à noter) | version de Windows, de Project OS |
| Second écran | vidéoprojecteur ou moniteur branché, en mode « Étendre » | modèle, résolution, position (droite ou gauche) |
| LibreOffice | installé (conversion d'une présentation pour la projection, service de fond) | version, ou « absent » |
| PowerPoint | seulement pour fabriquer la présentation « reçue » avant la recette | version |
| Relais de messagerie | relais SMTP de recette de l'organisation, avec deux boîtes de recette lisibles par la personne | nom du relais, port, sécurité |
| Fichiers | une présentation `.pptx` reçue (au moins un tableau sur la diapositive 2) et un PV de recette `.pdf` de 3 pages | noms, tailles |

Données fictives seulement (Claire, Marie Martin, Paul Durand…), adresses des seules boîtes de recette.

Préparation dans Project OS (elle peut se faire à l'écran, pas de pont sur un poste réel) :

1. Créer un espace « Recette Tablettes » et un projet « Tablettes » avec une méthode qui a un type « Réserve » (états « Ouverte »,
   « Levée »), sa liste « Réserves » et une section « Réserves ouvertes » au compte rendu de réunion (méthode d'essai : voir
   `methodeTablettes` dans l'essai automatique, à reproduire dans le Studio).
2. Créer une décision « Valider le déploiement des tablettes » et un point d'avancement daté du jour, météo « À surveiller ».
3. Page **Connecteurs** → Messagerie → « Nouveau compte de messagerie », **Envoi seul**, relais de recette ; « Tester » doit répondre
   « Serveur d'envoi joint ».

## 2. Comité 1 — validation avec les référents métier

| N° | Geste | Résultat attendu |
|---|---|---|
| 1 | Points d'avancement → « Préparer la réunion de comité du point du … » ; objet « Comité de validation métier » | Réunion R-1 créée ; la décision attendue est à l'ordre du jour |
| 2 | Ajouter le point « Recette métier » | Deux points à l'ordre du jour |
| 3 | Dossier de séance → joindre le diaporama du point ; choisir l'emplacement | Pièce `.pptx` jointe ; ouverte dans PowerPoint **après la recette seulement** (contrôle), la première diapositive porte « Point du <date> · Météo : À surveiller » |
| 4 | Documents → « Ajouter un document… » : la présentation reçue ; « Modifier dans Project OS » ; corriger une cellule du tableau de la diapositive 2 ; « Enregistrer comme version 2 » | V1 et V2 listées ; V1 inchangée ; les pertes sont dites avant la saisie |
| 5 | Documents → ajouter le PV PDF | Document créé en V1 |
| 6 | Réunion R-1 → Dossier : joindre la V2 de la présentation, puis le PV | Deux pièces de plus, la présentation en « v2-… » |
| 7 | Tenue : ajouter Marie Martin et Paul Durand ; « Suivant » jusqu'à « Recette métier » ; note publique « Recette validée sous réserve du test hors ligne. » ; note privée sur ce point | Notes enregistrées (boutons grisés) |
| 8 | Volet des supports : choisir le PV, « Ouvrir » ; « Projeter » | Une fenêtre s'ouvre **sur le second écran** (pas sur l'écran du poste), titre du point courant, diapositive 1 |
| 9 | « Diapositive suivante » | Diapositive 2 sur les deux écrans |
| 10 | « Écran noir » (bouton), puis touche Espace dans la fenêtre projetée, puis Échap, puis bouton à nouveau | Noir complet sur le second écran ; reprise sur la **même** diapositive 2, sans rien d'autre visible pendant le noir |
| 11 | Choisir la présentation corrigée (V2), « Ouvrir » | Conversion (LibreOffice), puis projection de la V2 : la cellule corrigée est lisible sur le second écran |
| 12 | Regarder le second écran pendant toute la tenue | La note privée n'y apparaît jamais |
| 13 | « Saisir un élément depuis « Recette métier » » → Réserve « Test hors ligne non fait », acteur Marie Martin | RS-1 dans la liste « Réserves », état « Ouverte » |
| 14 | « Arrêter la projection » ; Fiche et statut → « Tenue » | Réunion tenue ; brouillon du compte rendu présent, « Réserves ouvertes » cite RS-1 |
| 15 | « Publier la version 1 » ; envoyer le CR (format page web) à deux boîtes de recette, aperçu exact, accord, « Envoyer » | Bloc « Envois » : envoyé, version 1 ; **les deux boîtes reçoivent un seul message**, pièce `CR-R-1-v1.html` ; la note privée n'est ni dans le message ni dans la pièce |

## 3. Comité 2 — comité de direction (autre public)

| N° | Geste | Résultat attendu |
|---|---|---|
| 16 | Réunions → « Planifier une réunion », « Comité de direction », date à J+7 | Préparation de R-2 : RS-1 listée, état « Ouverte » |
| 17 | « Ajouter RS-1 à l'ordre du jour » ; Tenue : participant « Directrice générale des services » ; note publique sur le point RS-1 « la direction lève la réserve » | Point inscrit, note enregistrée |
| 18 | Liste « Réserves » → RS-1 → « Levée » | RS-1 « Levée » dans la liste |
| 19 | Clôturer R-2, publier la V1, l'envoyer à une boîte de recette « direction » | La boîte reçoit `CR-R-2-v1.html` avec la note de levée ; « Réserves ouvertes » ne cite plus RS-1 |

## 4. Retour au comité 1 — V2 du compte rendu

| N° | Geste | Résultat attendu |
|---|---|---|
| 20 | R-1 → Compte rendu | Bandeau « Données modifiées depuis la génération du brouillon » ; « Publier la version 2 » indisponible |
| 21 | « Régénérer à partir de la réunion », confirmer ; corriger « Faits et échanges » (erratum : test hors ligne jeudi) ; « Enregistrer les corrections » ; motif ; « Publier la version 2 » | V2 figée, motif affiché ; noter si RS-1 figure encore dans la V2 (question au propriétaire, voir la note de livraison) |
| 22 | Panne : envoyer la V2 à une adresse que le relais refuse et à une adresse acceptée | Refus nommé ; **aucune** des deux boîtes ne reçoit le message ; l'échec paraît dans « Envois » |
| 23 | « Reprendre ces destinataires » sur l'envoi de la V1 ; aperçu, accord, envoi de la V2 | Les deux boîtes reçoivent **un seul** message V2 (pas de doublon de l'essai en échec) |
| 24 | Ouvrir la version 1 du compte rendu dans la réunion | Contenu d'origine (sans l'erratum, avec RS-1) ; « Envois » garde l'envoi de la V1 |

## 5. Fiche de résultat (à remplir par la personne qui recette)

Pour chaque geste : **OK**, **KO** (avec capture et ce qui s'est passé) ou **non joué** (avec la raison). Puis :

- **Sorties imposées** : chaque geste qui a exigé un autre programme (PowerPoint, Word, Excel, Outlook, partage d'écran), avec le
  numéro du geste. Comparer avec les sorties comptées par l'essai automatique (note `livraisons/tablettes-e2e.md`).
- **Ressaisies** : chaque information tapée deux fois.
- **Services de fond utilisés** (LibreOffice, relais) et **exports volontaires**, consignés à part (MANDAT-2026-12-07, Lot 2 bis).
- **Comportement des destinataires** (réception, affichage de la pièce dans la messagerie), consigné à part.
- Matériel réel : modèle du second écran, résolution, Windows, version de Project OS, relais.

Signature et date de la personne qui recette. La fiche remplie est rangée sous `docs/chantiers/mandat-autonomie/` par la coordination.
