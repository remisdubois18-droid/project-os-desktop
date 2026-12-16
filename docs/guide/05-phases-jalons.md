# 5. Étapes, jalons, changements et clôture

Cas d’usage : UC-09, UC-12, UC-19, UC-20, UC-22. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `a7e7ec32`) |
|---|---|
| Étapes, livrables, jalons de sortie — UC-09 | Vérifié sous Linux (e2e `phases.spec.ts`) |
| Rôles de projet (pilote d’étape, décideur de jalon), information seulement — UC-09 (chantier R, lot R7) | `STATUS.md` : « vérifié (Linux), rôles de projet compris » ; e2e `phase-roles.spec.ts` et `fin-b1-roles.spec.ts` (attribuer, retirer, relance, droits réduits ; sans capture) ; aucun droit attaché aux rôles |
| Éléments attendus, prérequis des jalons, exception justifiée et clôture réglés au Studio — UC-09, UC-12 (chantier STU, tranche stu-T1) | Sur la branche du chantier STU, non intégré : essai e2e `stu-jalons.spec.ts` (Linux) ; non essayé par une personne ni sous Windows |
| Durée indicative d’une étape et date de jalon suggérée — UC-09 | Vérifié sous Linux (e2e `milestone-suggestion.spec.ts`) |
| Décision de jalon : validé, avec réserves, refusé, exception justifiée — UC-20 | Vérifié sous Linux (e2e `phases.spec.ts`) |
| Documents attendus d’une méthode (documents nommés, catégories, « fourni » seulement si réussi, « Créer ce document ») — UC-20, UC-22, UC-09 (Studio, lot SM-17) | Vérifié sous Linux (essais `sm17-*`, e2e `sm17-documents-attendus.spec.ts`) ; non essayé par une personne ni sous Windows |
| Réunions attendues d’une méthode (réunions nommées, « tenue » seulement si l’état est « fait », « Planifier cette réunion », contrôle des présences en option) — UC-20, UC-22, UC-09, UC-30 (Studio, lot SM-20) | Vérifié sous Linux (essais `sm20-*`, e2e `sm20-reunions-attendues.spec.ts`) ; non essayé par une personne ni sous Windows |
| Règles de la méthode « Si… alors… » (obligatoire, facultatif, ajouté, retiré ; obligation née après coup au prochain point) — UC-10, UC-20, UC-22 (Studio, lot SM-22) | Vérifié sous Linux (essais `sm22-*`, e2e `sm22-regles.spec.ts`) ; non essayé par une personne ni sous Windows |
| Points de validation d’une étape, à deux niveaux (« Pour information », « Obligatoire »), exception justifiée réglée point par point, couleur de l’étape nommée — UC-20, UC-09 (Studio, lot SM-14) | Vérifié sous Linux (essais `sm14-*`, e2e `sm14-points.spec.ts`) ; non essayé par une personne ni sous Windows |
| Demandes de changement, références, comparaison — UC-19 | Vérifié sous Linux (e2e `baselines.spec.ts`) |
| Coût prévu dans les références — UC-19 (chantier R, lot R5) | `STATUS.md` : « vérifié (Linux), coût dans les références compris » (e2e `baselines-cost.spec.ts`, `fin-b1-cout-references.spec.ts`) ; capturé seulement si le module Finances est configuré, jamais inventé ; masqué sans droit de lecture des finances |
| Clôture, archivage, réouverture — UC-22 | Vérifié sous Linux (e2e `phases.spec.ts`, `fin-b1-archivage.spec.ts`) |

Les exemples de ce chapitre utilisent la **Méthode par phases** fournie (Cadrage → Réalisation → Clôture). Ses étapes,
livrables et prérequis sont des exemples : une méthode fournie ne se modifie pas, copiez-la dans le Studio pour les
changer (voir ci-dessous).

## Régler les jalons dans le Studio

Dans **Méthodes**, ouvrez un brouillon, onglet **Étapes**. Pour chaque étape :

- **Éléments attendus dans l’étape** : cochez les types d’éléments à produire pendant l’étape (livrables, activités).
- **Jalon de sortie** : un **libellé** facultatif, la case **Exception justifiée permise** (passage motivé quand des prérequis
  manquent), et des **prérequis** ajoutés par **+ Tous les éléments…**, **+ Au moins N éléments…** ou **+ Fiche du
  projet…**. Pour chaque prérequis, choisissez les types concernés, les éléments comptés (ceux de l’étape ou tout le
  projet), la condition (par exemple « Catégorie de statut est égal à Terminé ») et le **texte affiché**, que verra la
  personne qui décide.

Après la liste des étapes, le **Jalon de clôture du projet** se règle de la même façon (les éléments comptés sont alors
tous ceux du projet). Sans prérequis, un jalon se franchit
par simple décision. L’onglet **Simulation** signale un prérequis qui ne pourra jamais être rempli (par exemple
« terminé » exigé d’un type dont les étapes n’ont pas de statut terminé). La consultation d’une méthode publiée liste les
éléments attendus et les prérequis de chaque jalon.

Limites : un problème de validation sur le jalon de clôture ouvre l’onglet **Général** du brouillon, pas l’onglet
**Étapes**. Retirer un type, un champ, un statut ou une option ne retire pas les prérequis qui le citent : un type ou un
champ disparu est signalé par la validation ; un statut ou une option disparus ne sont signalés par la **Simulation** que
si le prérequis ne peut plus du tout être rempli. Relisez les prérequis après un tel retrait.

## Suivre les étapes

Le bandeau des étapes, en haut du projet, montre l’étape courante. Les livrables (**+ Livrable**, onglet **Livrables**) et les
autres éléments sont rattachés à une étape.

Onglet **Étapes et jalons** : chaque étape se termine par un **jalon**, avec des **prérequis** contrôlés (par exemple
« Au moins un livrable du cadrage est validé. ») ; les éléments en cause sont cités.

**Éléments restés ouverts dans une étape passée (D-366).** Un élément est rattaché à l’étape en cours au moment de sa
création (champ **Étape** de sa fiche). S’il n’est ni terminé ni annulé quand son étape est passée, le jalon de l’étape en
cours le compte avec les siens pour les prérequis « tous les éléments… » : une action créée pendant le cadrage et restée
ouverte empêche **Validé** au jalon « Fin de réalisation ». L’onglet les cite sous **Éléments ouverts restés dans une étape
passée**. Pour décider le jalon sans eux, **Reporter les N éléments ouverts à l’étape « … »…** rattache d’un geste, à
l’étape suivante, tous les éléments encore ouverts que ce jalon regarde (leur statut ne change pas) ; le jalon suivant, puis
la clôture du projet, les comptent.

**Date prévue** du jalon (colonne de l’onglet) : facultative, modifiable, tracée. Une date dépassée est signalée au tableau de bord et au
portefeuille. Si la méthode donne une **durée indicative** à l’étape, l’application **suggère** une date, sans
jamais l’appliquer d’office : **Utiliser cette date** (à côté de la date suggérée), puis modifiez-la librement.

![Date suggérée retenue](images/ec38-01-date-suggeree.webp)

## Rôles de projet — information seulement

> `STATUS.md` : UC-09 « vérifié (Linux), rôles de projet compris ». Aucun parcours e2e ne produit de capture pour
> cette fonction.

