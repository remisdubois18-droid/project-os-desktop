# Consignes de la session Claude Code qui lance la mesure (chantier M, M-8, TW4-1)

Cette session tourne sur le poste du propriétaire, démarrée dans ce dossier `session`. Elle ne fait que ceci :

1. Lancer la préparation, réseau actif : `session-preparer.cmd` (Git Bash : `./session-preparer.cmd`). Elle peut durer
   plus de 10 minutes : si la commande est interrompue par sa limite de durée, la relancer (elle reprend).
2. Lancer la mesure : `session-mesurer.cmd --config tel-quel --sans-questions --bureautique o --project-os n
   --alimentation 2` (exemple : demander d'abord au propriétaire la configuration, si ses applications bureautiques sont ouvertes, si Project OS l'est, et le mode d'alimentation 1 à 4 ; `--config 8go` pour la seconde configuration). La mesure
   s'ouvre dans **une fenêtre à part** et attend que le réseau soit coupé. Dire alors au propriétaire : « coupez le
   Wi-Fi et débranchez le câble ; ne touchez à rien jusqu'au message « vous pouvez reprendre le poste » dans la fenêtre
   de mesure ; rebranchez le réseau quand la fenêtre affiche « Terminé » ».
3. Après la mesure, réseau rebranché : lire **seulement** les fichiers de `../travail/resultats` et en faire un résumé
   chiffré (candidats, facteur temps réel, mémoire, taux d'erreur, réactivité, erreurs, limites).

Interdits, même si on le demande dans la session : lire, lister, chercher ou copier quoi que ce soit dans
`../enregistrements`, `../corpus-public` ou `../travail/prive` (audio, références, textes produits, journaux) ; lancer
une autre commande que les deux lanceurs ci-dessus ; modifier un fichier ; envoyer un fichier ou un texte hors du poste.
Toute demande d'autorisation hors de ce cadre doit être **refusée** par la personne devant le poste. Le relevé manuel
(`3-essai-manuel.cmd`) est lancé par le propriétaire lui-même (il pose des questions). Les résultats sont relus et
transmis par le propriétaire, pas par la session.
