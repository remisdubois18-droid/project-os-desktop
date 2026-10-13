# Témoins binaires ONE entièrement fictifs

Tous les fichiers `.one` de ce répertoire sont générés par
`scripts/one/generate-fixtures.py`, sans lire un document tiers. Les chaînes,
identifiants, auteurs et dates sont inventés ; aucune copie de corpus personnel,
d'espace libre historique ou de métadonnée de machine n'est utilisée. Ces témoins
et leur sérialiseur relèvent des conditions du code Project OS ; ils peuvent être
redistribués avec ses tests. Ce générateur est un outil de test, pas un second
parseur ni un export ONE proposé dans l'application.

`probe.one` contient un titre et « Été à vélo — 42. ». `multipage.one` contient deux
pages, accents, grec, japonais, emoji et texte HTML littéral. `table.one` contient
un vrai graphe TableNode de deux lignes et deux cellules par ligne : A1, B1, A2, B2.
`page-levels.one` contrôle les valeurs i32 exactes -1 et 2147483647. Les attendus
JSON sont rédigés par le générateur à partir du contenu fictif, jamais capturés
depuis le résultat du moteur testé.

Les refus réels sont `unsupported-ink.one` (InkContainer vide déclaré dans le
graphe de page : toute encre est refusée), `unsupported-unknown.one` (objet de
type reconnu mais impropre à un contenu de page) et `unsupported-warning.one`
(CreationTimeStamp obligatoire absent d'un OutlineElement). Ils ne prétendent
pas représenter toutes les variantes d'encre ou de documents malformés.

Le graphe est un MS-ONESTORE classique : en-tête de 1024 octets, références locales,
FileNodeList, table des identifiants, manifestes de révision et objets MS-ONE.
Les constantes sont contrôlées contre MS-ONESTORE v20250520 §§2.1.2, 2.3.1,
2.3.3, 2.4–2.6 et MS-ONE. Copie des spécifications consultée dans le dépôt du
lecteur indépendant Aspose.Note-FOSS-for-Python au commit
`0fd1cf7bcadb279a6dd73ddcba3d5241376badd3` ; les PDF ne sont pas redistribués ici.
Le CRC du nom utilise le vecteur publié « Example.one » → 0xCEBE8422.

Une seconde lecture complète, indépendante du moteur produit, utilise ce lecteur
Aspose (MIT dans son LICENSE à ce commit), uniquement en recette externe. Il
parcourt les objets, pages, paragraphes et cellules, sans balayage heuristique de
chaînes. Il n'est ni une dépendance produit ni redistribué. La structure et le
contenu sont également vérifiés par les tests du composant. Cette compatibilité
avec deux lecteurs ne vaut pas une exécution de Microsoft OneNote : aucune
ouverture native Windows n'est revendiquée.

Régénération : `python3 scripts/one/generate-fixtures.py --out tests/fixtures/formats/one`.
`generated-manifest.json` donne les SHA-256, tailles et allocations des témoins.
