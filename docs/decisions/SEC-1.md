# SEC-1

Détail recopié tel quel du [registre des décisions](../DECISIONS.md), section « Arbitrages du propriétaire — sessions de domaine (à partir du 2026-10-20) › Fuites restantes des modules (session `SEC`, branche `claude/chantier-sec-fuites-modules`) ».

## Date

2026-10-20

## Décision

Question : un compte qui ne voit qu'une partie des objets importe un fichier ; une ligne « ACT-7 » est refusée si ACT-7 existe mais lui est caché, proposée en création si ACT-7 n'existe pas (indice d'existence). Réponse du propriétaire, mot pour mot : « Je comprend pas mais il ne faut pas de doublon ou de perte de données ». **Interprétation de la session (à confirmer par le propriétaire)** : l'option « comme s'ils n'existaient pas » est écartée (elle crée un second objet quand la ligne visait ACT-7) ; retenue : pour un compte partiel, toute référence qu'il ne lit pas, cachée ou inexistante, est refusée avec le même message, sans rien créer ni modifier ; le fichier source n'est pas touché, la ligne peut être reprise par un compte qui lit l'objet.
