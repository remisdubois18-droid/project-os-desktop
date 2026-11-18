# Ordre du jour : les décisions qui vous restent

Pour notre point du 18 novembre 2026 au matin. État relu le 18 novembre 2026 sur la version envoyée `a94222fe`.

## État du produit

- **Version envoyée** : `a94222fe` (D-252), sur les quatre branches. Vérification complète sous Linux : 17 294 essais réussis, un seul échec, connu (preuve ODB, point 5 ci-dessous) ; 669 parcours à l’écran réussis, aucun échec.
- **Fait cette nuit** : D-251 (vos deux réponses : une sauvegarde faite à la main compte pour le rappel ; l’annulation reste comme elle est) et D-252 (la barre d’avancement dit « Sauvegarde programmée »). Pour chaque tranche : essais d’abord en échec puis réussis, relecture adverse, vérification complète.
- **Plus rien n’avance sans vous** : toutes les tranches qui ne dépendaient d’aucune de vos décisions sont faites. Restent les décisions ci-dessous et les zones en pause (synchronisation, connecteurs, grille des droits).
- **Pas encore prouvé** : UC-42 attend votre recette à la main sous Windows ; les changements de la nuit n’ont tourné que sous Linux.

## En bref

- **42 points sont encore ouverts.** **8** sont à trancher avant la diffusion. Les **34** autres peuvent attendre.
- Il y a aussi **13 choix d'ORCH déjà appliqués**. Ils restent valables tant que vous ne dites rien. Vous pouvez les confirmer ou les renverser.
- Ne sont pas comptés : **5 points** qui ne servent qu'à la reprise des zones en pause (synchronisation, connecteurs, grille des droits), et **9 points** sans objet ou déjà faits (liste en fin de document, avec la preuve).
- Dans chaque ligne, « Recommandation » reprend mot pour mot ce qui est écrit dans la source. Quand la source n'en donne pas, la ligne dit « aucune recommandation écrite ».

---

## 1. À trancher avant la diffusion (8)