Dans le Studio, onglet **Étapes** : **Libellé du nouveau rôle de projet**, puis **Ajouter le rôle** (par exemple « Chef
de projet », « Sponsor »). Chaque étape peut désigner un **Rôle pilote** et un **Rôle décideur du jalon**. Dans le
projet, rubrique **Étapes et jalons**, attribuez une personne à chaque rôle (**Personne du rôle …**, **Enregistrer**) :
l’étape rappelle alors le décideur attendu du jalon et le pilote. L’attribution est inscrite à l’historique.
Le panneau d’une étape, sous **Décideurs attendus**, désigne aussi le **Rôle décideur du point « … »** de chaque point de validation
et, sur la dernière étape, le **Rôle décideur du jalon de clôture**. En espace d’équipe, l’écart entre l’auteur d’une décision et le
décideur attendu se compare par compte, jamais par le nom : un compte homonyme est tracé, le compte attribué renommé ne l’est pas. Une
personne attribuée sans compte se compare par son nom ; si le nom de l’auteur diffère, l’écart porte la mention « personne sans compte ».
En mode individuel, y compris après un retour au mode individuel, la comparaison reste celle des noms (mandat D-288, tranche J1).

Ces rôles **ne donnent ni ne retirent aucun droit** : ce sont des informations. Pour un jalon à approbation réservée seulement, le rôle
décideur restreint en plus qui peut valider (ci-dessous), sans donner aucun droit. Les droits relèvent des comptes et rôles d’espace ([chapitre 13](13-comptes-equipe.md)). En espace d’équipe, l’attribution est une
écriture sur le projet : le responsable de projet peut attribuer les rôles de son projet (depuis `4a75ee7`), comme un administrateur.

**Approbation réservée** (mandat D-288, tranche J3) : si la méthode réserve un jalon au rôle décideur, en espace d’équipe seul le compte
de la personne qui tient ce rôle, ou d’un délégataire prévu par la méthode (motif obligatoire, tracé « par délégation »), valide ou
passe par exception justifiée ; les autres comptes qui ont le droit de décider ne peuvent que refuser, l’écran dit pourquoi, et un rôle
non nommé ou sans compte bloque la validation (« Nommez le décideur… », « Associez un compte… »). Aucun compte ne remplace un décideur
non nommé, l’administrateur compris. Sur un poste seul, la personne du poste décide, et l’historique le dit.

En espace d’équipe, un compte **ne peut pas se nommer lui-même** à un rôle qui décide, ou décide par délégation, un jalon à
approbation réservée : l’écran répond « Vous ne pouvez pas vous attribuer le rôle « … » », et un autre compte autorisé à attribuer les
rôles du projet doit le nommer. Se retirer d’un tel rôle reste possible. Si une personne tient un rôle qu’elle s’était attribué
elle-même avant que le jalon soit réservé (autre version de la méthode), sa décision le dit à l’historique (« rôle « … » que … s’était
attribué le … »).

Dans **Rôles du projet**, la colonne **Dans la méthode** dit ce que chaque rôle pilote et décide : le jalon de fin d’une étape,
les points de validation et la clôture, suivis de « (approbation réservée) » quand la méthode lui réserve l’approbation (mandat
D-288, tranche jalons-suites). Quand la fin de l’étape courante est réservée, **Mon travail → Décisions à prendre** le dit
(« réservée à « Responsable du budget » ») et, pendant l’absence déclarée du titulaire, dit qui peut décider à sa place.

**Absence du titulaire** (mandat D-288, tranche j4a) : dans **Rôles du projet**, la ligne d’un rôle attribué propose **Absence du
titulaire…**. La fenêtre dit d’abord le délégataire prévu (par exemple « Délégataire prévu : Luc Petit (« Suppléant ») ») ; saisissez
les deux dates (**Du**, **Au**, dates comprises), puis **Enregistrer** ; aucun motif n’est demandé. La ligne dit alors « absence de
Marie Martin du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant ») ». Vous ne choisissez jamais le délégataire : ce sont les
rôles que la méthode prévoit comme délégataires des jalons réservés à ce rôle, avec les personnes qui les tiennent le jour de la
déclaration ; elles restent celles de l’absence même si le rôle change ensuite de personne (la note du jalon le dit alors). Une méthode
qui n’en prévoit pas le dit : « aucun délégataire prévu par la méthode pour ce rôle ». Les absences sont listées par date de début,
chacune précédée de son état (en vigueur, à venir, passée, retirée, sans effet) ; **Retirer** marque l’absence « retirée », sans
l’effacer. Si une autre personne prend le rôle, ou si le rôle est vidé, l’absence reste listée « sans effet » et revaut si la même
personne reprend le rôle. Une absence déjà déclarée aux mêmes dates est refusée : pour mettre à jour ses délégataires, retirez-la puis
déclarez-la de nouveau. Une date manquante ou invalide, ou un début après la fin, sont refusés, et la fenêtre reste ouverte ; un rôle non
attribué n’a pas de bouton **Absence du titulaire…**. En espace d’équipe, le compte qui tient un rôle délégataire ne déclare pas
lui-même l’absence du titulaire. L’historique dit « Rôle « Responsable du budget » : absence de Marie Martin du 10/12 au 20/12 », puis
« … retirée ». Pendant l’absence, la note d’un jalon réservé à ce rôle dit qui peut décider à la place du titulaire, et la décision prise
ce jour-là le rappelle à l’historique (« pendant l’absence de … ») ; la règle de décision ne change pas.

**Visa par délégation au jalon** (mandat D-288, tranche j4b ; D-297) : quand un document exige le visa d’un rôle (« Visas nominatifs »),
le visa d’un délégataire prévu compte à la place de celui du titulaire, si trois conditions sont réunies : une absence du titulaire,
non retirée, est déclarée dans **Rôles du projet** ; le visa est daté dans cette absence (dates comprises ; pour un visa reçu, la date
du visa saisie à l’inscription, sinon le jour où il a été inscrit) ; la personne qui vise est le délégataire nommé dans l’absence,
d’un rôle que la méthode prévoit comme délégataire **du jalon qui contrôle ce document**, quand ce jalon est réservé au rôle du visa.
**Documents à fournir** dit alors « Fourni (version 2) — visé par Luc Petit pour Marie Martin, absence du 10/12 au 20/12 ». Sinon la
ligne dit pourquoi le visa ne vaut pas, puis le visa du titulaire qui manque : « visa de Luc Petit (« Suppléant ») du 21/12, hors de
l’absence de Marie Martin (du 10/12 au 20/12) : il ne vaut pas pour « Responsable du budget » », « … aucune absence de Marie Martin
déclarée à cette date dans « Rôles du projet » », « visa de Paul Durand : cette personne ne tient aucun rôle délégataire prévu par la
méthode pour « Responsable du budget » », ou « la méthode ne prévoit aucun délégataire pour le visa du rôle « … » sur ce document »
(jalon indicatif, ou rôle du visa qui ne décide pas ce jalon). Un visa défavorable ou avec réserves du délégataire se lit comme celui
du titulaire, « pour Marie Martin ». Le visa du titulaire, s’il en a donné un sur la version, prime. Le délégataire reste celui nommé
dans l’absence même si le rôle délégataire change ensuite de personne. Si deux absences du titulaire couvrent le jour du visa, la
première (par date de début) compte. Quand vous décidez le jalon, la délégation est gardée avec la
preuve (ligne d’historique « Preuve », lue par qui lit les documents), jamais dans la ligne de la décision. La règle de décision du
jalon ne change pas.

