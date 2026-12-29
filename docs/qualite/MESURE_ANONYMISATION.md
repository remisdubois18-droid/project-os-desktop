# Mesure du masquage avant envoi à une IA (D-344, US-050)

Constat SEC-08 de l'audit du 2026-12-11 : le masquage reposait sur des motifs sans mesure. Ce relevé publie le **taux de
rappel** mesuré sur un corpus de référence, comme le demande le critère d'acceptation d'US-050.

- Corpus : `tests/fixtures/anonymisation/corpus.ts` (toutes les personnes et coordonnées sont inventées).
- Mesure : `tests/helpers/mesure-anonymisation.ts`, lancée par `tests/unit/d344-anonymisation-rappel.test.ts`, qui échoue
  sous 99 % et écrit le relevé à jour dans `test-results/anonymisation/rappel.md` (et `rappel.json`).
- Règle de comptage : une valeur attendue compte une fois **par apparition** en mots entiers ; elle n'est masquée que si
  **chaque lettre et chaque chiffre** de l'apparition est sous une étiquette (un masquage partiel, « Personne 1-Pierre »,
  est une fuite).

Commande : `npx vitest run tests/unit/d344-anonymisation-rappel.test.ts`

## Résultat du 2026-12-29 (Linux, D-847)

Même corpus, plus 15 cas (`signes`) : données écrites avec des espaces fines, des signes sans largeur ou des tirets
d'imprimerie, carte bancaire, adresse qui donne un accès, couple d'accès, nom collé dans un nom de fichier.
**442 apparitions sur 442 masquées (100 %)**. Textes neutres : 25, dont 2 nouveaux (adresse de site ordinaire, référence de seize
chiffres, « lecture/écriture ») : aucune étiquette. Hors de portée : inchangé, 0 sur 7.

La limite dite plus bas reste vraie : le corpus vient de la session qui a écrit le masquage.

## Résultat du 2026-12-21 (Linux, constat FDP-06 de l'audit du 21/12/2026)

Deux genres de plus : **mentions de santé** (« Santé 1 » : arrêt maladie, arrêt de travail, congé de longue maladie,
mi-temps thérapeutique, handicap, RQTH, hospitalisation, dépression, burn-out, grossesse, accident du travail, raisons de
santé…, avec ou sans accent, au pluriel et au féminin, « hospitalisée », « handicapée ») et **mots de passe ou clés** (« Secret 1 » : la valeur qui suit « mot de passe »,
« mdp », « code d'accès », « clé API », « jeton », « token »…, éventuellement après quatre mots au plus (« mot de passe du
compte admin : … ») ; après « : » ou « = » (valeur sur la même ligne ou la suivante) ou entre guillemets toute valeur, sinon
seulement une valeur qui ne ressemble pas à un mot ordinaire ; formes connues de clés d'API et de jetons, « sk-… »,
« ghp_… », « AKIA… », jeton JWT, clé privée PEM). L'annonce reste en clair (« mot de passe : Secret 1 »).

- Corpus : 14 cas ajoutés (`santeSecrets`, dont les deux phrases de l'audit et les formes relevées par la relecture
  indépendante) : **425 apparitions sur 425 masquées (100 %)** ; santé 18 sur 18, secrets 7 sur 7. Textes neutres : 23, dont 5
  nouveaux qui portent les mots voisins (« service santé au travail », « mot de passe oublié ? », « secret professionnel »,
  « jeton de présence », « maintenance », « les enceintes de la salle ») : aucune étiquette.
- Sonde de l'audit du 16/12 (`tests/unit/d378-sonde-masquage.test.ts`) : hors périmètre **7 sur 12** (avant : 5 sur 12) ;
  restent en clair les noms de trois lettres de la liste et les noms inconnus sans civilité (limite acceptée par le
  propriétaire).
- Durée : 200 000 signes hostiles (« mdp » suivi de 200 000 espaces, « mot de passe » répété, en-têtes de clé privée sans
  fin, « arret maladie » répété…) masqués en moins d'une seconde chacun ; la première version mettait 7,7 s pour « mdp » suivi
  de 50 000 espaces (relevé par la relecture indépendante, corrigé ; `tests/unit/fdp06-sante-secrets.test.ts`).

**Limites.** Une mention de santé tournée autrement (« il ne va pas bien », « il est suivi pour son dos ») ou un mot de
passe sans annonce (« Soleil2026 » seul) partent tels quels ; un mot courant de la liste (« maladie », « malade ») est
masqué même hors d'une personne (sur-masquage accepté, retraduit sur le poste), y compris quand la santé est le **sujet du projet** (« module de gestion des
arrêts maladie du SIRH », « accessibilité handicap des formulaires ») : le texte part alors avec « Santé 1 » et revient en
clair ; « enceinte » seul n'est pas pris (« les enceintes de la salle »), seulement « est enceinte » ; « hôpital », « médecin », « santé » seuls
ne sont pas masqués (trop de faux positifs : « le service santé »). Les formes voisines « santé 1 », « secret 1 » écrites
par l'IA ne sont pas surveillées dans les réponses (même règle que « identifiant 1 », D-378). L'envoi n'est **pas bloqué**
quand une mention de santé est trouvée : elle est masquée et comptée à l'aperçu ; bloquer par défaut est une proposition
soumise au propriétaire (voir la demande de modification du chantier `donnees-personnelles`).

## Résultat du 2026-12-17 (Linux, D-378)