1. **Nom définitif du produit et signature de l'installateur.** « Project OS » n'est qu'un nom de test. Quel sera le vrai nom, et comment signer l'installateur ? — Options : certificat acheté dans le commerce ; service de signature ; signature interne de la DSI. Vous avez déjà décidé : aucun achat de certificat, et une diffusion de test restreinte sans signature (7A). — Recommandation : aucune recommandation écrite. (Source : DECISIONS_OUVERTES (a) n° 1 ; D-28 ; R-24)
2. **Noms de marque des méthodes prêtes à l'emploi** (PRINCE2®, ITIL®, PMBOK®, AgilePM®, SAFe®). Peut-on livrer des méthodes « inspirées de » ces marques ? — Options : (a) faire relire le point par un juriste ; (b) les livrer sous un nom générique, sans marque ; (c) les livrer telles quelles, en acceptant le risque par écrit. — Recommandation : (a) avant toute diffusion au-delà de vous ; (b) en repli sans risque. (Source : DECISIONS_OUVERTES (a) n° 2 ; Q2 ; `docs/juridique/POINTS_A_VALIDER_LICENCE.md` n° 20)
3. **Numéro de version.** Le produit porte toujours le numéro 0.9.0 (vérifié le 18/11). — Options : (a) 0.10.0 ; (b) 1.0.0 après l'essai sous Windows ; (c) 0.9.1. — Recommandation : (a) tout de suite, puis (b) une fois faites votre recette sous Windows et l'essai par une personne non informaticienne. (Source : DECISIONS_OUVERTES (a) n° 3 ; Q7)
4. **Mise à jour des briques logicielles** (Electron, React, Vite). Il y a 9 alertes, toutes dans l'outil qui fabrique le produit et aucune dans ce qui est livré. Vérifié le 18/11 : rien n'a été mis à jour. — Options : (a) faire un lot de mises à jour, avec un essai sous Windows ; (b) attendre la prochaine version de l'outil qui fabrique l'installateur ; (c) ne rien faire. — Recommandation : (a), avant la diffusion, sur Windows 11. À savoir : l'option (a) demande une nouvelle recette Windows payante, alors que plus aucune n'est demandée aujourd'hui. (Source : DECISIONS_OUVERTES (a) n° 4 ; Q6 ; `docs/studio/AUDIT_DEPENDANCES_SM34.md`)
5. **Preuve de l'import des bases ODB** (LibreOffice Base). Cette preuve ne peut être faite que sur une machine Debian 13. C'est le seul essai qui échoue encore, à chaque vérification complète (la dernière est D-250). — Options de Q10 : (a) ne plus exiger la preuve en dehors de Debian 13, et l'écrire ; (b) faire la preuve sur une machine Debian 13 avant la diffusion ; (c) retirer l'import ODB de la liste des formats couverts. La fiche ODB propose d'autres options : A, règle stricte (état actuel) ; B, règle souple, comme pour Access ; C, machine Debian 13 dédiée. — Recommandation : selon Q10, (b) si une machine Debian 13 est disponible, sinon (a) ; selon la fiche ODB, B pour la règle et C pour la preuve. (Source : DECISIONS_OUVERTES (a) n° 5 ; Q10 ; D-215 ; `docs/formats/ODB.md`)
6. **Votre recette à la main sous Windows 11 : sur quelle version, et à quelle condition ?** La règle 12B dit : « après la qualification de l'installateur ». Il reste à confirmer ce que veut dire « qualifiée ». La lecture proposée : une recette automatique complète réussie sur cette même version. — Options, telles qu'écrites le 17/10 : recetter l'ancienne version `644fd500`, qui remplit la condition mais précède beaucoup de changements ; ou attendre une recette complète réussie sur une version plus récente. — Recommandation : aucune recommandation écrite. **Faits plus récents (vérifiés)** : le problème de facturation GitHub est réglé dans les faits. La troisième recette (17/11) a réussi tous les parcours à l'écran et l'installation, mais 37 essais ont échoué. Ces essais étaient écrits pour Linux. Ils ont été corrigés, puis rejoués avec succès aux recettes 4 à 7, mais seulement eux. Le code du produit a encore changé depuis (D-240, D-250, D-251). **Ma lecture (supposition)** : depuis octobre, aucune version récente n'a passé une recette automatique complète, avec ses trois parties réussies d'un coup. (Source : DECISIONS_OUVERTES (a) n° 6 ; règle 12B ; D-238 à D-246 ; `docs/VERIFICATION_WINDOWS.md` §2)
7. **Essai du Studio par une personne non informaticienne.** — Options : (a) une séance de 45 minutes, avec le guide du Studio ; (b) le reporter après la livraison. — Recommandation : (a), avant la diffusion : c'est la seule preuve que le Studio est facile à utiliser. (Source : DECISIONS_OUVERTES (a) n° 7 ; Q9)
8. **Méthodes de référence nouvelle version** (AgilePM, SAFe, et la version 2.0.0 des six autres). Faut-il les montrer d'office dans la galerie ? — Options : (a) oui, d'office ; (b) les laisser derrière « Plus d'options » jusqu'à ce qu'une personne relise leur contenu ; (c) ne rien changer. — Recommandation : (b) tant que personne ne les a relues, puis (a). (Source : DECISIONS_OUVERTES (a) n° 8 ; Q5 ; ARB-R-11 ; D-212)

---

## 2. Peut attendre (34)

### Méthodes et étapes (13)

