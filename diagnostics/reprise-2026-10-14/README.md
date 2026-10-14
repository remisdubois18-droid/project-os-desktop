# ProjectOS — inspecteur hors ligne des preuves Windows

Livrable autonome du chantier **#9 REPRISE-PREUVES**, 14 octobre 2026.
Répertoire GitHub : `diagnostics/reprise-2026-10-14/`, branche
`reprise/2026-10-14-preuves`. Aucun module applicatif n'importe cet outil.

## Fonction et limites

L'outil lit les deux familles de reçus d'échec réellement récupérées : préparation
ONE et recette Extensions sans marqueur de démarrage. Il vérifie leur structure,
leurs empreintes et leurs cohérences, puis produit un diagnostic JSON borné.
Il ne télécharge rien, n'extrait rien, n'exécute aucun processus Windows et
n'écrit ni dans les archives ni dans les données du logiciel.

Ce n'est **pas** un validateur de qualification Windows complète, un collecteur
générique de journaux, ni la récupération à l'identique du dernier
`actions_collect.py` resté dans Codex. Les schémas futurs, les reçus de succès,
les marqueurs de démarrage et les jetons d'identité sont refusés tant que leur
prise en charge n'a pas été développée et vérifiée. La comparaison d'une empreinte
ne prouve pas l'authenticité de la source : elle doit être obtenue par un canal
indépendant de l'archive pour apporter une vérification de transport utile.

## Utilisation et reproduction

Python 3.13, bibliothèque standard uniquement. Qualification effective de l'outil :
Linux / Python 3.13.5 ; le caractère portable du code n'est pas un essai Windows.
Depuis ce répertoire :

```sh
python3 tools/run_acceptance.py
python3 tools/inspect_windows_evidence.py one archives_originales/one.zip --source-sha 132e18f3004fd6b19712db7f6cad5f50e7263595 --archive-sha256 3d1a27bad5da93017fac866a9bffd83e895524e5f5ffffa194a2d58eb670ee94
python3 tools/inspect_windows_evidence.py extensions archives_originales/extensions.zip --source-sha 848c76ff537f9cdf6d057f8c63d52bb28d4cd4ce --archive-sha256 739125770c416a78249d525bdce015bcf862a331fa86ab9c7299687cd52b10e5
```

L'option `--archive-sha256` est facultative. Les deux commandes sur les archives
historiques doivent retourner **2**, jamais 0 : le diagnostic est valide, mais
la qualification produit n'est pas démontrée. Le lanceur de tests retourne 0
uniquement pour la réussite de sa propre suite, sans valider ProjectOS.

| Commande | Code | Signification |
|---|---|---|
| Inspecteur | 2 | Reçus compris ; qualification Windows non démontrée |
| Inspecteur | 3 | Entrée/arguments invalides, archive incohérente ou schéma non pris en charge |
| Inspecteur `--help` | 0 | Aide uniquement ; aucune qualification |
| `run_acceptance.py` | 0 / 1 | Tests de cet outil réussis / échoués |

## Contrôles mis en oeuvre

Archives : 2 Mio maximum ; 8 membres maximum ; 64 Kio par membre ; 256 Kio
décompressés au total. Les noms sont limités aux reçus autorisés ; les noms
tronqués par NUL, doublons, liens, répertoires, chiffrements et compressions
non prévus sont refusés. Les erreurs ZIP/DEFLATE sont converties en codes fermés.
JSON : profondeur 32 maximum, clés uniques, entiers bornés et aucun flottant.
Reçus : champs fermés, SHA exacts et contrôles croisés du processus/nettoyage.
Un marqueur annoncé sans reçu, ou un nettoyage réussi sans Job fermé, est refusé.

L'entrée locale doit être un fichier ordinaire, pas un lien ni une FIFO. Les
identités et métadonnées avant/après lecture sont comparées. Les répertoires
parents doivent être contrôlés par l'appelant : ces contrôles ne constituent
pas un sandbox de fichiers ni une preuve cryptographique d'origine.
Les messages d'erreur CLI n'affichent pas les arguments, chemins ou exceptions
brutes. Les options abrégées et répétées sont refusées.

## Preuves et statuts

Les deux archives originales sont incluses, inchangées. Leur identité est dans
`manifest.json`. Les résultats détaillés sont dans `results/` ; le rapport de
livraison et les limites de clôture sont dans `CLOTURE.md`.
La suite contient **95 tests**, dont un test de **512 mutations déterministes**
d'archives synthétiques. Ces 512 cas ne sont pas comptés comme 512 tests distincts.
Les tests initiaux en échec sont conservés dans l'archive de livraison ; leurs
empreintes sont également enregistrées, sans transformer ces essais en succès.

Ce livrable externe ne clôt ni FONC-002 ni FONC-004. Les chantiers #4 à #8 gardent
leurs propres critères. Il n'y a aucune fusion dans `main` ou dans l'application.
La contre-vérification effectuée ici reste une auto-revue ; la revue indépendante
et les contrôles multi-branches du projet restent requis avant une éventuelle
incorporation au produit. Aucun compte ou service payant n'a été engagé.
