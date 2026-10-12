# Corpus Access fictif

Produit par `scripts/access/GenerateAccessCorpus.java` avec Java 21 et Jackcess 5.0.3 (Apache-2.0), sans données métier.
MDB V2000/V2003 et ACCDB V2007/V2010/V2019 ; table Actions (trois lignes) et Autre table (une ligne),
source liée à external-target.accdb contenant un témoin qui ne doit jamais être importé. Le générateur contrôle
positivement la résolution de ce lien. `losses.accdb` comporte des valeurs non représentables (texte vide/espaces,
décimal28, entier >2^53, fractions de seconde, OLE, multivalué, pièce jointe, hyperlien, calcul).
`too-many.accdb` contient 5 001 lignes ; `truncated.accdb` garde seulement 64 octets d'une base.

Les contenus attendus sont reproductibles ; dates internes et chemin absolu du témoin lié varient avec la génération.
Pour régénérer : compiler les deux sources Java avec le JAR épinglé puis lancer GenerateAccessCorpus avec ce dossier.
Aucune assertion ne suppose que les bases créées par Jackcess prouvent une recette Microsoft Access Windows.