## Décider un jalon

**Décider le jalon…** ouvre une décision humaine :

- **Validé** et **Validé avec réserves** (réserves à écrire) : proposés seulement si les prérequis sont satisfaits ;
- **Refusé** (motif obligatoire ; l’étape ne change pas) ;
- **Passage par exception justifiée** (motif obligatoire) : proposé seulement si les prérequis ne sont pas satisfaits et si la
  méthode l’autorise.

Chaque décision est conservée, avec son auteur, sa date, son motif et l’état des prérequis. Elle ne se modifie plus.

### Suivre les réserves une à une

Après un **Validé avec réserves** (sortie d’étape ou point de validation), Project OS ouvre d’office **Suivre ces réserves ?** :
une ligne par réserve écrite dans la décision (puces et numéros retirés ; une seule ligne avec des « ; » est découpée sur les
« ; » ; 20 lignes à suivre au plus à la fois, les suivantes étant offertes une fois les premières suivies), préremplie et
modifiable. Décochez ce qui ne mérite pas de suivi, ou choisissez **Ne rien suivre** : rien n’est créé avant **Suivre les N
réserves**. Chaque ligne cochée donne :

- une **réserve**, à l’état initial de ses statuts (jamais « bloquante » d’office), dont la description dit de quelle décision
  elle vient (« Réserve de la décision « Validé avec réserves » du 08/12/2026 à 14:32:05 (Claire Martin), point « Go MEP » de
  l’étape « Recette » ») ;
- une **action** « Lever la réserve : … », à l’état initial, sans personne ni échéance, visible au tableau et reliée à la
  réserve. Le lien se lit dans la rubrique **Recette**, sous la décision : « RS-1 (ouverte) — 1 action : A-1 » ; la description de
  l’action nomme aussi sa réserve et la décision.

Si un enregistrement échoue, la fenêtre s’arrête et dit ce qui n’a pas abouti ; **Reprendre** (ou **Relier à nouveau** pour un
lien) continue sans rien créer en double ; fermer la fenêtre ou changer d’onglet ne perd pas ce déroulé (« Suivre ces
réserves… » le rouvre), seule une relance de l’application le perd. **Annuler** met les réserves et les actions créées à la
corbeille et retire leurs liens ; si la réserve ou son action a été modifiée depuis, les deux sont gardées, avec leur lien (la
fenêtre le dit). Il faut le droit de créer des éléments et des
liens ; « Annuler » demande aussi celui de les supprimer.

L’historique des décisions dit ensuite **Réserves suivies : RS-1 (ouverte), RS-2 (levée)** et offre **Suivre ces réserves…**
tant qu’une ligne n’est pas suivie (une ligne déjà suivie est dite « déjà suivie » et ne se recrée pas). Une décision ancienne
avec réserves l’offre aussi. La réserve est retrouvée par la phrase de provenance : si vous l’effacez de sa description, elle
n’est plus rattachée à la décision. La méthode doit avoir un type de réserve avec un champ de description (Studio, « Recette et
qualité ») et un type d’action affiché au tableau ; sinon un avis dit pourquoi et les réserves restent en texte. Les actions
créées comptent comme les autres, par exemple dans le prérequis de clôture « Aucune action ne reste ouverte ».
La fiche d’une action née d’une réserve montre la section **Éléments reliés** : la réserve, avec un lien vers sa fiche, et la
décision « Validé avec réserves » dont elle vient (décision d’une étape, d’un point ou de la clôture) ; un clic sur la décision
ouvre son historique (**Étapes et jalons**, ou **Fiche projet** pour la clôture). La fiche de la réserve montre l’action en retour.

**Méthodes fournies** (D-294). La **Méthode par phases** fournie avec Project OS porte un type **Réserve** depuis sa version
1.4.0 : un projet neuf l’a d’office. Les méthodes prêtes à l’emploi le portent dans leurs versions 2.3.0 (Étapes contrôlées,
Management de projet, Scrum, Kanban, Cycle en V, Services et changements) et 1.3.0 (Agile itératif, Agile à échéance fixe,
Équipes d’équipes agiles, Hybride) : l’administrateur les ajoute à l’espace par **Méthodes prêtes à l’emploi…**, jamais
d’office. Un projet existant garde sa version : s’il est en cours, l’avis le dit, avec le geste, par exemple « La version 1.4.0 de cette méthode a
un type « Réserve » : changez de version depuis la rubrique « Fiche projet », section « Version de la méthode », bouton
« Examiner la migration vers 1.4.0 », pour suivre vos réserves. » Si la version n’est pas encore dans l’espace, l’avis dit que
l’administrateur peut l’ajouter depuis « Méthodes prêtes à l’emploi… ». Avec ce type, la rubrique **Recette** apparaît (réserves
et réserves des décisions de jalon ; ni campagnes ni matrice), **Réserve** s’ajoute à « Créer un autre type d’élément », et une
réserve **Bloquante** compte dans les blocages du tableau de bord, des rapports et du portefeuille. Une réserve ne compte pas
dans l’**avancement** (tableau de bord, portefeuille, points d’avancement, documents) : l’action qui la lève y compte déjà
(décision D-295) ; les points déjà enregistrés gardent leurs valeurs. Un projet en cours resté en 1.3.0 de la Méthode par phases
affiche dans « Fiche projet » « La version 1.4.0 existe… » et le bouton **Examiner la migration vers 1.4.0** ; rien ne change
tant que personne ne migre. Une copie de la Méthode par phases faite au Studio part désormais de la 1.4.0, avec le type
« Réserve » et le rôle « réserves ». La personne et l’échéance se
règlent sur l’action qui lève la réserve. Le PV de mise en production créé par **Créer ce livrable** reprend ces réserves dans sa liste « réserves
suivies » (référence, intitulé, statut ; l’action qui lève chaque réserve, son responsable et son échéance n’y sont pas encore). Si
ce modèle était déjà prêt dans l’espace, il est repris tel quel quand ses liens valent pour la version de la méthode du projet : un
modèle préparé avant cette version de Project OS, ou pour une version de la méthode sans type « Réserve », garde sa liste « à
remplir ». Sinon **Créer ce livrable** s’arrête sans rien écrire et dit quoi faire dans **Modèles de documents**.

Une **clôture** avec réserves ne crée rien : le projet clôturé est en lecture, et la fiche dit « Projet clôturé : ces réserves
restent en texte. Rouvrez le projet pour les suivre une à une. » Après réouverture, **Suivre ces réserves…** est offert sous la
décision de clôture.

Pour demander la décision à la personne qui décide, **Préparer la demande de décision…** (sous le jalon, sur un point de validation
qui a un décideur, ou à la clôture) prépare un message prêt à copier : destinataire, jalon, documents et version à transmettre,
preuve exigée et ce qui manque. Rien n’est envoyé ni enregistré ; voir le [chapitre 15](15-communications.md). Si personne n’est
nommé au rôle décideur, l’écran dit « Nommez le décideur dans « Rôles du projet » ».

