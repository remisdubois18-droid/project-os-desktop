# 15. Communications

Cas d’usage : UC-23 à UC-25, UC-32. [Retour au sommaire](README.md)

**État (source : `STATUS.md`, commit `a7e7ec32`)** : livré par les chantiers COM-1a et COM-1b et reporté au tableau
d’état du dépôt aux lignes UC-23 à UC-25 et UC-32 (rien n’est annoncé ici comme terminé). Preuves : essais unitaires
et d’intégration ; parcours e2e `communications.spec.ts` sous Linux (presse-papiers lu côté principal) ; la réplication
des modèles entre deux postes n’est prouvée qu’en intégration (essai à deux postes en processus, aucun e2e, aucun essai
sur deux postes réels). Non vérifié : le collage dans Outlook, Teams et Word réels ; les 16 modèles standard sont des
brouillons à valider par le propriétaire.

## À quoi ça sert

L’onglet **Communications** d’un projet prépare des textes **prêts à copier** : point d’avancement, relance, alerte de
retard, alerte de risque, demande de décision, compte rendu. Vous choisissez un modèle, l’application remplit les valeurs
réelles du projet, vous cliquez sur **Copier**, puis vous collez dans votre messagerie, Teams ou Word.

L’application ne planifie rien. L’envoi par courriel est **possible mais facultatif** (voir « Envoyer par courriel ») :
toujours après l’aperçu exact du message et votre accord ; sans messagerie reliée, **Copier** suffit.

## Modèles standard et modèles à vous

- **Modèle standard** → **Ajouter ce standard** copie un modèle dans le projet ; vous le modifiez ensuite librement. Les
  **16 standards** fournis sont génériques et **proposés à titre de brouillon** : ils ne sont pas une règle. Ce sont :
  Point d’avancement, Compte rendu de réunion, Demande de décision, Relance d’éléments en retard, Alerte de retard,
  Alerte de risque, Convocation de réunion, Ordre du jour, Demande d’information, Lancement de projet, Clôture d’étape,
  Clôture de projet, Bilan mensuel, Changement de planning, Escalade, Remerciements et fin de mission.
- **Nouvelle communication** crée un modèle vide. **Archiver** le retire de la liste (case **Afficher les archivées**).
- Un modèle = un **titre** (pour le retrouver), un **objet** et un **corps**. Dans le corps, `## ` devant une ligne fait un
  intertitre, `- ` une puce, et `{{nom}}` est remplacé par une valeur du projet. **Insérer une valeur** propose la liste.

Valeurs disponibles : projet, étape, date, auteur, avancement, retards, éléments bloqués, décisions attendues, prochaine
réunion, prochaine action, responsable, retards du responsable, risques ouverts, réunion, version et sections du compte rendu.

## Valeurs absentes

Une valeur qui n’existe pas (pas de réunion à venir, auteur inconnu, risques non configurés…) est écrite **« à compléter »**
dans le texte copié et signalée au-dessus de l’aperçu : l’application n’invente jamais de valeur. Une liste vide mais connue
(aucun retard) s’écrit « Aucun élément en retard. ».

## Relance et compte rendu

- **Relance** : choisissez le **Responsable à relancer** ; le texte reprend ses seuls éléments en retard.
- **Compte rendu** : choisissez la réunion ; le texte reprend la **dernière version publiée** du compte rendu, section par
  section, telle quelle. Ce module ne génère pas de compte rendu : publiez-le d’abord dans l’onglet Réunions.

## Choisir le format puis copier

| Format | Ce qui est copié |
|---|---|
| Texte brut | Le corps, intertitres en clair, puces « - » |
| Mail (objet + corps) | « Objet : … » puis le corps |
| Teams (Markdown simple) | Objet et intertitres en gras (`**…**`), puces « - » |
| Word (mise en forme riche) | Texte et HTML ensemble : intertitres, listes à puces, collage mis en forme dans Word |

La copie est faite par l’application elle-même (pas par la page). Le texte copié est celui de l’aperçu, enregistré ou non.

## Envoyer par courriel

À côté de **Copier**, **Envoyer par courriel** ouvre une boîte d’envoi. Le texte envoyé est celui du format
**Mail (objet + corps)**, aux valeurs réelles du projet, quel que soit le format de copie choisi.

1. **Voie d’envoi** : la **messagerie du projet** (compte SMTP relié au projet, page Connecteurs) ou **votre compte
   Outlook** (Microsoft 365, connecté sur ce poste), selon ce qui est relié et permis. S’il y a deux voies, vous choisissez.
   Aucune autre voie : ce sont celles de la page Connecteurs. Sans aucune, la boîte le dit : « Aucune messagerie reliée à
   ce projet ni compte Outlook connecté : voyez la page Connecteurs. »
