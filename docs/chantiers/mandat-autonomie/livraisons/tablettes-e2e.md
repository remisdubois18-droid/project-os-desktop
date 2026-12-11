# Livraison tablettes-e2e — recette du comité « Tablettes » sur un poste (mandat D-288, vague 11, CH-391)

- Branche `claude/project-thread-kqrw8g` (branche désignée par la session, COMMUN § 6), base
  `910f1b2fddbe20198f897298633e1655f23ca540` (`claude/mandat-autonomie-cp`). Consigne
  `docs/chantiers/mandat-autonomie/consignes/tablettes-e2e.md`.
- Ligne : **L2bis-R**, partie poste seul (cadrage `cadrage/v8-inventaire-lots2.md`, V8-tablettes-e2e). Données fictives (Claire,
  Marie Martin, Paul Durand, domaines `exemple.test`).
- Statut : **livré sur la branche**, sans aucun fichier de code. La recette elle-même n'est **pas close** : le protocole physique doit
  être joué par une personne sur un vrai poste Windows (Q12). « Terminé » attend l'intégration et la vérification par la coordination.

## Ce que le chef de projet peut faire

Sur un seul poste, sans quitter Project OS, Claire enchaîne les deux comités de la recette Tablettes : elle prépare le comité depuis le
point d'avancement, joint le diaporama daté du point, corrige le tableau d'une présentation reçue et le PV PDF, projette sur le second
écran avec noir et reprise, saisit une réserve qu'elle retrouve et lève au comité de direction, puis diffuse le compte rendu V1, le
corrige en V2 et le renvoie, l'envoi de la V1 restant consultable.

## Lignes couvertes et preuves

Essai unique `tests/e2e/mandat-l2bis-tablettes.spec.ts` (e2e, application construite). Préparation par le pont déclarée en tête :
méthode d'essai (« Simple » + documents recommandés + type « Réserve », sa liste et la section « Réserves ouvertes »), projet, décision
attendue, point d'avancement daté, coffre d'essai, messagerie d'envoi seul vers le relais simulé local (relais ouvert, aucun mot de
passe), fichiers reçus fabriqués. Bouchons du processus principal seulement (boîte d'enregistrement, second écran simulé). Tous les gestes
ci-dessous se jouent à l'écran ; le pont ne sert ensuite qu'à lire pour vérifier (confirmé par la relecture indépendante).

| Geste de la consigne (§ 1.1) | Preuve dans l'essai |
|---|---|
| Support daté | « Préparer la réunion de comité… » depuis le point, diaporama du point joint au dossier ; première diapositive : « Point du <date> », « Météo : ⛅ À surveiller » |
| PPTX reçu corrigé dans Project OS | « Ajouter un document… », « Modifier dans Project OS », cellule du tableau de la diapositive 2, V2 ; V1 identique à l'octet ; V2 jointe à la réunion puis **projetée** (pièce et image différentes du PV) |
| PV PDF joint | Ajouté en document, joint au dossier, projeté (3 diapositives) |
| Second écran simulé | Fenêtre publique placée sur l'écran 4242 (x ≥ 1440), titre du point courant |
| Noir et reprise | Noir : `data-noir="true"`, image masquée ; reprise : la **même image** (attribut `src` identique) et la diapositive 2 |
| Note privée | Jamais à l'écran public, ni au CR à l'écran, ni dans le corps ou la pièce des trois courriels (parties MIME décodées) |
| Réserve suivie d'un comité à l'autre | RS-1 saisie en séance (« Saisir un élément depuis… ») ; préparation de R-2 : « Autres éléments créés depuis le … », RS-1 « Ouverte » ; inscrite à l'ordre du jour ; levée depuis la liste « Réserves » (état lu à l'écran) ; CR de R-2 envoyé avec la note de levée |
| Diffusion V1 puis V2 du CR | CR V1 publié et envoyé aux référents ; V2 publiée avec motif après régénération imposée (bouton désactivé avant) ; V1 rouverte : texte d'origine, RS-1, sans l'erratum |
| Envoi par le relais simulé | Trois messages remis, destinataires vérifiés ; bloc « Envois » : V1 et V2 envoyées, un échec |
| Panne | Le relais refuse Marie Martin sur un envoi à Marie Martin et Paul Durand : refus nommé, **aucune remise partielle**, échec listé ; reprise d'un clic des destinataires de la V1, V2 remise une seule fois (relu après 1,5 s) |