1. **Une question rendue obligatoire par une règle de la méthode doit-elle bloquer le passage à l'étape suivante ?** — Options : (a) ne jamais bloquer (état actuel) ; (b) bloquer tant qu'elle est vide, avec une exception justifiée possible ; (c) la montrer comme « à vérifier », sans bloquer. — Recommandation : (c). (Source : DECISIONS_OUVERTES (b) n° 2 ; Q3)
2. **Une réunion tenue pendant une autre étape compte-t-elle, comme le fait un document ?** — Options : (a) oui (état actuel) ; (b) non. — Recommandation : (a). (Source : (b) n° 4 ; Q4-2 ; D-198)
3. **Quand on retire un point d'une méthode, ses réunions et ses documents en sont détachés sans que l'écran le dise.** — Options : (a) prévenir avant et demander confirmation ; (b) refuser tant que le point a des réunions ou des documents. — Recommandation : (a). (Source : (b) n° 5 ; Q4-3 ; D-198, D-201)
4. **Une méthode importée qui se déclare « issue » d'une autre reprend les modèles de celle-ci sans rien demander.** — Options : (a) demander confirmation à l'import ; (b) garder. — Recommandation : (b), puis (a) si l'import depuis un autre espace devient courant. (Source : (b) n° 6 ; Q4-4 ; D-200)
5. **Retirer une option, ou changer le type d'une question qu'une règle utilise.** Aujourd'hui c'est accepté avec un avertissement, et la règle ne fait plus rien. — Options : (a) refuser, comme on refuse déjà de retirer la question ; (b) garder l'avertissement. — Recommandation : (a). (Source : (b) n° 7 ; Q4-5 ; D-201)
6. **SAFe : seule la coordination de base est prévue, pas le niveau « programme ».** — Options : (a) garder ; (b) lancer l'étude du niveau programme. — Recommandation : (a) ; (b) serait un lot à part. (Source : (b) n° 9 ; Q4-7 ; D-206)
7. **Un projet prêté (copie en lecture seule) peut encore changer de version de méthode, ou annuler ce changement.** — Options : (a) l'interdire ; (b) garder cette limite. — Recommandation : (a). (Source : (b) n° 12 ; Q4-10 ; D-206)
8. **Validation de la méthode de pilotage d'exemple.** — Options : aucune écrite. — Recommandation : aucune recommandation écrite. (Source : (b) n° 14 ; `docs/STATUS.md` UC-19)
9. **Pack de méthode SCR-P** (réserve, remarque, catégories d'acteurs du pack DSI, dérogation). Il reste un brouillon non validé. — Options : aucune écrite. — Recommandation : aucune recommandation écrite. (Source : (b) n° 15 ; D-36)
10. **Comment compter les « éléments liés » d'une condition de passage ?** Règle actuelle : les éléments supprimés ne comptent pas ; tous les autres comptent, même ceux que le compte ne peut pas lire. Qui a le droit de régler cette condition est déjà tranché (D-37). — Option écrite : la règle actuelle, « à confirmer par le propriétaire ». — Recommandation : aucune recommandation écrite. (Source : (b) n° 16 ; D-37 ; `docs/chantiers/SCR-A1-condition-objets-lies.md`)
11. **Retirer une étape qui attend des documents ou des réunions.** L'écran prévient avant. Ensuite, ces éléments restent sans étape et bloquent la publication. — Options : (a) les retirer avec l'étape ; (b) les rattacher à l'étape de clôture ; (c) garder le blocage actuel. — Recommandation : aucune recommandation écrite. (Source : « Ajoutés par l'audit » n° 1 ; D-219 ; `docs/chantiers/AUD-1-STUDIO.md`)
12. **Les méthodes fournies (qu'on ne peut pas modifier) contiennent des textes avec « (s) ».** — Options : (a) publier une version corrigée ; (b) les garder telles quelles. — Recommandation : aucune recommandation écrite. (Source : « Ajoutés par l'audit » n° 8 ; D-219)
13. **Un projet passé à une nouvelle version de méthode se voit proposer « Examiner la migration vers 1.0.0 » à côté de « Annuler la migration ».** — Options : (a) garder les deux ; (b) ne proposer que l'annulation, tant qu'elle reste possible. — Recommandation : aucune recommandation écrite. (Source : « Vague 3 » n° 3 ; D-221)

### Documents et modèles (6)

1. **Un modèle de document a plusieurs versions publiées : laquelle sert au contrôle ?** — Options : (a) celle que le projet utilise ; (b) la plus récente. — Recommandation : (a). (Source : (b) n° 3 ; Q4-1 ; D-196)
2. **Un point rattaché à un document mais pas appliqué n'est jamais contrôlé, alors que l'écran affiche « demandé pour … ».** — Options : (a) changer le texte de l'écran ; (b) contrôler quand même. — Recommandation : (a). (Source : (b) n° 8 ; Q4-6 ; D-201)
3. **Un document prévu pour la fin du projet ouvre l'onglet des étapes, sans montrer où il se trouve.** — Options : (a) ouvrir plutôt « Champs du projet » ou la clôture ; (b) garder. — Recommandation : (a), avec un petit lot de code. (Source : (b) n° 10 ; Q4-8 ; D-210)
4. **En équipe, un poste qui n'a pas encore reçu le fichier d'un modèle verrait la publication refusée (« modèle abîmé »).** Ce cas n'a jamais été reproduit. — Options : (a) le reproduire avant de décider ; (b) distinguer « absent » et « abîmé ». — Recommandation : (a), sur deux postes réels. (Source : (b) n° 11 ; Q4-9 ; D-210)
5. **Présentations : écarts du type « donnée de référence modifiée ».** — Options : créer un nouveau type d'échange dans le code ; ou garder la limite déjà indiquée à l'écran. — Recommandation : aucune recommandation écrite. (Source : (b) n° 17 ; `docs/chantiers/FIN-D-FORMATS.md`, Demande 1)
6. **Quand le « Dossier des documents » est absent, rien ne prévient à l'ouverture de l'espace.** — Options : (a) afficher un bandeau à l'ouverture (fonction nouvelle) ; (b) garder. — Recommandation : aucune recommandation écrite. (Source : « Vague 3 » n° 1 ; D-221)