![Projet passé en Réalisation après validation avec réserves](images/12-phases.webp)

## Points de validation d’une étape

Une étape peut avoir **plusieurs points de validation**, décidés à n’importe quel moment de l’étape, en plus de son jalon de sortie.
Chaque point a l’un de **deux niveaux** :

- **Pour information** : le point n’arrête rien. Ses prérequis sont montrés, jamais bloquants ; il peut être validé (avec ou sans
  réserves) ou refusé (motif obligatoire) ; il n’a pas d’exception justifiée.
- **Obligatoire** : le passage de l’étape est refusé tant que le point n’est pas décidé (validé, validé avec réserves ou passé par
  exception justifiée). Pour être validé, ses prérequis doivent être remplis ; l’**exception justifiée** n’est possible que si la
  méthode la permet **pour ce point** (motif obligatoire, tracé). Un point refusé ne permet pas le passage.

Dans la rubrique **Étapes et jalons** du projet, la liste **Points de validation de l’étape** montre pour chaque point son niveau,
son état (Non décidé, Validé, Validé avec réserves, Refusé, Passé par exception justifiée), la personne et la date de la dernière
décision, et les prérequis. **Décider le point « … »…** (le nom du point est repris dans le bouton) enregistre une décision (jamais modifiable ; la dernière fait l’état, les
précédentes restent dans l’historique). Quand « Validé » n’est pas proposé, la fenêtre de décision dit pourquoi, sous
« Décision » : documents ou visa manquants, prérequis non remplis, points obligatoires non décidés, étapes non passées (clôture),
ou décision réservée à un autre rôle. Il en va de même pour **Décider le jalon…**, et pour **Clôturer le projet…** depuis la fiche
du projet comme depuis le menu du tableau. Une décision de point ne fait pas avancer l’étape. Tant qu’un point obligatoire n’est pas
décidé, le jalon de sortie ne peut ni être validé ni passé par exception justifiée ; il peut seulement être refusé. L’exception
justifiée du jalon de sortie ne couvre que ses propres prérequis.

Au Studio, le panneau de l’étape permet d’**ajouter**, de **monter**, de **descendre** et de **retirer** des points, de choisir leur
niveau, d’écrire leur description et leurs prérequis, et de choisir la **couleur de l’étape** : son nom (Bleu, Vert, Orange…) est
toujours écrit à côté de l’échantillon. Un point neuf est « obligatoire ». Passer un point à « pour information » est refusé tant
qu’un document obligatoire le demande. Une méthode qui n’a aucun point garde sa forme d’avant, et les projets existants ne changent pas.

À la clôture, si la méthode désigne un **décideur attendu** pour la clôture, il est indiqué dans le panneau de clôture ; une clôture
décidée par une autre personne est acceptée et la ligne de l’historique le dit, sauf si la méthode réserve l’approbation de la clôture
au rôle (voir « Approbation réservée » plus haut) : le bouton reste alors grisé, avec la raison, pour les autres comptes.

## Documents attendus

Une méthode peut **nommer des documents attendus**, à une étape ou à la fin du projet, avec une **catégorie** et une **obligation**
(« Obligatoire » ou « Facultatif »). Un document est **fourni** quand un élément qui le porte est dans un statut « fait » (par exemple
« Validé »). « Abandonné », « Annulé », un document encore en cours, la coche « Terminé » d’une carte du tableau et l’archivage d’une
carte **ne comptent jamais**.

Dans la rubrique **Étapes et jalons**, la liste **Documents à fournir** montre chaque document de l’étape : son obligation, sa catégorie,
où il est contrôlé et s’il est fourni. **Créer ce document** crée l’élément qui le porte ; rien n’est créé d’office à la création du
projet. Un document obligatoire est contrôlé au point de validation qui le demande, sinon à la sortie de l’étape, et à la clôture
pour un document de la fin du projet : le passage est refusé tant qu’il manque, sauf **exception justifiée** si le point la permet
(motif obligatoire, gardé dans l’historique). Une étape qui n’a aucun point de validation ne fait qu’un **rappel**, sans rien
empêcher. Un compte qui ne lit pas tous les éléments ne voit que le nombre des éléments qu’il lit, avec la phrase « Vérification
incomplète… ».

**Preuve exigée au jalon** (mandat D-288, lot 2). L’auteur de la méthode peut exiger, document par document, plus qu’un statut
« fait » : une **pièce** (au moins un fichier déposé), une **version identifiée** (une version validée, sans version plus récente à
examiner) ou, en plus de la version identifiée, des **visas nominatifs** des rôles choisis (favorables, avec ou sans réserves, posés
ou reçus et inscrits) sur la version courante ou sur la version validée. La ligne de **Documents à fournir** dit alors ce qui manque
(« aucun fichier déposé », « visa de … manquant sur la version 2, visé en version 1 seulement », « rôle « Sponsor » non attribué »…) et
où le fournir ; le prérequis du jalon dit la même chose. Un visa reste attaché à la version visée : après une version 2, une méthode qui
exige le visa de la version courante attend que la version 2 soit validée et visée. La décision cite le document qui a fait preuve ; une
ligne « Preuve » de l’historique, lue avec le module Documents, garde sa version (« « PV de recette » version 2 »). Un compte qui ne
lit pas le module Documents voit que la preuve manque, sans rien des pièces (« pièce non vérifiable avec vos droits… ») ; le texte
gardé avec une décision ne dit que la preuve exigée. Sans ce réglage, rien ne change ; une version de méthode déjà publiée et les
projets qui la suivent ne changent pas.

**Visa avec réserves** (tranche j2b ; D-291, Q14). Quand la méthode indique qu’un visa « Favorable avec réserves » ne suffit pas, la
ligne le dit (« preuve exigée : Visas nominatifs (Sponsor) sur la version courante — Un visa « Favorable avec réserves » ne suffit
pas ») ; avec un tel visa, elle dit « visa de Marie Martin (« Sponsor ») avec réserves sur la version 2 : la méthode demande un visa
favorable sans réserve » et où agir : faire changer le visa en « Favorable » dans l’encart **Visas** de la fiche du document (l’ancien
visa et la cause du changement restent dans l’historique). Tant que le manque demeure, seule l’**exception justifiée** reste
possible ; une fois le visa changé, le jalon passe et la version qui fait preuve est gardée avec la décision. Si vous faites passer le
projet à une version de la méthode qui change ce réglage, l’aperçu du changement le dit (« Le document « PV de recette » : un visa
« Favorable avec réserves » ne suffit plus, pour les points à venir ; un point déjà décidé n’est pas rouvert. », ou « suffit de
nouveau ») et la comparaison des versions dit « visa avec réserves : accepté → exclu ».

**Sections à rédiger** (tranche j2b ; D-291, Q23). Pour un document qui exige une pièce, une version ou des visas, la ligne dit
aussi combien de sections restent « à rédiger » dans la version qui fait preuve, sinon dans la version courante (« 11 sections à
rédiger dans la version 2 (pour information : le jalon n’en dépend pas) »). L’encart **Visas** le dit près de la version à viser et
sur chaque circuit (« 13 sections à rédiger dans la version 1 — le visa reste possible »). Ce nombre ne bloque rien. Il n’est dit
que pour une version Word (.docx) intacte que le compte lit : si la lecture est refusée, si le fichier a été altéré ou n’est pas un
DOCX, rien n’est dit (jamais « 0 »). Rien n’est dit non plus quand une section « à rédiger » peut se trouver dans un paragraphe que
Project OS ne lit qu’en aperçu (paragraphe stylé, centré, en retrait ou en liste, fréquent dans un modèle Word importé) : un nombre
trop bas serait trompeur. Le nombre s’affiche après l’état de la preuve, sans le retarder. Rien n’est lu de plus pour un document en
« déclaration simple ».

