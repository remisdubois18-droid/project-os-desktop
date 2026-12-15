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

## Résultat du 2026-12-15 (Linux)

| Genre | Apparitions | Masquées | Rappel |
|---|---|---|---|
| Personne | 277 | 277 | 100 % |
| Courriel | 14 | 14 | 100 % |
| Téléphone | 16 | 16 | 100 % |
| IBAN | 8 | 8 | 100 % |
| Montant | 25 | 25 | 100 % |
| Adresse postale | 13 | 13 | 100 % |
| **Total** | **353** | **353** | **100 %** (seuil 99 %) |

Avant D-344, même corpus, même mesure : **295 sur 353, 83,6 %** (personnes 219 sur 277, 79,1 %). Les 58 fuites étaient
toutes des noms : le prénom écrit seul (« Sophie », « Jean-Pierre », qui partait même à moitié : « Personne 1-Pierre »),
le nom de famille d'une personne inscrite nom avant prénom sans marque (cas de l'audit, « Martin Jean » : « Martin » seul
partait en clair) et les noms annoncés par une civilité mais absents de la liste (« M. Dupont », « Mme de Villiers »).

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

## Hors de portée des motifs (mesuré, sans seuil)

0 sur 8 masqués, comme attendu : un nom inconnu sans civilité (« Kevin », « Florian », « LAMBERTI Carlo »), un nom seul de
moins de quatre lettres (« Roy », « Léa » : règle du propriétaire du 2026-11-19), une faute de frappe (« Bernadr »), un
surnom (« JP »), un numéro de sécurité sociale. Les reconnaître demanderait un modèle local de reconnaissance des noms,
hors du périmètre d'US-050 (alternative notée par l'audit). L'aperçu exact, obligatoire avant chaque envoi, reste le
dernier contrôle : la mention de l'aperçu dit ce qui n'est pas reconnu.

## Sur-masquage

- 15 textes ordinaires (« La note de cadrage est claire », « M. le Maire a signé », « Montant HT à confirmer », dates,
  versions, adresse IP) : **aucune étiquette**.
- 3 phrases dont un mot courant est aussi le nom de famille d'une personne de la liste (« blanc », « fontaine », « petit ») :
  masquées, comme le veut la règle « au plus prudent » ; la réponse est retraduite telle quelle sur le poste.