Non couvert, avec le motif :
- KPI, décision et note de l'orateur ajoutés **au support** (Lot 2 bis) : hors § 1.1 de la consigne ; déjà prouvés par b3-notes et
  b3-editeur, non rejoués ici.
- Diffusion du **support** V1 puis V2 : impossible depuis Project OS aujourd'hui (sortie S1 ci-dessous).
- Participant à distance, deux postes, invité navigateur : hors V1 (D-289).
- Accès limité : V1 sans comptes (D-291 Q25) ; rien de propre à cette tranche.

## Sorties imposées et ressaisies restantes (consigne § 1.2)

Comptées sur le parcours de l'essai (poste seul) :

| # | Nature | Geste | Cause | Ce qui la lèverait |
|---|---|---|---|---|
| S1 | **Sortie imposée** (Outlook ou autre messagerie) | Diffuser le support (diaporama du point ou présentation V2) avec le CR, en V1 puis en V2 | Le panneau d'envoi de la réunion ne joint qu'une version publiée du CR (`MinutesMailPanel.tsx`, une seule pièce) | Tranche B-6 du SUIVI (L2bis-E4, envoi d'un dossier à plusieurs pièces), après D-306 |
| S2 | **Sortie conditionnelle** (LibreOffice absent) | Projeter la présentation reçue corrigée (V2) | La projection d'un `.pptx` passe par une conversion en PDF ; sans LibreOffice, la section « Diapositives » montre l'aide « Installer LibreOffice » (`SlidesPane.tsx` l. 487, `LibreOfficeHelp`) et rien n'est projeté. Le PV PDF, lui, se projette sans convertisseur. Absente dans le conteneur (LibreOffice présent) | Q2 (moteur de rendu) ; à défaut, exiger LibreOffice sur le poste (installation) |
| S3 | **Sortie imposée hors du parcours de l'essai** (Outlook ou autre messagerie) | Recevoir la présentation du partenaire et le PV par courriel, puis les enregistrer sur le disque pour « Ajouter un document… » | La messagerie du projet ne lit pas les pièces jointes reçues (S13 : un courriel lu devient une proposition, sans import de pièce). L'essai part de fichiers déjà sur le disque | S13 (« Importer la pièce » depuis un message lu), Q7 |
| R1 | Ressaisie | Adresses des référents tapées dans le formulaire d'envoi alors qu'ils sont déjà participants | Un participant de réunion n'a pas d'adresse (`meetings.addParticipant` : nom, rôle, présence, compte) ; « Reprendre ces destinataires » ne vaut qu'après un premier envoi | Question au propriétaire Q-TAB-1 ci-dessous |
| R2 | Ressaisie | Écrire en note du point de R-2 que la réserve est levée | La levée faite depuis la liste n'apparaît pas au CR de R-2 : la section « Réserves ouvertes » ne liste que les réserves ouvertes, et un changement d'état d'un élément de l'ordre du jour n'est pas repris au brouillon | Constat B1, question Q-TAB-2 |
| R3 | Ressaisie (liée à la méthode, pas au produit) | Taper « Marie Martin » dans le champ « Acteur » de RS-1 alors qu'elle est participante | Le champ « Acteur » de la méthode d'essai est un texte libre (repris de `scr-seance-compte-rendu`) | Contenu de méthode : un champ de type `person` pourrait proposer les noms connus (non vérifié ici ; en V1 le noyau le décrit comme « nom libre », `src/core/contracts/method.ts` l. 56) ; aucune tranche ni question |

Services de fond, consignés à part : LibreOffice convertit la présentation V2 pour la projection (présent dans le conteneur,
`/usr/bin/soffice`) ; le PV PDF se projette sans convertisseur. Exports volontaires : aucun. Comportement des destinataires : non
observable ici (relais simulé).

Aucune autre sortie : support daté, correction du PPTX, PV, projection (LibreOffice présent), noir, réserve, CR, envoi et renvoi se
font dans Project OS. Total : 1 sortie imposée dans le parcours (S1), 1 sortie conditionnelle (S2), 1 sortie imposée en amont du
parcours (S3) ; 2 ressaisies dues au produit (R1, R2) et 1 due à la méthode d'essai (R3).

## Constats sur le produit (classe b, non corrigés ici)

- **B1 — levée d'une réserve absente du CR du comité qui la lève.** Voir R2. Choix de l'essai : note publique sur le point.
- **B2 — CR V2 du comité 1 régénéré à l'état du jour.** Après la levée de RS-1 au comité 2, le brouillon du comité 1 est marqué
  « Données modifiées depuis la génération du brouillon » et « Publier la version 2 » est refusé tant qu'il n'est pas régénéré ; la
  régénération retire RS-1 des « Réserves ouvertes » du comité 1 (constat relevé par une annotation de l'essai, non figé par une
  assertion). Corriger une coquille du CR d'un comité passé change donc aussi ce qu'il dit des réserves. Question Q-TAB-3.
- **B3 — fuseau horaire dans la préparation.** « Autres éléments créés depuis le … » compare la date UTC de création
  (`createdAt.slice(0, 10)`) à la date locale de la réunion précédente (`src/core/meetings/preparation.ts` l. 131). Sur un poste à
  Paris, une réserve saisie entre minuit et 1 h (2 h en été) tomberait « la veille » et ne serait pas proposée. Sans effet dans le
  conteneur (UTC). Le protocole prévoit un relevé facultatif (heure de saisie de RS-1 au geste 13, résultat au geste 16) ; hors de la
  plage 0 h – 1 h ou 2 h, B3 n'est pas vérifiable par ce parcours et doit être écrit « non vérifié ».
- **B4 — date répétée sur la première diapositive du diaporama du point** : « Point du 11/12/2026 · Météo : ⛅ À surveiller (point du
  11/12/2026) ». Le sous-titre (`src/core/reports/deck.ts` l. 258) ajoute « Point du <date> » devant la valeur de météo, qui porte déjà
  « (point du <date>) » (`src/core/reports/report-values.ts` l. 168). Cosmétique.

## Changements visibles

Aucun : la tranche n'ajoute que des essais et de la documentation.

## Contrat et migration

Aucun.

## Fichiers modifiés

- `tests/e2e/mandat-l2bis-tablettes.spec.ts` (nouveau ; fixtures existantes réutilisées : `recus-builder`, `pdf-builder`,
  relais simulé de la tranche envois).
- `docs/chantiers/mandat-autonomie/recette-tablettes.md` (nouveau, protocole physique, consigne § 1.3).
- Cette note.

## Commandes exécutées et résultats

Préparation selon COMMUN § 6 : toutes les étapes réussies (historique complet, `990da057` présent ; Electron ; Access après plusieurs
refus HTTP 429 de téléchargement, réessayés ; Rust 1.90.0, lecteur ONE natif et wasm ; bubblewrap ; `node scripts/build.mjs`).

- Essais rouges d'abord : l'essai est nouveau et la tranche n'écrit aucun code ; ses rouges de mise au point venaient de l'essai
  (sélecteurs, méthode sans documents) sauf deux, gardés comme constats : B2 (publication refusée sans régénération, d'abord prise pour
  un rouge) et B1 (CR de R-2 muet sur la levée). La preuve que l'essai mord est donnée par les mutations.
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-l2bis-tablettes.spec.ts --trace off` : **vert deux fois de
  suite** sur la version finale (12,9 s et 12,9 s).
- Voisins, l'un après l'autre : `mandat-x-t-atelier` 1, `mandat-x-t-s03` 1, `mandat-x-t-s07` 2, `mandat-x-t-s28` 1, `mandat-x-t-s35` 1,
  `mandat-deck-doc-g` 1, `mandat-envois` 1, `mandat-l3-4b-edition-diffusee` 2, `mandat-l3-4b-export-mesures` 1 : **12 verts**.
- `npx vitest run tests/unit/` : **11 979 verts, 49 sautés, 0 rouge** (810 fichiers, 2 sautés) ; dont `onglets-projet-garde`,
  `recette-windows-flux`, `d228-exigence-composants` (gardes qui lisent les e2e) verts.
- `npm run typecheck` : vert. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` (statique) : aucun chevauchement.

## Mutations (une à la fois, build, e2e, puis restauration par `git checkout -- <fichier>` et rebuild)

| # | Mutation | Essai rougi à |
|---|---|---|
| M1 | `src/renderer/public.tsx` : l'écran noir n'est jamais appliqué à la page publique | noir : `data-noir` attendu `true` |
| M2 | `src/core/meetings/preparation.ts` : « créés depuis » strict (`>`) | réserve suivie : RS-1 absente de la préparation de R-2 |
| M3 | `src/backend/modules/meetings/service.ts` : `sourceChanged` toujours faux | bandeau « Données modifiées… » absent |
| M4 | `src/core/reports/deck.ts` : date retirée du sous-titre | support daté : « Point du <date> » absent |
| M5 | `src/backend/modules/connectors/mail-wire.ts` : refus de relais ignoré (envoi partiel) | panne : refus nommé absent |

Après restauration : `git status` ne montre que les fichiers de la tranche ; e2e vert deux fois.

## Relecture indépendante (agent en lecture seule, sans mes conclusions)

Retenu et corrigé : reprise après le noir comparée à l'image réellement affichée (lue après son rendu) ; projection de la V2 prouvée
par une pièce différente du PV et une image chargée ; panne à deux destinataires (aucune remise partielle) ; V1 rouverte distinguée de
la V2 par RS-1 ; assertion sur RS-1 dans la V2 remplacée par une annotation (B2 reste une question) ; note privée cherchée dans toutes
les parties MIME et dans le CR à l'écran ; CR de R-2 lu ; préparation par le pont complétée en tête (coffre, bouchons) ; relais fermé
si le lancement échoue ; attente après « Enregistrer les notes » ; titre de l'écran public vérifié ; levée lue à l'écran ; sélecteurs
de la levée et des envois circonscrits ; publication V2 désactivée avant régénération vérifiée ; doublon tardif relu après 1,5 s.

Non retenu : aucun. Le risque de fuseau horaire (B3) est écrit ici et reporté dans le protocole, sans changer le produit.

## Relance 1 (moment C de la coordination)

Note et protocole seulement, aucun changement de l'essai :
- B3 : relevé facultatif ajouté aux gestes 13 et 16 du protocole, avec le cas « non vérifié » ;
- S2 (LibreOffice absent) comptée comme sortie conditionnelle ; geste 11 : quoi noter si l'aide « Installer LibreOffice » s'affiche ;
- protocole § 1 : comment obtenir un type Document (Cycle en V de la bibliothèque, ou assistant de création) et ce qu'il faut ajouter
  au Studio (liste « Réserves », section « Réserves ouvertes ») ;
- gestes 8 et 11 : libellés réels (section « Diapositives », liste « Présentation », « Afficher les diapositives », groupe « Écran
  public », « Projeter ») ; geste 10 : état attendu après chacune des quatre actions ;
- B4 : origine citée (`report-values.ts` l. 168) ;
- R3 (« Acteur » retapé) comptée, cause : champ texte de la méthode d'essai ; S3 (réception des fichiers par la messagerie) comptée hors
  du parcours.

## Commits

- `eaec6966c7086b0431102b4be64e22b0d7a53b31` — essai e2e des deux comités et protocole physique.
- `a6227f521f6d23121f08ce4fa9932711da251f24` — note de livraison.
- Le commit de la relance 1 (note et protocole) suit.

## Choix de la session, à confirmer

- La réserve est saisie en séance par « Saisir un élément… » (création directe au registre) : le type « Réserve » de la méthode
  d'essai n'est pas proposable (pas de trait action, décision ni exigence), il ne passe donc pas par une proposition à accepter.
- La levée est faite depuis la liste « Réserves », pendant le comité de direction, et écrite en note du point (B1).
- La méthode d'essai porte le type « Réserve » : contenu de méthode d'essai, jamais du noyau (comme `scr-seance-compte-rendu`).

## Passages demandés à la coordination

Aucun.

## Phrases du guide pour la coordination

Aucune.

## Questions pour le propriétaire

- **Q-TAB-1** (R1) : faut-il pouvoir donner une adresse à un participant de réunion, pour que l'envoi du compte rendu la reprenne sans
  la retaper ? Choix prudent en attendant : adresses tapées au premier envoi, puis « Reprendre ces destinataires ».
- **Q-TAB-2** (B1) : quand une réserve inscrite à l'ordre du jour est levée pendant la réunion, le compte rendu doit-il le dire de
  lui-même ? Choix prudent : la personne l'écrit en note du point.
- **Q-TAB-3** (B2) : corriger le compte rendu d'une réunion passée doit-il garder l'état des réserves au jour de la réunion, ou
  reprendre l'état du jour ? Aujourd'hui, c'est l'état du jour (régénération imposée). Choix prudent : rien changé ; la V1 reste
  consultable telle quelle.

## Limites

- **Q12** : aucun poste Windows, aucun second écran physique, aucun relais réel, aucun fichier écrit par PowerPoint ; le protocole
  `recette-tablettes.md` décrit ce parcours réel, à jouer par une personne. Second écran simulé dans le processus principal, relais
  SMTP simulé local, présentation reçue fabriquée.
- Le conteneur est en UTC : B3 n'est pas observable ici.
- Les KPI et notes de l'orateur ajoutés au support ne sont pas rejoués (voir « Non couvert »).