Au Studio, le panneau de l’étape permet d’**ajouter**, de nommer et de **retirer** des documents, de choisir leur obligation, leur
catégorie et le point qui les demande ; la fin du projet a sa propre liste, dans le panneau de la dernière étape. Les méthodes qui
n’ont aucun document attendu gardent leur forme d’avant, et les projets existants ne changent pas.

## Réunions attendues

Une méthode peut aussi **nommer des réunions attendues**, à une étape ou à la fin du projet, avec un **objectif**, un **type de réunion**,
des **rôles** attendus et une **obligation** (« Obligatoire » ou « Facultative »). Une réunion est **tenue** quand une réunion du projet
qui la porte est dans un statut « fait » (par exemple « Tenue »). Une réunion « Annulée », une réunion seulement planifiée, la coche
« Terminé » d’une carte du tableau et l’archivage d’une carte **ne comptent jamais**.

Dans la rubrique **Étapes et jalons**, la liste **Réunions à tenir** montre chaque réunion de l’étape : son obligation, où elle est contrôlée
et si elle est tenue. **Planifier cette réunion** crée la réunion (avec la date, si la méthode en demande une) ; une réunion annulée peut
être planifiée de nouveau. Rien n’est créé d’office à la création du projet. Une réunion obligatoire est contrôlée au point de
validation qui la demande, sinon à la sortie de l’étape, et à la clôture pour une réunion de la fin du projet : le passage est refusé
tant qu’elle n’est pas tenue, sauf **exception justifiée** si le point la permet (motif obligatoire, gardé dans l’historique). La
vérification se lit à côté de celle des documents : « Réunions obligatoires tenues ». Un compte qui ne lit pas toutes les réunions ne
voit que le nombre de celles qu’il lit, avec la phrase « Vérification incomplète… ».

Au Studio, le panneau de l’étape permet d’**ajouter**, de nommer et de **retirer** des réunions, de choisir leur obligation, leur type, leurs
rôles et le point qui les demande ; la fin du projet a sa propre liste, dans le panneau de la dernière étape. La case **Contrôler les présences
à la fin d’une réunion**, dans le panneau de la première étape, est cochée par défaut : décochée, une réunion se termine sans que la
présence de chaque participant soit indiquée. Les méthodes qui n’ont aucune réunion attendue gardent leur forme d’avant, et les projets
existants ne changent pas.

## Règles de la méthode « Si… alors… »

Une **règle de la méthode** se lit comme une phrase : **Si** une réponse du projet est telle (« Le projet contient des données personnelles » est
« Oui », ou « Criticité du projet » est **au moins** « Élevée »), **alors** un document, une réunion, une question ou un point **devient
obligatoire**, **devient facultatif**, **est ajouté** ou **est retiré**. Pour lire la décision d’un point, la règle dit « est accordé », « est
refusé », « est passé par exception » ou « n’est pas encore décidé ». « Et » et « ou » n’apparaissent qu’après **Ajouter une condition**. Rien ne
s’écrit avec une syntaxe : tout se choisit dans des listes, et la ligne **En clair** redit la règle de la méthode.

Au Studio, les règles de la méthode se trouvent sous **Champs du projet** : **Ajouter une règle de la méthode**, **Choisir un modèle**
(criticité, type de projet, budget, fournisseur, données personnelles, décision d’un point), **Dupliquer**, **Retirer**. Un point lu par une
règle de la méthode ne peut pas être ajouté ou retiré par une autre ; une question lue par une règle de la méthode ne peut pas être retirée
(« modifiez-la d’abord »). Si deux règles de la méthode se contredisent, **« obligatoire » l’emporte** et l’écran le dit.

Les obligations se **calculent** à chaque lecture depuis les réponses du projet : rien n’est enregistré, et une règle de la méthode ne change
jamais l’étape d’un projet ni une décision déjà prise. Si une réponse change **après** qu’un point a été décidé, le passé est gardé : l’étape
validée reste validée, rien n’est rouvert, et l’élément devenu obligatoire s’ajoute au **prochain point**, écrit « manquant, devenu obligatoire
le ‹date› ». Ce point ne passe qu’avec cet élément, ou par exception justifiée si le point la permet. Les méthodes sans règle et les projets
existants ne changent pas.

Quelques précisions de lecture :

- Une règle peut lire le **titre** du projet (« Titre est renseigné ») ; elle le lit tel qu’il est au moment du calcul.
- **« n’est pas »** sur une question **sans réponse** est **vrai** : « Fournisseur n’est pas Non » se vérifie tant que la question n’a pas reçu
  de réponse. C’est la même lecture que celle des conditions de passage d’étape (une seule fonction d’évaluation). Pour exiger une réponse
  donnée, utilisez « est » ; pour ne rien déclencher sans réponse, ajoutez « est renseigné » avec **et**.
- Une valeur de nombre ou de case à cocher est enregistrée au type de la question ; une valeur d’un autre type est signalée sous la règle.
- Un document ou une réunion **ajouté** par une règle après la décision de son point de contrôle est demandé au prochain point, comme un
  élément devenu obligatoire. Une règle introduite par un **nouveau changement de version** de la méthode du projet compte à partir de
  l’instant du changement de version.
- La date « devenu obligatoire le » est le **jour local** (celui de votre poste), pas le jour UTC.

## Changements majeurs et références

- Onglet **Références**, **Créer une référence…** : enregistre l’état du projet (dates, périmètre, jalons). Une
  référence ne se modifie jamais. Une référence de simple constat est permise à tout moment, sans demande de changement :
  Marc peut en prendre une sur le projet Alpha avant les congés, puis une autre à son retour. Les suivantes peuvent
  s’appuyer sur une **demande de changement approuvée** : la référence garde alors le lien avec cette demande.
- Quand votre compte n’a pas le droit d’une action de pilotage (décider un jalon, clôturer le projet, prendre une
  référence…), le bouton n’apparaît pas et une note le dit. Décider un jalon, clôturer le projet et prendre une référence
  demandent aussi de voir **tous les éléments du projet** : un compte qui n’en voit qu’une partie est refusé, même avec le droit,
  et le message le dit.
- Onglet **Changements**, **+ Demande de changement** : titre et justification. Après **Instruire**,
  **Approuver** exige au moins un impact (délai, coût ou périmètre) et un commentaire.
- La rubrique **Références** compare l’état actuel à une référence : écarts de dates en **jours de travail de l’équipe**
  (« +10 jours de travail » pour deux semaines lundi à vendredi ; les dates restent celles du calendrier, et une demi-journée
  compte pour un jour), éléments ajoutés ou retirés, jalons. Si les jours de travail ne se lisent pas depuis votre poste,
  les écarts restent en jours du calendrier et la page le dit.

