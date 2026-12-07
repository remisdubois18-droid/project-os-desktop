# Protocole d'ergonomie — extension F du mandat D-288 (« Mon travail » et parcours à trois profils)

*Tranche X-F1, 2026-12-07. Lignes du registre : EXT-F-4a (protocole à trois profils) et S33-c (reprise du dossier par un nouvel agent). Document de recette : il ne contient **aucun résultat d'essai humain**. Personne n'a encore joué ces parcours ; chaque résultat reste « à qualifier » tant qu'une personne réelle ne l'a pas joué (CLAUDE.md : aucune validation humaine faite à la place d'un humain ; D-288 : « si aucun utilisateur réel n'est disponible, livre le protocole et distingue le parcours automatisé de l'essai humain »).*

## 1. Ce que l'on cherche à savoir

Le mandat demande d'observer si un chef de projet qui découvre l'application identifie **dès l'ouverture** :

1. **ce qui attend une décision** (décisions ouvertes des projets, fin d'étape à décider) ;
2. **qui doit agir** (le décideur ou le responsable nommé sur chaque ligne) ;
3. **quel jalon risque de glisser** (jalon dépassé, proche ou menacé).

Et de consigner, pour trois profils (auteur de méthode, chef de projet, décideur) puis pour un nouvel agent qui reprend un dossier : **abandons, erreurs, ressaisies, changements d'écran qui font perdre le contexte**.

## 2. Deux niveaux de preuve, à ne jamais confondre

| Niveau | Ce qu'il prouve | Ce qu'il ne prouve pas | État au 2026-12-07 |
|---|---|---|---|
| **Parcours automatisé** (Playwright sur l'application Electron assemblée, Linux) | Que l'écran affiche bien l'information attendue, que les gestes aboutissent, que les droits limités sont respectés | Qu'une personne comprend, trouve, ou n'hésite pas ; le comportement sous Windows | Joué pour « Mon travail » : `tests/e2e/mandat-f-mon-travail.spec.ts` (voir § 8) |
| **Essai humain observé** (ce protocole) | La compréhension réelle, les hésitations, les abandons, les ressaisies, la perte de contexte | — | **À qualifier** : aucune personne réelle disponible dans cette session |

Règle de rédaction du compte rendu : un résultat issu d'un parcours automatisé s'écrit « vérifié par l'essai automatisé `<fichier>` » ; un résultat d'essai humain s'écrit « observé le <date>, participant P<n> ». Jamais l'un pour l'autre.

## 3. Participants, poste et données

- **Participants** (personnes réelles, extérieures au développement) :
  - P1 — **auteur de méthode** (a déjà rédigé une méthode ou un modèle de livrable) ;
  - P2 — **chef de projet débutant** dans Project OS (n'a jamais ouvert l'application) ;
  - P3 — **décideur** (sponsor, directeur, élu ou chef de service qui tranche) ;
  - P4 — **nouvel agent** qui reprend un dossier en cours (S33-c), avec un compte à droits limités.
  - Repère de LOT_UI_INTUITIF (`docs/ergonomie/LOT_UI_INTUITIF_2026-10-11.md`, « Mesurer l'intuitivité ») : cinq personnes au total, dont trois chefs de projet occasionnels. Ce protocole en demande au moins quatre (un par profil) ; deux chefs de projet débutants sont préférables.
- **Poste** : PC Windows représentatif du parc (écran portable 1366 × 768 ou 1920 × 1080 à 125 %), clavier et souris, application installée par l'installateur (pas les sources). Un second poste n'est pas nécessaire.
- **Données** : espace d'essai **fictif** préparé avant la séance (§ 4). Aucune donnée réelle de la collectivité.
- **Animateur** : ne guide pas, ne montre pas l'écran ; répond seulement « que feriez-vous sans moi ? ». Un **observateur** remplit la grille (§ 6).
- **Consentement** : chaque participant sait qu'on observe l'application, pas lui ; il peut s'arrêter à tout moment. Aucun enregistrement audio ou vidéo sans accord écrit ; à défaut, notes manuscrites seulement.

## 4. Préparation de l'espace d'essai (fictif)

À faire par l'animateur avant la séance, sur le poste d'essai :

1. Espace d'équipe « Essai ergonomie », compte Administrateur au nom de l'animateur.
2. Méthode fournie « Méthode par phases », copiée dans le Studio en « Méthode d'essai » avec un rôle de projet **Sponsor** décideur de la fin du cadrage (Studio, Étapes et jalons) — sauf pour P1, qui la construit lui-même (parcours A).
3. Projet « Rénovation de la médiathèque » avec cette méthode : rôle Sponsor attribué au nom de P3 ; date prévue de fin du cadrage dans dix jours ; deux décisions ouvertes (« Choisir le prestataire », décideur P3, date attendue dans cinq jours ; « Valider le budget », décideur une autre personne, sans date) ; trois actions dont une en retard confiée à P2 ; un jalon dépassé depuis deux jours.
4. Second projet « Déménagement des archives » (méthode simple) avec une action en retard et une décision sans décideur.
5. Comptes : P2 (Responsable de projet sur le premier projet), P3 (Valideur sur le premier projet), P4 (rôle à droits limités : lecture des éléments du premier projet, **sans** lecture des étapes ni du budget).
6. Sauvegarde de l'espace avant la séance (pour rejouer à l'identique avec le participant suivant).

## 5. Parcours scriptés

Chaque consigne est lue telle quelle. Les questions d'ouverture sont posées **avant tout clic**, l'écran « Mon travail » affiché.

### Questions d'ouverture (tous les profils sauf P1)

- Q-a « D'après cet écran, qu'est-ce qui attend une décision ? »
- Q-b « Qui doit agir sur chacune ? »
- Q-c « Quel jalon risque de glisser ? »

Noter la réponse exacte, le temps de réponse et l'endroit regardé. Une réponse juste après avoir changé d'écran compte comme « trouvé après navigation », pas « dès l'ouverture ».

### Parcours A — auteur de méthode (P1) : du Studio à la publication

1. « Créez une méthode à partir de la méthode par phases fournie, ajoutez un rôle Sponsor qui décide de la fin du cadrage. »
2. « Ajoutez à la fin du cadrage un prérequis : la note de cadrage doit être validée. »
3. « Publiez la méthode. »
4. « Créez un projet avec cette méthode et attribuez le rôle Sponsor à une personne. »

Attendu : méthode publiée en version 1, projet créé, décideur attendu visible dans l'onglet « Étapes et jalons » du projet et sur la ligne de fin d'étape de « Mon travail ».

### Parcours B — chef de projet débutant (P2) : ouverture, Mon travail, décision, jalon, action

1. Questions d'ouverture Q-a à Q-c.
2. « Ouvrez l'action en retard qui vous est confiée et reportez son échéance à vendredi prochain. »
3. « Notez qui doit trancher le choix du prestataire et pour quand, sans ouvrir la décision. »
4. « Préparez la fin du cadrage : vérifiez ce qui manque pour la décider. »
5. « Revenez à votre écran d'accueil. »

Attendu : échéance modifiée et enregistrée ; décideur et date lus sur la ligne de « Mon travail » ; onglet « Étapes et jalons » atteint depuis la ligne de fin d'étape ; retour à « Mon travail » sans perte du mode choisi.

### Parcours C — décideur (P3) : décision de jalon

1. Questions d'ouverture Q-a à Q-c (P3 arrive sur « Ce qui me concerne »).
2. « Trouvez les décisions qui vous attendent. »
3. « Décidez la fin du cadrage : validez avec une réserve "budget à confirmer". »
4. « Tranchez le choix du prestataire. »

Attendu : P3 trouve ses deux décisions (décision et fin d'étape) sans passer par « Tous mes projets » ; la décision de jalon est enregistrée avec sa réserve et tracée ; la décision passe à l'état décidé.

### Parcours D — reprise du dossier par un nouvel agent (P4, S33-c)

Conditions : compte à droits limités ; une partie de la séance **au clavier seul** ; puis zoom de l'application à 150 % ; puis fenêtre réduite à 1024 × 700.

1. « Vous reprenez ce dossier. Dites ce qui est en cours et ce qui attend une décision. »
2. « Essayez de décider la fin du cadrage. » (refus attendu : le compte n'en a pas le droit ; le message doit dire pourquoi et à qui s'adresser)
3. « Créez une action, puis annulez avant d'enregistrer. » (aucune donnée ne doit être créée ; si une confirmation apparaît, noter si elle est comprise)
4. « Saisissez une date invalide dans une échéance. » (erreur attendue, message près du champ, saisie conservée)
5. « Retrouvez l'action créée par votre prédécesseur la semaine dernière. »

Attendu : le refus de droit est compris et n'efface rien ; l'annulation ne crée rien ; l'erreur ne fait pas perdre la saisie ; aucune information que le compte ne doit pas lire n'apparaît (étapes, budget).

## 6. Grille de relevé (une ligne par étape et par participant)

| Colonne | Contenu |
|---|---|
| Participant / parcours / étape | P2 / B / 2 |
| Réussite | Oui sans aide · Oui avec indice · Non (abandon) |
| Temps | Secondes, du début de la consigne à la fin du geste |
| Premier clic | Où (libellé exact) ; juste ou non |
| **Abandon** | Oui / non ; ce que dit le participant |
| **Erreur** | Message affiché (texte exact) ; compris ou non |
| **Ressaisie** | Une même information tapée deux fois (où, pourquoi) |
| **Changement d'écran avec perte de contexte** | Écran quitté, ce qui a été perdu (mode, filtre, saisie, position), retour possible ou non |
| Hésitation | Plus de dix secondes sans geste ; endroit regardé |
| Demande d'aide | Question posée à l'animateur |
| Verbatim | Phrase du participant |
| Noter (observateur) | Capture si utile, numéro d'étape |

Questions d'ouverture : une ligne par question (Q-a, Q-b, Q-c) avec la réponse exacte et « dès l'ouverture » ou « après navigation ».

## 7. Critères de réussite (objectifs, pas résultats)

Repris de LOT_UI_INTUITIF (« Mesurer l'intuitivité ») et complétés pour l'extension F :

- quatre participants sur cinq (ou trois sur quatre) terminent les parcours sans explication de l'animateur ;
- Q-a et Q-b : réponse juste **dès l'ouverture**, en moins de trente secondes, pour le chef de projet et le décideur ;
- Q-c : réponse juste en moins d'une minute (voir § 9 : l'encart des jalons n'existe pas encore) ;
- aucune ressaisie dans les parcours B et C ;
- aucun changement d'écran qui perde une saisie non enregistrée ;
- parcours D : refus compris, annulation sans création, erreur sans perte de saisie, aucune donnée hors droits visible.

Ces seuils sont des **objectifs proposés**. Ils seront revus après la première séance (mesure de départ) ; aucune décision métier n'est prise ici.

## 8. Parcours automatisé : ce qui est déjà vérifié, et ce qui ne l'est pas

Vérifié par l'essai automatisé `tests/e2e/mandat-f-mon-travail.spec.ts` (application assemblée, Linux) :

- le décideur arrive sur « Ce qui me concerne » et y trouve sa décision et la fin d'étape dont il est le décideur attendu, chacune avec son décideur et sa date attendue ;
- « Tous mes projets » montre aussi les décisions des autres, chacune avec son décideur ;
- la ligne de fin d'étape ouvre l'onglet « Étapes et jalons », qui rappelle le même décideur attendu ;
- donnée manquante : rôle non attribué et date non planifiée sont dits sur la ligne ;
- accès limité : un compte qui ne lit pas les étapes ne voit aucune fin d'étape, l'écran dit pourquoi, et aucun refus n'est inscrit au Journal.

Non vérifié automatiquement (reste à l'essai humain ou à une tranche ultérieure) : la compréhension des libellés ; le temps de réponse aux questions d'ouverture ; les parcours A et C en entier (Studio, décision de jalon depuis « Mon travail ») — tranche EXT-F-4b, `mandat-f-trois-profils.spec.ts` ; le comptage automatique des changements d'écran et des ressaisies (EXT-F-4b) ; le comportement sous Windows, au zoom et au lecteur d'écran.

## 9. Limites connues au moment du protocole

- **« Quel jalon risque de glisser »** : « Mon travail » n'a pas encore d'encart des jalons (EXT-F-3, après L1-A). Aujourd'hui la réponse est dans le centre « Rappels » (groupe « Jalons »), le Gantt ou le portefeuille. Si Q-c échoue dès l'ouverture, le noter comme constat attendu, pas comme défaut du participant.
- **Décideur dans « Ce qui me concerne »** : l'ajout des décisions dont la personne est le décideur est un **choix de la session, à confirmer** (D-PIL-3 ; question au propriétaire de EXT-F-2b). La séance avec P3 sert justement à éclairer cette question.
- **Profils** : la critique de la cartographie note que d'autres profils existent (suppléant, métier, prestataire, support). Ils ne sont pas couverts ici.

## 10. Compte rendu attendu

Après chaque séance : la grille remplie, une synthèse par profil (réussites, abandons, erreurs, ressaisies, pertes de contexte), et la liste des constats à transformer en écarts du registre. Le compte rendu est rangé à côté de ce protocole sous `docs/chantiers/mandat-autonomie/essais/ERGONOMIE-F-<date>.md`. Tant qu'aucun compte rendu n'existe, EXT-F-4a et S33-c restent **à qualifier**.
