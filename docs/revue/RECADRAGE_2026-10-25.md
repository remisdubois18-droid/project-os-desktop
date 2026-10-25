# Recadrage du 2026-10-25 — budget et usage réel

- **Auteur** : coordination (`session_01DicSTsgHcvBZyier39WbgU`, branche `claude/cool-curie-c6snmd`)
- **Contexte** : arrêt général des chantiers demandé par le propriétaire le 2026-10-25 (« Stop tout les chantier j'aurai pas les
  moyens de finir l'applicztion ») ; quota hebdomadaire à 36 % environ 16 h après la réinitialisation (rythme ≈ 2,2 % par heure
  avec 8 sessions en parallèle) ; le plan complet restant représentait 3 à 4 semaines de quota complet [H, estimation de la
  coordination]. Aucune session n'est relancée.
- Repères : **[D]** décision du propriétaire, mot pour mot ; **[C]** lecture de la coordination ; **[H]** hypothèse ; **[O]** point ouvert.

## 1. Réponses du propriétaire [D]

| Id | Sujet | Réponse, mot pour mot |
|---|---|---|
| RC-1 | Architecture et usage | « il faut qu'on revoit l'architecture et l'utilisation exacte de l'application car la j'ai vu trop grand pour mon budget » |
| RC-2 | Grille des droits | « il faut revoir l'application car on a surement plus besoin de droit » |
| RC-3 | Équipe (SD) et connecteurs (CF) | « on stop pour le moment » |
| RC-4 | Qui utilise | « plusieurs collègues qui sont des chefs de projets qui ont chacun accès a leurs projet en modification et on peut donner l'accès en modification ou lecture a un autre chef de projet pour qu'il prenne le relais sur notre proejt en cas d'absence par exemple. Et il peut y avoir le pmo ou le DSI qui a accès a tout en lecture car il leurs faut la vision de tout » |
| RC-5 | Usage réel | « il faut aussi developper la grosse partie connecteur qui permet de discuter avec les autres applications » ; cochés : Suivre mes projets, Documents depuis des modèles, Réunions et comptes rendus, Portefeuille et tableaux de bord |
| RC-6 | Diffusion | « c'est la le gros changement projectOS ne sert plus a la diffusion car les utilisateurs ou acteur n'auront pas accès on restreint le périmètre et donc pour la communication on garde ceux que l'entreprise fait de base mais par contre projetOS doit réaliser la mise en forme et le fond de la communication pour que le chef de projet n'est plus qu'a faire un copier coller par exemple » |
| RC-7 | Postes | « Dans ma vision il faut qu'avec mon compte j'accède a mes projets depuis n'importe quel pc et cela vaut pour tous les utilsiateurs » |

## 2. Lecture de la coordination [C]

**Droits réduits à trois cas.** (1) Un chef de projet modifie ses projets. (2) Il peut donner à un autre chef de projet la modification
ou la lecture d'un projet précis (relais en cas d'absence). (3) Le PMO ou la DSI lit tout. Personne d'autre n'a de compte : plus
d'intervenant externe. Sont donc **sans objet pour la v1** (conçus, reportés, rien n'est supprimé) : la grille Aucun / Voir / Modifier
(UC08 G0 à G4b), le modèle « Intervenant », « seulement ce qui le concerne », la ligne « Importer » par domaine, `SEC-3r`, l'écriture
depuis une copie partielle (SD, D-CH-1), `stu-T2b`. **À vérifier par un essai, pas encore fait** : que le moteur de droits actuel
couvre ces trois cas tels quels (rôle de projet sur un seul projet, rôle Direction en lecture sur tout) [O].

**Diffusion remplacée par la préparation.** ProjectOS ne diffuse plus ; il rédige la forme et le fond de la communication, prête à
copier-coller dans le canal que l'entreprise utilise déjà. Cela remplace `PIL-CR` (compte rendu Word ou PDF) et la part « documents
en équipe » de SD. Fonction nouvelle à concevoir : « communication prête à copier » [P], bâtie sur les modèles et la génération de
documents existants (UC-23 à UC-25) et sur les comptes rendus de réunion.