![Références et comparaison](images/14-references.webp)

## La recette

La rubrique **Recette** apparaît quand la méthode du projet dit quels types jouent les rôles de la recette (exigences, cas de
test, campagnes, exécutions, anomalies, réserves). Rien n’y est imposé : chaque méthode déclare ses propres types et ses
propres états « réussi » et « en échec ».

- **Méthodes fournies** : la Méthode par phases (1.4.0) et les méthodes prêtes à l’emploi en 2.3.0 ou 1.3.0 déclarent
  d’office le rôle « réserves » (voir « Suivre les réserves une à une ») ; l’onglet n’a alors que les réserves. Cycle en V
  (2.3.0) et Agile à échéance fixe (1.3.0) déclarent aussi le rôle « exigences » sur leur type Exigence : une réunion peut alors
  proposer une exigence (chapitre 9) ; sans cas de test déclaré, l’onglet ne montre pas de matrice pour autant. Pour toute
  méthode qui déclare un type réserve, une réserve ne compte pas dans l’avancement (l’action qui la lève compte) ; « Bloquante »,
  elle compte dans les blocages.
- **Dans le Studio**, onglet **Types d’objets**, **Recette et qualité** : choisissez le type de chaque rôle et cochez les
  états qui valent « réussi » ou « en échec ». Pour la campagne, l’exécution et la réserve, vous pouvez ajouter un type
  d’exemple, marqué « exemple, à valider » : relisez-le avant de publier. Une méthode dont ce réglage est faux ne se publie
  pas ; le Studio dit pourquoi.
- **Campagnes** : pour chaque campagne, le nombre d’exécutions réussies, en échec, à exécuter et abandonnées, et les
  anomalies ouvertes par gravité. Si la méthode relie une anomalie à une **exécution**, elle compte dans la campagne de
  cette exécution seulement. Si elle la relie au **cas de test**, on ne sait pas dans quelle campagne elle a été ouverte :
  la colonne s’intitule alors « Anomalies ouvertes sur ses cas de test (toutes campagnes) » et une anomalie compte dans
  chaque campagne qui exécute son cas de test ; le total du projet la compte une seule fois.
- **Préparer une campagne** crée une exécution par cas de test coché ; un cas de test qui a déjà une exécution dans la
  campagne n’en reçoit pas une seconde (la page le dit ; pour le rejouer, créez l’exécution vous-même). **Annuler** met
  les exécutions créées à la corbeille, sauf celles déjà modifiées (la page le dit). Ces boutons n’apparaissent qu’avec le
  droit de créer (Préparer) et de supprimer (Annuler) des éléments du projet.
- **Réserves** : ouvertes, bloquantes et levées, avec la personne qui les a saisies et leur origine (réunion ou campagne).
  Une réserve se **lève dans sa fiche**, par une personne : l’onglet n’a pas de bouton pour le faire. Les réserves écrites
  dans une décision de jalon « validé avec réserves » sont citées telles quelles, avec les réserves déjà suivies, leur état et
  leurs actions reliées ; **Suivre ces réserves…** en fait des réserves suivies une à une (voir « Suivre les réserves une à
  une » plus haut).
- **Exécutions en échec** : chaque exécution en échec, son cas de test, sa campagne et les réserves déjà reliées.
  **Ouvrir une réserve** crée une réserve à l’état initial de ses statuts, reliée à l’exécution et, si la méthode relie
  une réserve à sa campagne, à cette campagne (sinon la page le dit). La rendre bloquante ou la lever se fait dans sa
  fiche. Le bouton n’apparaît qu’avec le droit de créer des éléments et des liens, sur un projet qui n’est ni clôturé ni
  archivé.
- **Matrice de traçabilité** : une ligne par exigence, ses cas de test, le dernier résultat (celui de la campagne la plus
  récente, sinon l’état du cas de test), les anomalies ouvertes, les actions et les réserves reliées (à l’exigence, à un cas de test ou à l’une de ses
  exécutions). La campagne la plus
  récente est celle dont la date de fin est la plus tardive ; une campagne sans date de fin est rangée par sa date de
  début, et une campagne sans aucune date passe après les autres. Une exigence sans cas de test et un cas de test sans
  exigence sont signalés ; un cas de test dont l’exigence n’est pas visible (hors de votre périmètre ou à la corbeille)
  est signalé à part. La matrice s’imprime avec l’onglet.
- **Procès-verbal** : depuis une campagne, **Procès-verbal** ouvre la génération d’un document avec le modèle issu du
  procès-verbal générique (s’il y en a un seul ; sinon choisissez-le). Les listes du document ne portent que sur la
  campagne : ses exécutions, ses cas de test, ses anomalies et ses réserves ; une valeur absente est signalée, jamais
  inventée. La décision, la date de la décision et les signataires se saisissent dans la fenêtre : le logiciel n’en
  propose aucune, même s’il existe un procès-verbal précédent. Chaque procès-verbal est un nouveau document ;
  « Régénérer » garde les éléments retenus la première fois. Reliez « signataires » à un champ de type « personne » du
  document, sinon les noms ne sont pas remplacés dans un export anonymisé (la fenêtre le rappelle). Une liste du modèle
  que la recette ne limite pas à une campagne (réserves sans rôle « réserves » déclaré, exigences…) est **laissée vide**
  pour le modèle proposé dont les correspondances sont lues, et la fenêtre le dit ; déclarez le rôle « réserves » pour la
  rétablir. Si vous choisissez vous-même le modèle, ou si la lecture du modèle est refusée, les autres listes ne sont pas
  limitées et la fenêtre le dit. Si la méthode relie une anomalie au cas de test, elle figure dans le procès-verbal de
  chaque campagne qui exécute ce cas de test. Le bouton n’apparaît
  qu’avec le droit de générer un document, sur un projet qui n’est ni clôturé ni archivé. Limites : après la version 2 du
  modèle, générez un nouveau procès-verbal ; un modèle déjà ajouté en version 1 reste en version 1, sans liste des
  réserves (sa fiche signale la version 2) : ajoutez de nouveau le procès-verbal générique depuis la bibliothèque. Un poste
  d’une version plus ancienne qui régénère ou compare ce document élargit la liste ; un compte qui ne lit pas toutes les
  exécutions du projet, ni toutes les réserves, ne génère pas le procès-verbal.
  Si la campagne a une **réserve bloquante** ouverte, **Procès-verbal** n’ouvre pas la fenêtre : un avis nomme les
  réserves et propose **Procès-verbal de refus ou d’ajournement** (la décision reste à écrire par vous) ; levez la réserve
  dans sa fiche pour générer un procès-verbal favorable. Une réserve reliée à la campagne seulement par un lien (méthode
  qui ne relie pas une réserve à sa campagne) compte aussi : le tableau des campagnes l’indique à côté de « Réserves
  ouvertes » (« + 1 reliée par lien, dont 1 bloquante »). Si votre compte ne lit pas les liens du projet, une phrase sous
  le tableau dit que ces réserves ne sont pas comptées.

Sur une copie partielle, les compteurs ne portent que sur les éléments visibles, et la page le dit. Le logiciel n’écrit
jamais un verdict de recette, ne lève jamais une réserve et ne signe jamais un procès-verbal.

### Impacts, report et dates réelles