### Équipe et postes (2)

1. **Vous quittez un poste, puis vous rejoignez l'équipe dans un dossier neuf : le code de votre compte, déjà posé sur ce poste, est redemandé.** — Options : (a) garder ; (b) proposer d'en poser un nouveau. — Recommandation : aucune recommandation écrite. (Source : « Vague 3 » n° 4 ; D-221)
2. **La touche Échap ne referme pas l'assistant « Rejoindre une équipe ».** L'ajouter serait une fonction nouvelle. — Options : (a) l'ajouter ; (b) garder. — Recommandation : aucune recommandation écrite. (Source : « Vague 4 » n° 4 ; D-224)

### Écrans et textes (7)

1. **Thème sombre.** Le plan en prévoit un ; l'application n'a qu'un thème clair. — Options : (a) créer un thème sombre, dans un lot à part ; (b) retirer cette exigence du plan et le dire dans les notes de version ; (c) garder le thème clair, sans rien promettre. — Recommandation : (b), tant que personne n'en a besoin. (Source : (b) n° 1 ; Q1 ; D-210)
2. **Des numéros techniques s'affichent en bas du détail d'un événement du Journal.** — Options : (a) les replier sous « Détails techniques » ; (b) les garder, car ils aident l'assistance. — Recommandation : aucune recommandation écrite. (Source : « Vague 3 » n° 2 ; D-221)
3. **« Mon travail » ne montre pas les actions dues aujourd'hui** (il n'a que l'encart « En retard »). — Options : (a) garder ; (b) ajouter « À faire aujourd'hui ». — Recommandation : aucune recommandation écrite. (Source : « Vague 3 » n° 5 ; D-221)
4. **Dans le Journal, la colonne « Action » des réunions dit seulement « Réunion ».** — Options : (a) un libellé par action ; (b) garder. — Recommandation : aucune recommandation écrite. (Source : « Vague 3 » n° 6 ; D-221)
5. **Le bandeau du coffre à mots de passe emploie encore des mots techniques dans trois de ses états** (« applicatif », « secrets du poste », « risque … tracé »). — Options : (a) les réécrire, comme l'état « aucun coffre » ; (b) garder. — Recommandation : aucune recommandation écrite. (Source : « Vague 4 » n° 1 ; D-224)
6. **Textes des listes vides et des refus d'import** (par exemple « Aucun projet actif pour l'instant… »). Ils sont déjà en place. — Options : les garder ou les reformuler. — Recommandation : aucune recommandation écrite. (Source : « Vague 4 » n° 3 ; D-224)
7. **Un modèle d'interface d'équipe peut être publié deux fois sous le même nom, et aucun écran ne permet de retirer un modèle publié.** — Options : (a) refuser le doublon de nom ; (b) ajouter « Retirer » (fonction nouvelle) ; (c) garder. — Recommandation : aucune recommandation écrite. (Source : « Ajoutés par l'audit » n° 7 ; D-219)

### Autres (6)

1. **Deux projets peuvent avoir des codes qui ne diffèrent que par les majuscules ou les accents** (« AL » et « al », « É1 » et « é1 »). — Options : (a) les comparer sans tenir compte des majuscules ni des accents (attention : des codes existants se ressemblent peut-être déjà) ; (b) garder la règle actuelle. — Recommandation : aucune recommandation écrite. (Source : « Ajoutés par l'audit » n° 2 ; D-219)
2. **Deux colonnes d'un tableau peuvent avoir des noms qui ne diffèrent que par les majuscules ou les accents** (« Doublon » et « doublon »). — Options : (a) refuser ces noms ; (b) garder (les doublons sont permis). — Recommandation : aucune recommandation écrite. (Source : « Ajoutés par l'audit » n° 9 ; D-219)
3. **Pièce jointe : le programme accepte n'importe quel chemin de fichier du poste** (normalement, ce chemin vient de la fenêtre de choix de fichier). — Options : (a) contrôler d'où vient le fichier, pour toutes les pièces jointes ; (b) garder (l'application est locale et a les mêmes droits que la personne). — Recommandation : aucune recommandation écrite. (Source : « Ajoutés par l'audit » n° 3 ; D-219)
4. **Quand l'ouverture d'un espace échoue, l'espace déjà ouvert a été fermé avant, et il n'est pas rouvert au lancement suivant.** — Options : (a) garder l'espace en cours ouvert tant que le nouveau n'est pas ouvert ; (b) garder le comportement actuel. — Recommandation : aucune recommandation écrite. (Source : « Ajoutés par l'audit » n° 5 ; D-219)
5. **Confidentialité : la trace des assistants garde le titre, l'échéance et le responsable écrits par l'IA.** — Options : (a) n'y garder que des nombres et des codes ; (b) garder, car c'est utile pour comprendre une proposition. — Recommandation : aucune recommandation écrite. (Source : « Ajoutés par l'audit » n° 6 ; D-219)
6. **Assistants (question Q-AP-9) : quand on retire son droit à une personne, l'assistant continue-t-il pour les autres, avec le conseil de changer la clé chez le fournisseur ?** — Options : 1, il continue, avec le conseil ; 2, il continue, sans le conseil. — Recommandation : 1 (oui). La source précise que la question n'a pas été posée, qu'elle ne bloque rien, et qu'il ne faut la poser que si la tranche T19 démarre (non engagée). (Source : (b) n° 19 ; D-48 ; `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` Q4)

---

## 3. Choix d'ORCH déjà appliqués, à confirmer ou renverser (13)

Ils sont en place. Ils restent ainsi tant que vous ne dites pas autre chose. Rien n'est irréversible.

1. **Code de connexion en équipe** : (O3) seul le passage en équipe rend un code obligatoire ; (O6) le droit « Modifier ou désactiver un compte » suffit pour lever cette obligation ; (O7) une ancienne case décochée est lue comme « absente ». — Recommandation : celle d'ORCH (confirmer). (Source : (b) n° 18 ; D-52)
2. **Invitation et clé de récupération** (choix D-A à D-G) : l'administrateur ne choisit plus le code d'un autre compte ; une clé de récupération par poste ; une invitation valable 72 heures par défaut, et jusqu'à 30 jours au choix ; un code d'au moins 6 caractères à la première pose ; la clé est proposée au passage en équipe, et « plus tard » est permis avec un bandeau permanent ; etc. — Recommandation : celle d'ORCH (confirmer). (Source : (b) n° 18 ; D-53 ; `docs/conception/INVITATION_ET_CLE_RECUPERATION_2026-10-27.md` §6)
3. **Conflit entre deux postes** : « le point gagne, en le disant ». Une personne arbitre ; le dernier qui écrit ne l'emporte jamais en silence. — Recommandation : celle d'ORCH (confirmer). (Source : (b) n° 18 ; D-48)
4. **Documents entre deux postes** : une version écrite en même temps qu'une autre est refusée, avec une reprise proposée ; un poste trop ancien affiche « ce poste doit être mis à jour ». — Recommandation : celle d'ORCH (confirmer). (Source : (b) n° 18 ; D-51)
5. **Fermeture de la fenêtre** : toute saisie non enregistrée (fiche, assistant de nouveau projet, « Personnaliser le menu ») fait maintenant apparaître « Quitter sans enregistrer ? ». Avant, seul le brouillon du Studio le faisait. — Options : confirmer ; ou revenir à la seule garde du Studio. — Recommandation d'ORCH : confirmer. (Source : « Ajoutés par l'audit » n° 10 ; D-219)
6. **Libellés des liens dans le Journal** : « lien », « dépendance », « issu de la réunion », « décision prise en réunion ». — Options : confirmer, ou donner d'autres libellés. — Recommandation : celle d'ORCH. (Source : « Vague 3 » n° 8 ; D-221)
7. **Messages simplifiés sans vous demander** : le bandeau « Migration impossible en l'état » est montré comme une information et non comme une erreur ; les refus d'import (fichier qui contient des « octets nuls », « archive ZIP attendue ») sont réécrits en mots simples. — Options : confirmer, ou revenir à l'état d'avant. — Recommandation : celle d'ORCH. (Source : « Vague 3 » n° 9 ; D-222)
8. **« Voir mes projets clôturés ou archivés » ouvre « Projets » sur le filtre « Tous ».** — Options : confirmer, ou choisir un autre filtre. — Recommandation : celle d'ORCH. (Source : « Vague 4 » n° 2 ; D-224)
9. **Changement du « Dossier des documents » quand un élément est refusé** : rien n'est lu ni écrit dans cet élément ; le reste est copié et vérifié ; l'ancien dossier n'est jamais vidé. Si un document risque de manquer, le réglage ne change pas, sauf si vous cochez « Changer quand même ». — Options : (a) cette conduite ; (b) changer sans demander, avec la liste des refus ; (c) ne jamais changer tant qu'un élément est refusé. — Recommandation : (a). (Source : « Moment A de D-234 » n° 1 ; D-234)
10. **Un disque monté sans lettre dans le nouveau « Dossier des documents »** : il est refusé seul, et vous gardez le choix (« Changer quand même », puis l'autoriser). — Options : (a) cette conduite ; (b) le refuser, sans possibilité de lever le refus. — Recommandation : (a). (Source : « Moment A de D-234 » n° 2 ; D-234)
11. **Le risque rare que vous avez accepté pour l'import d'un modèle (point 15)** : vaut-il aussi pour l'import d'un document et pour le changement de dossier ? — Options : (a) oui ; (b) ajouter un composant compilé (nouvelle dépendance, avec sa licence à évaluer). — Recommandation : (a). (Source : « Moment A de D-234 » n° 3 ; D-234)
12. **Ce que veut dire « tout compte du poste »** : tout compte actif choisi sur ce poste peut autoriser le dossier. Un poste où aucun compte n'est choisi, ou un compte désactivé, ne le peut pas. — Options : (a) confirmer ; (b) l'ouvrir aussi au poste sans compte choisi. — Recommandation : (a). (Source : « Moment A de D-234 » n° 4 ; D-234)
13. **Retirer une autorisation** : tout compte actif du poste peut retirer une autorisation, même posée par un autre compte, et voir la liste des dossiers. — Options : (a) confirmer ; (b) réserver le retrait aux comptes qui peuvent modifier l'espace. — Recommandation : (a). (Source : « Moment A de D-234 » n° 5 ; D-234)

Pour mémoire, non compté parce que le point est marqué « Répondu » : en répondant au point 3 de la section D-226, ORCH a lu votre réponse ainsi : le lecteur OneNote sous Windows est préparé pour les essais, mais il n'est pas activé dans le produit. Cette lecture reste à corriger si vous l'entendez autrement. (Source : section D-226 n° 3 ; D-227)

---

## 4. Pour la reprise des zones en pause (5, non comptés)

Vous avez décidé le 12/11 de laisser ces zones en pause (« non on reste sur le périmètre qui n'était pas en pause », D-214). Rien n'est à décider tant qu'elles ne reprennent pas.

1. **Grille complète des droits**, y compris ce que chacun voit par vue ou par champ. (Source : (c) ; D-214)
2. **Équipe complète** (documents, versions, imports et packs partagés entre postes ; écriture à plusieurs ; verrou). (Source : (c) ; D-214 ; Q8)
3. **Connecteurs par familles**, y compris la liste de départ. (Source : (c) ; D-214, D-216 ; R-26)
4. **Clore ou garder les sessions de domaine SD, CF, PIL, SEC, SAV** (question posée à ORCH). — Options : (a) les clore ; (b) les relancer plus tard ; (c) les laisser en pause. — Recommandation : (c), tant que vous n'avez pas décidé de la suite pour l'équipe, la synchronisation et les connecteurs. **Doute** : PIL, SEC et SAV ne font pas partie des zones mises en pause par D-214, et SAV a encore livré du travail le 17/11 (D-250). Cette ligne est donc en partie dépassée. (Source : (c) ; Q8)
5. **Textes à revoir avec la grille des droits** : un refus qui cite un nom technique (« (items.create) ») ; « accordée(s) » ; « dérogation tracée » ; le bouton « + Action » proposé à un compte en lecture seule, qui n'est refusé qu'après la saisie. (Source : « Vague 3 » n° 7 ; D-221)

---

## 5. Sans objet ou déjà fait (9) : à vérifier par vous

1. **Migration des secrets (quelle valeur l'emporte)** : tranché par vous le 13/11. Le coffre l'emporte et rien n'est jamais écrasé ; c'est appliqué. (Preuve : D-223 ; « Ajoutés par l'audit » n° 4, marqué « TRANCHÉ »)
2. **Validation des 16 modèles de communications standard** : vous les avez validés tels quels le 26/10, pour l'instant. Une relecture générale de tous les modèles et textes reste à planifier. Le tableau de suivi le confirme ; la ligne a été reprise par erreur dans la liste des décisions ouvertes. (Preuve : D-34 ; `docs/STATUS.md`, note « décisions depuis prises » ; (b) n° 13)
3. **Quatrième recette Windows** : accordée et faite. (Preuve : D-239, D-240 ; section D-238 n° 1)
4. **Cinquième recette Windows** : accordée et faite. (Preuve : D-241, D-242 ; section D-240 n° 1)
5. **Sixième recette Windows** : accordée et faite. (Preuve : D-243, D-244 ; section D-242 n° 1)
6. **Septième recette Windows** : accordée et faite. « Autoriser » un disque sans lettre a bien été éprouvé sous Windows réel, et plus aucune recette n'est demandée. (Preuve : D-245, D-246, en-tête du document (D-247) ; section D-244 n° 1)
7. **Rappel « Sauvegarde ancienne »** : vous avez choisi l'option (b). Une sauvegarde chiffrée faite à la main compte, et le rappel reste lié à une programmation. C'est appliqué et vérifié. (Preuve : D-251 ; « Sauvegarde programmée » n° 1)
8. **« Annuler » une opération lancée par un autre compte sur le même poste** : vous avez choisi l'option (a), garder tel quel. Rien à changer dans le produit. (Preuve : D-251 ; « Sauvegarde programmée » n° 2)
9. **Facturation du compte GitHub** : réglée dans les faits, puisque sept recettes ont tourné du 14 au 17/11. (Preuve : D-225 à D-246 ; (d), ligne barrée « réglé de fait »)

Aussi vérifié : dans la section « Ajoutés par la recette Windows unique » (D-226), les points 1 à 17 sont tous marqués « Répondu », « Ratifié » ou « pour information ». Il n'y a rien à reprendre.

---

## Annexe : ce que vous seul pouvez faire (ce ne sont pas des choix)

Rappel de la partie (d). Ces actions ne sont pas comptées comme décisions.

- Votre recette à la main sous Windows 11, avec un compte standard (parcours H1 à H20 ; essai du Studio d'environ 1 h 30).
- Les essais avec les vraies applications : Word, Excel, PowerPoint, Calc, Visio, Outlook, Teams, LibreOffice et OneNote sous Windows, Access.
- L'audio réel : un vrai micro ; la transcription locale mesurée en français sur un poste de 8 Go, puis le choix du modèle.
- Les vrais comptes : fournisseurs d'IA, Ollama, Nextcloud, agenda, messagerie, Redmine, GitLab, OpenProject, Azure DevOps.
- De vrais exports d'outils (Jira, Project, etc.), pour confirmer les noms de colonnes.
- Un essai sur deux vrais PC (synchronisation, invitation, partage, récupération).
- La mesure du Portefeuille sous Windows ; une machine Debian 13 si vous retenez l'option (b) du point ODB.
- Les licences et l'avis juridique (marques, écriture à plusieurs dans les fichiers Office).

---

## Notes de lecture : ce qui est vérifié, ce qui est supposé

- **Vérifié dans les sources** : chaque ligne ci-dessus a été relue dans `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` et `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md`. J'ai cherché une réponse dans `docs/DECISIONS.md` (de D-214 à D-250, et D-28, D-34 à D-37, D-48, D-51 à D-53, D-191) et dans `docs/STATUS.md`. Le numéro de version (0.9.0) et les versions d'Electron, React et Vite ont été relus dans le dépôt le 18/11.
- **Supposé** : la lecture du point 6 (aucune recette automatique complète réussie depuis octobre) ; le classement par thème ; la lecture du point Q-AP-9 (il ne se posera sans doute qu'après la reprise des zones en pause, puisque la tranche T19 vient après une tranche écartée pour cette raison, D-249).
- **Doutes** : la clôture des sessions PIL, SEC, SAV, en partie dépassée ; les choix 3 et 4 du chapitre 3 (conflits et documents entre postes), qui touchent la zone « équipe complète » en pause mais que la source range parmi les choix à confirmer ; le point « modèle abîmé », qui demande deux vrais postes et touche aussi le travail en équipe.