**Mes projets depuis n'importe quel PC.** C'est le rattachement d'un PC avec copie partielle de ce que le compte voit (UC-42, C1 à C4,
C6, C7 (a) à (c) intégrés). **Jamais essayé sur deux vrais PC** (aucun matériel, décision REV-EQ) [O].

**Connecteurs.** Demandés comme grosse partie, mais le plan de CF coûte à lui seul 40 à 80 % d'une semaine de quota [H] : il faut
choisir les applications cibles avant toute reprise [O].

## 3. Réponses complémentaires [D]

| Id | Sujet | Réponse, mot pour mot |
|---|---|---|
| RC-8 | Applications à connecter | « alors c'est surout pour tous les logiciels lié a la gestion de projet, comme les kanban, planning, grantt, etc... fait moi la liste de tout ceux que tu trouves » |
| RC-9 | Communications à préparer | « c'est au chef de projet de le définir il faut donc avoir un espace dédié ou l'utilisateur défini ceux qu'il veut, et on peut avoir des communication standard que tous les projets peuvent utiliser en exemple comme ceux que tu viens de me proposer mais il faut avoir le maximum » |
| RC-10 | Formats de collage | « laisser le choix a l'utilisateur » |

Lecture [C] : un espace « Communications » où le chef de projet définit ses propres communications (modèles qu'il compose) ; une
bibliothèque de communications standard fournie en exemples, la plus large possible (point d'avancement, compte rendu, demande de
décision, relance et alerte, etc.) ; le format de sortie (mail, Teams, Word, texte brut) est choisi par l'utilisateur au moment de
copier. Liste des outils de gestion de projet : `docs/conception/CONNECTEURS_GESTION_DE_PROJET_2026-10-25.md`.

| RC-11 | Outils concurrents | « cette partie la correspond a projectOS donc sa fait doublon je vais pas intégré un outil dans mon outil qui me concurrence ? » (à propos de Planview, Clarity, ServiceNow SPM, Project Online) |

| RC-12 | Messagerie et équipes | « pour sa on a pas besoin de l'intégré dans l'outil directmeent car les entreprises on déja tout d'installer de leur côté » (à propos de Outlook, Teams, Planner, Slack, Google Agenda) |

| RC-13 | Budget | « je ne vois pas d'outil pour toutes les partie budget » |

| RC-14 | Check-list, rappels, retards | « il faut voir si on a une partie check list rapel sur les actions a faire les retards etc ... juste confirme moi que cela est pris en comtpe » |

Constat de la coordination [V, lecture du code et de `docs/STATUS.md`, 2026-10-25] : **retards pris en compte** (carte « En retard » du
cockpit, encart et liste complète « En retard » de « Mon travail », pastille « En retard » sur les vues liste, kanban, calendrier et
chronologie, indicateurs du portefeuille) ; **actions à faire prises en compte** (« Mon travail », « Prochaine action », décisions
attendues, carte « À vérifier ») ; **check-list partielle** (conditions à remplir avant de valider un jalon ou de clôturer, pas de liste
de cases à cocher libre) ; **rappels absents** (aucune notification de bureau, aucun mail, aucun rappel programmé : les retards
n'apparaissent qu'à l'ouverture du logiciel). Ni le catalogue UC-01 à UC-42 ni la vision produit ne les demandent explicitement [O].
Pistes économiques [P] : relances et alertes rédigées dans l'espace « Communications » ; notification de bureau au lancement pour les
éléments en retard ; liste de cases à cocher libre sur une action.

| RC-15 | Pistes rappels | « oui je pense qu'il faut le rajouter et on aura tout je pense. » (relances et alertes dans « Communications », notification de bureau au lancement pour les retards, liste de cases à cocher libre sur une action) |

Lecture [C] : les trois pistes entrent dans le périmètre de la v1 ; plan et coûts dans `docs/revue/PLAN_V1_RECADREE_2026-10-25.md`.

| RC-16 | Droits simplifiés | « on a pas besoin de toues les roles du coup. Chaque personne ayant un compte peux créer ces propres projet et peux décider qui a accès et gérer les droits de sont projet. Juste on ne fait pas dans le détail soit c'est en lecture sur l'ensemble, soit modification sur l'ensemble du projet » |

Lecture [C] : **remplace** la lecture « trois cas » du §2 pour les droits. Modèle : tout compte crée ses projets et en est le propriétaire ;
le propriétaire donne à d'autres comptes, projet par projet, soit **Lecture**, soit **Modification**, sur tout le projet (rien de plus
fin) ; le PMO ou la DSI lit tout (droit de lecture sur l'espace, donné par l'administrateur). Les cinq rôles actuels restent dans le
moteur sans être montrés ; l'écran de partage ne propose que Lecture et Modification. Plan : point 1 réécrit en « Partage simple d'un projet »
dans `docs/revue/PLAN_V1_RECADREE_2026-10-25.md`.

| RC-17 | Gestion des accès et changement de propriétaire | « Non, le propriétaire seul, mais il faut prévoir alors la possibilité ou on peut changer le propriétaire du projet (suite a un départ dfe l'entreprise par exemple ou arrêt maladie longue durée ou autre) » |

Lecture [C] : seul le propriétaire (et l'administrateur) gère la liste des accès ; la personne en Modification (le relais) ne la change pas.
**Changement de propriétaire** prévu : par le propriétaire lui-même s'il est disponible, sinon par l'administrateur (départ, arrêt
maladie longue durée, autre) ; l'ancien propriétaire peut garder un accès (Lecture ou Modification) ou le perdre ; l'historique du projet
garde qui était propriétaire et quand.

| RC-18 | Où vivent les documents générés | « Dossier partagé de l'entreprise (Recommandé) » (réponse à : pour que Marc retrouve ses projets depuis n'importe quel PC, où doivent vivre les documents générés ? Autres options refusées : ProjectOS synchronise lui-même les fichiers ; les documents restent sur le PC) |

Constat [V, `src/backend/modules/documents/index.ts` l. 222-234 et `service.ts` l. 857, 1745, 1767] : les lignes des documents (détails, versions,
modèles) sont déjà rangées par portée et peuvent suivre le compte entre postes, mais les **fichiers** vivent sous `files/documents/…` **dans
l'espace local** de chaque poste, sans réplication, et aucun réglage ne permet de les ranger ailleurs. Lecture [C] : il faut un réglage
par poste « Dossier des documents » (le chemin relatif `files/documents/…` se résout alors dans le dossier partagé, identique pour tous
les postes), avec contrôle au lancement (dossier joignable et inscriptible) et message clair sinon. Limites à écrire : deux personnes
n'éditent pas le même document en même temps (pas de coédition) ; le dossier partagé doit être sauvegardé par l'entreprise. Essai sur
deux vrais PC (`docs/VERIFICATION_DEUX_PC.md`) : à faire par le propriétaire, jamais fait faute de matériel [O].

| RC-19 | Diaporama, commentaires, compte rendu automatique | « un point important confirme moi que l'outil permet la diffusion de pptx ou slide via google ou autre et qu'on peut insérer des commentaire les actions les participant et comme sa le comtpe rendu est généré autoamtiquement avec les actions, remarque, réserve, ou autre tout seul ? comme c'était le cas dans la toute première version ou ma demande de base lors du lancement du projet » |

Constat [V, `src/backend/modules/documents/pptx.ts`, `src/core/meetings/minutes.ts` et `examples.ts`, `docs/guide/09`, `docs/USE_CASES.md` UC-29 à UC-35] :
- **Diffusion d'un diaporama (Google ou autre) : non.** ProjectOS ne diffuse pas (RC-6). Un `.pptx` peut servir de **modèle** : import, remplissage des
  paragraphes aux emplacements (rien d'autre ne change : ni graphique, ni tableau), aperçu du texte, export d'une copie. Aucun lien avec Google
  Slides (on ouvre le fichier à la main). Les présentations n'apparaissent ni dans les 42 cas d'usage ni dans la vision du produit.
- **Compte rendu : brouillon généré par bouton, sans IA**, à partir de ce qui est saisi (participants présents ou excusés, ordre du jour, notes par
  point et générales, propositions d'actions et de décisions). Sept sortes de sections : participants, ordre du jour, faits et échanges,
  validé (décisions et actions), en attente, écarté, à confirmer ; le type de réunion (pilotage, point d'équipe, atelier, ou personnalisé) choisit
  les sections et leurs titres. Corrigeable, publié en version 1 figée, corrections en version 2 avec motif.
- **« Tout seul » : non.** Il faut saisir les notes et créer ou accepter les propositions ; l'extraction automatique des actions depuis les notes
  ou l'audio (assistant « Réunion — actions », transcription) n'est essayée que sur serveur simulé. Pas de catégorie propre « remarques » ou
  « réserves » : un titre de section de sorte « faits » ou « à confirmer » peut les porter (à vérifier à l'écran de configuration du type).
  Pas de fil de commentaires libres sur un élément (non trouvé). Pas d'export Word, PDF ou diaporama du compte rendu aujourd'hui.

| RC-20 | Première vision | « voila il faut que sa reprenne ce que cette outil fait et le compte rendu automatique fonctionnait déjà dans cette version » ; « c'est la toute première vision que j'avais de project os » (archive FPD V1.96.0) |

Lecture [C] : comparaison et coûts dans `docs/revue/COMPARAISON_FPD_V19600_2026-10-25.md`. La « diffusion » de la première version est la
**projection de la présentation pendant la séance** (console de l'animateur et écran public), pas un envoi : correction du constat RC-19.

| RC-21 | Hiérarchie | « Oui, par la hiérarchie » (réponse à : chaque compte a un responsable N+1 qui voit les projets de son équipe, comme dans la première version ?) |
| RC-22 | Question sur les coûts | « pourquoi de reprise est aussi élevé ? » (à propos des 8 à 12 % du lot « séance et compte rendu complets ») |

Lecture [C] de RC-21 : un champ « responsable (N+1) » sur chaque compte ; les droits que le N+1 reçoit sur les projets de son équipe (lecture seule
ou modification) sont **à préciser** ; en plus de RC-4 (PMO et DSI lisent tout), pas à la place. Réponse à RC-22 : voir la section « Pourquoi le coût
est élevé » de `docs/revue/COMPARAISON_FPD_V19600_2026-10-25.md`.

| RC-23 | Droits du N+1 | « Lecture seule (Recommandé) » : le responsable (N+1) voit tous les projets de son équipe, sans rien modifier ; le relais en modification se donne projet par projet (RC-16, RC-17) |
| RC-24 | Essai court | « Oui, on lance l'essai (Recommandé) » : une session neuve mesure, sur le code réel, ce qui se configure dans le Studio (type « réserve », règle de clôture de réunion) et ce qui manque pour le compte rendu complet ; 1 à 2 % du quota ; rien d'autre ne démarre |

Lecture [C] : famille budget, achats et ressources ajoutée à la liste (voie fichiers recommandée) ; famille « messagerie, agenda, équipes » retirée (la communication à copier-coller la remplace, plus d'OAuth à construire) ; famille « portefeuille » retirée de la liste des connecteurs ; règle de tri écrite dans la liste.

## 4. Questions ouvertes

Outils à connecter en premier (parmi la liste) ; ordre de reprise des travaux (voir `docs/chantiers/README.md`).