- **Régler les impacts** (une fois par méthode) : dans le Studio, onglet **Types d’éléments** du brouillon,
  **Impacts des demandes de changement…** : pour chaque type de demande de changement, choisissez le champ nombre qui
  porte l’**impact sur le délai** et celui qui porte l’**impact sur le coût**, puis **Appliquer au brouillon**,
  **Enregistrer le brouillon** et publiez. Aucune méthode fournie n’est réglée d’avance. L’impact sur le délai est
  compté en **jours de travail**.
- Onglet **Impacts et fins réelles** du projet : chaque demande avec son statut et ses impacts, le **cumul des demandes
  approuvées** et, à part, celui des demandes **en attente**. Une demande compte « approuvée » quand son statut est de
  catégorie « terminé » ; refusées et annulées ne comptent pas. Un impact vide est dit **non chiffré** et nommé ; un
  impact négatif (économie, gain de délai) est montré à part et n’est jamais reporté. Sans réglage, la page dit
  « Impacts non réglés pour cette méthode » et liste quand même les demandes.
- **Éléments concernés** : dans la même page, choisissez un élément du projet et **Lier** ; **Délier** le retire. Les
  boutons n’apparaissent que si vous avez le droit de créer et de retirer des liens.
- L’approbation reste la transition **Approuver** de la demande : cette page ne la fait jamais.
- **Dates réelles de fin** : pour chaque élément terminé, la date de son dernier passage à un statut « terminé » par
  un changement de statut fait par une personne, lue dans l’historique, à côté de l’échéance prévue à la **dernière
  référence** et de l’échéance actuelle, avec les écarts en jours de travail. Un statut changé par le passage du projet
  à une autre version de méthode (ou par son retour arrière) ne compte pas comme une fin. Un élément marqué terminé en
  retard montre la date du marquage ; un élément créé déjà terminé (import) montre « date réelle inconnue ». Sans le
  droit de lire l’historique, la colonne n’est pas affichée ; si ce droit dépend des éléments, la page le dit et ne
  l’affiche pas non plus, par prudence.
- **Limite d’ordre** : « dernier » passage = l’heure la plus tardive inscrite dans l’historique, celle de l’ordinateur où
  le statut a été changé (une modification venue d’un autre poste garde son heure d’origine). Si les horloges de deux
  postes diffèrent, l’ordre suit ces heures.
- **Comparer deux options** (situation 21) : quand une demande urgente laisse plusieurs choix, décrivez chaque option comme
  une demande de changement (par exemple A « Décaler la recette de deux semaines », impact sur le délai 10, liée à la
  recette ; B « Renfort externe », impact sur le coût 8 000). Dans la section **Comparer deux options** de la même page,
  choisissez **Option A** et **Option B** : Project OS les montre côte à côte, **comme si chacune était approuvée**, avec
  les mêmes calculs que **Aperçu du report** et **Aperçu du report au budget** : éléments et jalons repoussés, fin du
  projet avant et après (en jours de travail de l’équipe), montant, ligne budgétaire nouvelle et enveloppe, **qui
  approuve** (la lettre « A » de la matrice RACI de la demande) et **ce qui manque pour
  décider** (impact non chiffré, élément concerné à lier, personne qui approuve non désignée…). **Rien n’est écrit** :
  la comparaison ne fait que lire. La décision reste la transition de la demande, sur sa fiche (**Ouvrir C-1 pour
  décider**, puis **Approuver** ou **Rejeter** avec le motif). Une fois une option approuvée, la comparaison dit
  « C-1 est approuvée ; C-2 reste « En instruction ». Si C-2 était une autre option de la même demande, rejetez-la sur sa
  fiche pour garder la trace « non retenue ». » : Project OS ne sait pas si les deux demandes sont deux options d’une même
  demande, il ne la déclare donc jamais « non retenue » de lui-même. Une fois C-2 rejetée, la comparaison dit « C-2 non
  retenue » (son statut et son motif restent dans l’historique). L’option retenue suit ensuite le chemin habituel
  ci-dessous (aperçu, confirmation, **Annuler**). Les deux options choisies ne sont pas gardées : rechoisissez-les après
  un changement d’onglet ou une relance.
- **Faire apparaître qui approuve** : une méthode fournie ne se modifie pas ; dans **Méthodes**, **Copier** la méthode du
  projet, puis, au Studio, dans la partie des parties prenantes de la copie, **Partir de l’exemple recommandé** (il met
  les demandes de changement dans les lignes de la matrice RACI, sans poser de lettre) et publiez. Un projet déjà créé
  garde sa méthode : dans sa **Fiche projet**, **Changer pour une copie de cette méthode**, **Examiner le passage à
  « … »**, puis **Passer à « … »** (voir le guide 03). Enfin, dans la rubrique **Parties prenantes** du projet, **Matrice
  RACI**, posez la lettre « A » à la personne qui approuve chaque demande. Tant que ces gestes ne sont pas faits, la
  comparaison dit « La matrice RACI ne couvre pas ce type de demande » (ou « Aucun « A » » si seule la lettre manque).
  Limite : une méthode dont la matrice RACI est déjà réglée garde ses lignes ; l’exemple recommandé n’y ajoute pas les
  demandes de changement.
- Limites de la comparaison : tant que l’une n’est pas rejetée, les deux options en attente comptent toutes deux dans le
  cumul « En attente » ; la demande d’origine n’est reliée à aucune option (décrivez-la dans leur justification). Si votre compte ne lit pas les éléments concernés, les options ne sont pas comparées et la page le dit ; si
  la matrice RACI ne couvre pas les demandes de changement, la page dit que personne n’est désigné pour approuver.
- **Report au planning** : section **Report au planning** de la même page. Pour une demande **approuvée** dont l’impact
  sur le délai est un nombre entier positif, **Aperçu du report** montre, sans rien écrire, chaque élément concerné
  (non terminé, non annulé, daté) repoussé de ce nombre de **jours de travail** de sa personne en charge (sinon de
  l’équipe, et la page le dit), début et échéance ensemble, puis ses successeurs repoussés juste assez, avec la règle du
  Gantt (un successeur atteint depuis plusieurs éléments concernés prend le plus grand repoussement). **Confirmer le
  report** écrit les dates, un élément à la fois, et dit « N éléments repoussés » ; **Annuler** remet tout en un geste
  (un élément changé à la main depuis est gardé, et la page le dit). Rien n’est jamais avancé ; un impact nul, négatif,
  décimal ou vide ne bouge rien, et la page le dit. Les jalons d’étape ne bougent pas. L’état de la demande et les
  références ne changent pas (une nouvelle référence reste **Prendre une référence**).
- Limites du report : au plus **200 éléments repoussés** sur le total d’un report (au-delà, rien n’est écrit) ; des
  dépendances en boucle arrêtent l’aperçu ; un élément changé entre l’aperçu et la confirmation, ou refusé par vos
  droits, arrête le report (ce qui est déjà écrit reste annulable). La demande garde la trace des éléments repoussés :
  un second report de la même demande est refusé tant que cette trace existe (**Annuler** la retire si votre compte peut
  supprimer un lien ; sinon les dates sont remises, la trace est gardée et la page le dit). Deux postes
  peuvent toutefois reporter la même demande avant de se synchroniser. Le bouton n’apparaît que si vous pouvez modifier
  les éléments et créer des liens dans le projet.
