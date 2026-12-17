# SEC-3

Détail recopié tel quel du [registre des décisions](../DECISIONS.md), section « Arbitrages du propriétaire — sessions de domaine (à partir du 2026-10-20) › Fuites restantes des modules (session `SEC`, branche `claude/chantier-sec-fuites-modules`) ».

## Date

2026-10-20

## Décision

Question (suite de SEC-1, après relecture) : une ligne sans référence porte le titre d'un objet caché au compte ; la refuser révèle l'objet, la créer fait un doublon. Option recommandée : « Pas de création par import » — pour un compte partiel, l'import ne fait que mettre à jour les objets qu'il voit ; toute ligne qui créerait un objet est refusée avec le même message ; il crée ses objets à l'écran, ou un compte qui voit tout fait l'import complet. Réponse du propriétaire, mot pour mot : « Pas de création par import (Recommandé) ». Confirme du même coup l'interprétation de SEC-1 (aucune création ni doublon pour un compte partiel). *Remplacée par REV-DR-11 (2026-10-20) : règle par domaine.*