2. **Destinataires** : adresses complètes, séparées par des virgules, saisies à chaque envoi.
3. **Compte rendu joint** (Outlook seulement) : si la communication cite une réunion dont le compte rendu est publié,
   vous pouvez joindre sa dernière version publiée, en document Word ou en page web. Rien n’est joint d’office.
4. **Voir le message exact** : le message est préparé par l’application tel qu’il partira. L’objet et le texte sont relus
   dans ce message, puis le message exact est montré (une pièce jointe y est résumée, jamais affichée en entier).
5. Cochez la case d’accord, puis **Envoyer**. Sans la case, rien ne part. Changer la voie, un destinataire, le texte ou la
   pièce efface l’aperçu et l’accord : il faut revoir le message.

L’envoi est refusé avant tout aperçu si l’objet est vide ou s’il reste une valeur « à compléter » (la liste est donnée ;
**Copier** reste possible).

Limites : les adresses saisies **ne sont gardées nulle part par l’écran** (boîte refermée puis rouverte : champ vide) ; la
**trace** d’un envoi (destinataires et objet, jamais le texte) est celle de la voie employée : celle de la messagerie du
projet suit le projet d’un poste à l’autre, comme aujourd’hui. Avec la messagerie du projet, le compte rendu ne se joint
pas encore (étape suivante prévue). Essais faits contre des serveurs de messagerie et un service Microsoft 365 **simulés**
seulement, jamais contre un serveur réel.

## Droits

Lire et copier les communications d’un projet demande de pouvoir **lire** le projet ; en créer, copier un standard, modifier
ou archiver demande le droit de **modification** du projet. Sans ce droit, les boutons d’écriture n’apparaissent pas.

- Envoi par courriel : la messagerie du projet n’est proposée qu’à qui peut préparer **et** envoyer un message par elle
  (droit de nature administration, en équipe) ; Outlook, qu’à qui peut envoyer un courriel Microsoft 365 pour ce projet,
  depuis son propre compte. Une voie non permise n’est pas proposée, et la boîte ne provoque aucun refus au Journal.

## Limites connues

- **Synchronisation entre postes (COM-1b)** : les communications d’un projet, donc les modèles que vous y avez ajoutés
  ou modifiés, suivent le projet d’un poste à l’autre par la synchronisation d’équipe, avec les droits du projet
  (lecture pour consulter et copier, modification pour écrire). Essai à deux postes passé ; non essayé avec des postes réels.
- Le collage dans Outlook, Teams et Word réels n’a pas été essayé ici : à vérifier sur votre poste.
- Aucun modèle commun à plusieurs projets pour l’instant : la synchronisation se fait projet par projet (la base prévoit
  un `project_id` vide, mais aucun écran n’en crée ; décision ouverte).

## Rapport d’avancement ou de comité

Le modèle standard **Rapport d’avancement ou de comité** reprend le dernier **point d’avancement** du projet (onglet
« Points d’avancement », voir le [chapitre 4](04-projets-vues.md)) : sa **météo** (`{{meteo}}`, symbole, mot et date du
point) et son commentaire (`{{meteo_commentaire}}`), ce qui a été **fait depuis le point précédent** (`{{fait_depuis}}` :
éléments terminés, nouveaux, annulés, échéances déplacées ; « Premier point : rien à comparer. » pour le premier), puis
l’avancement, les retards, les éléments bloqués, les **écarts** (`{{ecarts}}` : dates qui ont bougé depuis la dernière
référence, totaux prévu, engagé et réalisé du budget au jour du point), les risques ouverts, les décisions attendues et les
prochaines échéances (prochaine action, prochaine réunion). C’est un brouillon neutre, à adapter comme les autres.

Ces quatre valeurs sont calculées par le logiciel à partir des points enregistrés, jamais saisies ici ; sans point, elles
restent « à compléter ». Chacun n’y voit que les éléments qu’il peut lire, et les écarts seulement s’il peut lire la
référence ou le budget.

Depuis un point, **Préparer le rapport** ouvre cet onglet : choisissez le modèle (ou votre copie) dans la liste.
**Exporter en Word** écrit le rapport du point dans un fichier `.docx`, à l’endroit que vous choisissez hors du dossier de
l’espace ; si votre projet a sa propre copie du modèle, c’est elle qui est utilisée.

Limites : l’onglet ne s’ouvre pas encore directement sur ce modèle ; le PDF du rapport viendra avec l’impression commune ;
dans le fichier Word, les jours de retard sont comptés du lundi au vendredi (le calendrier de l’équipe n’y est pas lu) ;
les écarts de dates comparent la référence à l’état actuel du projet, pas à l’état du jour du point.