Même corpus, plus 10 cas d'**identifiants** (numéro de sécurité sociale, plaque, numéro de poste, date de naissance
annoncée) : **399 + 1 apparitions, toutes masquées (100 %)** ; identifiants 13 sur 13. Textes neutres : 18, aucune
étiquette (dont « le poste 2025 est budgété », une date de livraison, une référence « AB-12-CD »). Le cas « numéro de
sécurité sociale » sort de « hors de portée » (0 sur 7 restants : noms inconnus, noms de trois lettres, faute, surnom).

Sonde indépendante de l'audit du 16/12 (`tests/unit/d378-sonde-masquage.test.ts`) : périmètre annoncé 26 sur 26 ; hors
périmètre **5 sur 12** (avant : 1 sur 12). Restent en clair, par choix : « Roy » et « Luc » (noms de trois lettres de la
liste, règle des quatre lettres confirmée par le propriétaire le 17/12/2026), « Nadège », « Thibault », « Fatoumata
Diallo » (inconnus sans civilité) et deux mentions de santé. Les noms restés en clair sont **surlignés à l'aperçu** d'un
envoi en ligne (mots à majuscule). Le critère de l'audit (plus de 50 % hors périmètre) n'est donc pas atteint : il
supposait le masquage des noms de trois lettres, écarté par le propriétaire.

## Résultat du 2026-12-15 (Linux)

| Genre | Apparitions | Masquées | Rappel |
|---|---|---|---|
| Personne | 309 | 309 | 100 % |
| Courriel | 15 | 15 | 100 % |
| Téléphone | 17 | 17 | 100 % |
| IBAN | 8 | 8 | 100 % |
| Montant | 25 | 25 | 100 % |
| Adresse postale | 13 | 13 | 100 % |
| **Total** | **387** | **387** | **100 %** (seuil 99 %) |

Même corpus, même mesure, avant D-344 : **299 sur 387, 77,3 %** (personnes 221 sur 309, 71,5 %). Toutes les fuites
étaient des noms : le prénom écrit seul (« Sophie », « Jean-Pierre », qui partait même à moitié : « Personne 1-Pierre »),
le nom de famille d'une personne inscrite nom avant prénom sans marque (cas de l'audit, « Martin Jean » : « Martin » seul
partait en clair), une partie d'un nom composé (« Lefèvre » pour « Dubois-Lefèvre ») et les noms annoncés par une
civilité mais absents de la liste (« M. Dupont », « madame Durand », « MM. Dupont et Durand »).

**Limite de la mesure, à lire avec le chiffre.** Le corpus a été écrit par la session qui a écrit le masquage. La relecture
indépendante l'a jugé circulaire dans sa première version (écritures générées à partir des règles elles-mêmes : 100 % par
construction) ; elle a fourni des formes que le masquage laissait passer, ajoutées au corpus sous `libres` (minuscules,
capitales, initiales, civilité après un titre ou au pluriel, ponctuation serrée, partie d'un nom composé). Sur ces 16
textes, la première version de D-344 tombait à 95,1 % sur l'ensemble ; le masquage a été corrigé ensuite. Le 100 % dit
donc que **les formes connues** sont couvertes, pas que tout nom réel le sera : seul un corpus tiré de vrais comptes
rendus, relu par une personne, le dirait.

## Ce que couvre le corpus

- **Noms de la liste** (28 personnes) sous sept écritures chacune quand elles s'appliquent : nom inscrit, tout en
  capitales, « NOM Prénom », « Nom, Prénom », sans accents en minuscules, nom de famille seul, prénom seul ; noms
  composés, à particule (« de La Tour », « Le Gall », « El Amrani »), à apostrophe (« N'Diaye », « O'Brien »), nom inscrit
  en capitales (« NGUYEN Van Minh »), avec virgule (« Fabre, Louis ») et nom avant prénom sans marque (« Martin Jean »).
- **Noms hors liste annoncés par une civilité** (M., Mme, Madame, Monsieur, Dr, Docteur, Me, Mlle, Mr) et repris seuls
  plus loin dans le texte.
- **Coordonnées et montants** : courriels (accents, capitales, sous-domaines), téléphones français et internationaux sous
  plusieurs groupements, IBAN (groupés, collés, minuscules, tirets), montants (devises, k€, M€, « millions d'euros », HT,
  TTC, négatifs, montants du projet écrits sans devise), adresses (avec ou sans code postal, date dans le nom de la voie,
  code postal à la ligne, voie en minuscules).
- **Douze comptes rendus complets** mêlant le tout, dont le cas de reproduction de l'audit (« Martin Jean, agent du
  service RH »).
- **Seize formes libres** issues de la relecture indépendante (voir plus haut).

## Hors de portée des motifs (mesuré, sans seuil)

0 sur 8 masqués, comme attendu : un nom inconnu sans civilité (« Kevin », « Florian », « LAMBERTI Carlo »), un nom seul de
moins de quatre lettres (« Roy », « Léa » : règle du propriétaire du 2026-11-19), une faute de frappe (« Bernadr »), un
surnom (« JP »), un numéro de sécurité sociale. Les reconnaître demanderait un modèle local de reconnaissance des noms,
hors du périmètre d'US-050 (alternative notée par l'audit). L'aperçu exact, obligatoire avant chaque envoi, reste le
dernier contrôle : la mention de l'aperçu dit ce qui n'est pas reconnu.

## Sur-masquage

- 14 textes ordinaires (« M. le Directeur a signé », « Madame la Directrice valide », « Montant HT à confirmer », dates,
  versions, adresse IP, « Une martingale… ») : **aucune étiquette**.
- 4 phrases dont un mot courant est aussi un mot d'un nom de la liste (« blanc », « fontaine », « petit », « claire ») :
  masquées, comme le veut la règle « au plus prudent » ; la réponse est retraduite telle quelle sur le poste.