- **Report au budget** : section **Report au budget** de la même page. Pour une demande **approuvée** dont l’impact sur
  le coût est positif, **Aperçu du report au budget** montre, sans rien écrire ni lire le budget, une **ligne budgétaire
  nouvelle** : titre « Changement <référence> : <titre de la demande> », **montant prévu = impact**, aucun autre montant
  (ni commandé, ni payé, ni devis) et aucune date, sauf un champ que le type rend obligatoire, demandé dans l’aperçu.
  Si la méthode a plusieurs types de lignes qui suivent le prévu, vous choisissez le type. **Confirmer le report au
  budget** crée la ligne et dit « Ligne budgétaire créée : prévu 1 000 € » ; elle est comptée par la rubrique **Budget**
  comme toute autre ligne. Les autres lignes ne changent jamais ; l’enveloppe monte du même montant (voir plus bas). Une économie (impact négatif) n’est
  jamais reportée en ligne nouvelle : son effet se choisit à part (voir « Effet d’une économie approuvée ») ; un impact nul est
  montré, jamais reporté. **Annuler** met la ligne à la corbeille (restaurable ; l’historique garde tout)
  et retire la trace ; une ligne modifiée depuis le report est gardée, et la page le dit. Un second report de la même
  demande est refusé tant que la trace existe ; sans le droit de retirer un lien, **Annuler** met la ligne à la
  corbeille, garde la trace et le dit. Le bouton n’apparaît que si vous pouvez créer des éléments et des liens dans le
  projet ; si le budget de la méthode ne suit pas le prévu, la page dit « Le budget de la méthode ne suit pas le prévu :
  rien à reporter. ».
- **Devise** : les montants des impacts sur le coût sont maintenant affichés dans la **devise du budget** de la méthode
  (« € » si le budget n’en règle pas).
- **L’enveloppe monte avec le report** (décision du propriétaire, D-274) : le report au budget relève aussi l’**enveloppe**
  du projet du même montant, dans la même action. Une enveloppe de 10 000 € et une demande de +1 000 € donnent une
  ligne prévue à 1 000 € et une enveloppe de 11 000 € ; l’aperçu le dit avant (« Enveloppe : 10 000 € → 11 000 € ») et
  le message après (« Ligne budgétaire créée : prévu 1 000 € ; enveloppe relevée à 11 000 € »). Les autres lignes ne
  changent pas ; une économie n’est jamais reportée : son effet sur l’enveloppe se choisit à part (voir « Effet d’une économie approuvée »). Si la fiche du projet a changé depuis
  l’ouverture de l’aperçu, rien n’est écrit : « La fiche du projet a changé : rouvrez l’aperçu. ».
- **Quand seule la ligne est créée** : si le budget de la méthode n’a pas de champ d’enveloppe (« Pas d’enveloppe dans
  la méthode : seule la ligne est créée. ») ; si l’enveloppe du projet n’est pas saisie (« Enveloppe non saisie : rien
  à relever. » : elle n’est jamais comptée comme 0) ; si votre compte ne peut pas modifier la fiche du projet
  (« L’enveloppe n’est pas relevée : votre compte ne peut pas modifier la fiche du projet. »).
- **Annuler le report et l’enveloppe** : le même **Annuler** met la ligne à la corbeille, retire la trace et remet
  l’enveloppe à sa valeur d’avant, **seulement si** elle vaut encore la valeur relevée ; si quelqu’un l’a changée depuis,
  elle n’est pas touchée (« L’enveloppe a changé depuis le report : elle n’est pas remise. ») ; sans le droit de
  modifier le projet : « Enveloppe gardée : votre compte ne peut pas modifier le projet. ». Une ligne gardée (changée
  depuis le report, ou sans le droit de supprimer) garde aussi l’enveloppe relevée.
- **Limite** : si deux postes reportent la même demande avant de s’être synchronisés, chacun relève l’enveloppe ; la
  seconde hausse se voit à la synchronisation et se corrige à la main sur la fiche du projet.
- **Effet d’une économie approuvée** (décision du propriétaire, D-290 : au choix de la personne) : sur la rangée d’une économie
  approuvée, la phrase « Impact sur le coût négatif (économie) : montré, jamais reporté. » reste, et **Choisir l’effet** ouvre un panneau
  à trois choix. **Constater plus tard** est coché par défaut : rien n’est écrit (« Rien n’est écrit : l’économie reste à constater plus
  tard. »). **Libérer** baisse l’enveloppe du projet du montant de l’économie ; vous choisissez la ligne qui porte la trace de l’effet, et
  son prévu ne change pas, sauf si vous cochez **Baisser aussi le prévu de …** (case décochée par défaut). Une économie de 500 €, une
  enveloppe de 11 000 € et une ligne « Licences » prévue à 2 000 € donnent « Enveloppe : 11 000 € → 10 500 € » et, case cochée,
  « B-1 Licences : prévu 2 000 € → 1 500 € ». Si cette ligne est répartie par année, l’aperçu annonce le signal « Répartition supérieure
  au prévu » que la rubrique **Budget** montrera ; la répartition n’est pas changée. **Réaffecter** baisse le prévu d’une ligne qui couvre
  l’économie et monte d’autant une autre ligne existante ; l’enveloppe et le prévu total ne changent pas. L’aperçu dit chaque montant avant
  toute écriture ; seul **Confirmer l’effet** écrit. Aucun montant ne devient négatif : **Libérer** n’est pas offert sans enveloppe dans
  la méthode, avec une enveloppe non saisie, sans le droit de modifier la fiche du projet, ou avec une enveloppe inférieure à l’économie,
  et la page dit pourquoi ; un prévu ne baisse que s’il couvre l’économie. La demande garde une trace de chaque écriture : si une écriture
  échoue en cours, la page dit ce qui a été écrit et la décision le montre ; un second effet est refusé tant qu’une trace existe (« Effet
  déjà posé (…) »), et la même trace refuse le report au budget de cette demande. **Annuler**, aussitôt après le geste, remet ce qui a été
  écrit, retire les traces et remet l’enveloppe si elle n’a pas changé depuis ; une ligne modifiée depuis l’effet est gardée, avec ses
  traces et l’enveloppe, et la page le dit. Si la fiche du projet a changé entre l’aperçu et la confirmation, rien n’est écrit. Le bouton
  n’apparaît que si vous pouvez modifier les éléments et créer des liens dans le projet ; sinon la page dit pourquoi, et l’économie reste à
  constater plus tard. Limite : après une relance, l’effet ne s’annule plus depuis cette page ; deux postes peuvent poser un effet sur la
  même économie avant de se synchroniser.

## Clôturer, archiver, rouvrir

Onglet **Fiche projet** : le panneau de clôture liste les contrôles (par exemple « Aucune action ne reste ouverte. »).
**Clôturer le projet…** demande un **Bilan de clôture**. Le projet clôturé passe **en lecture seule** et reste
consultable (filtre « Clôturés » de la liste des projets).

![Projet clôturé](images/13-cloture.webp)

**Rouvrir le projet…** demande un motif, inscrit à l’historique. **Archiver** retire le projet de la liste courante
(filtre « Archivés ») ; **Sortir des archives** le fait revenir.
