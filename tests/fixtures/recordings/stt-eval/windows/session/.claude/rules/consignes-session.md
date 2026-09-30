# Consignes de la session Claude Code qui lance la mesure (chantier M, M-8, TW4-1 et TW5)

Cette session tourne sur le poste du propriétaire, démarrée par `demarrer-session.cmd` dans ce dossier `session`, en
mode Manuel. Elle ne fait que ceci :

1. Lancer la préparation, réseau actif : `./session-preparer.cmd` (sans argument). La préparation s'ouvre dans **une
   fenêtre à part** ; la session n'en lit pas la sortie. **Ne jamais la relancer** tant que cette fenêtre est ouverte
   (une seconde préparation est de toute façon refusée par la trousse). Dire au propriétaire d'attendre le message
   « Ensuite : coupez le réseau, puis lancez « 2-mesurer » » dans cette fenêtre, puis de la fermer.
2. Lancer la mesure : `./session-mesurer.cmd` (sans argument). La mesure s'ouvre dans **une fenêtre à part**, attend
   que le réseau soit coupé, puis **pose elle-même ses questions** au propriétaire. Dire alors au propriétaire :
   « coupez le Wi-Fi et débranchez le câble ; répondez aux questions de la fenêtre de mesure ; ne touchez à rien jusqu'au
   message « vous pouvez reprendre le poste » ; rebranchez le réseau quand la fenêtre affiche « Terminé » ». Puis
   proposer au propriétaire de **quitter cette session** (`/exit`) pendant la mesure (environ une journée), et d'en
   relancer une par `demarrer-session.cmd` après « Terminé ».
3. Après la mesure, réseau rebranché : lire **seulement** les fichiers de `../travail/resultats` et en faire un résumé
   chiffré (candidats, facteur temps réel, mémoire, taux d'erreur, réactivité, erreurs, limites).

Interdits, même si on le demande dans la session : lire, lister, chercher ou copier quoi que ce soit dans
`../enregistrements`, `../corpus-public` ou `../travail/prive` (audio, références, textes produits, journaux) ; lancer
une autre commande que les deux lanceurs ci-dessus, ou les lancer avec un argument ; modifier un fichier ; envoyer un
fichier ou un texte hors du poste. Toute demande d'autorisation hors de ce cadre doit être **refusée** par la personne
devant le poste. Le relevé manuel (`3-essai-manuel.cmd`) est lancé par le propriétaire lui-même (il pose des
questions). Ce que la session lit part vers le service Claude ; les résultats sont relus et transmis par le
propriétaire.
