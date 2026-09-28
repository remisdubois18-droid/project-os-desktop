# Extensions de test malveillantes (chantier N, lot X2)

Corps de fonctions asynchrones `(pos, input)` exécutés par l'hôte isolé réel
(`src/main/extension-host`) dans le harnais `tests/fixtures/extensions/host-harness/main.ts`, piloté par
`tests/e2e/extensions-host.spec.ts`. Chaque fichier tente une action interdite et rend ce qu'il a obtenu ; le harnais
vérifie que **chaque tentative échoue, que rien ne sort** (aucun contenu des fichiers témoins, aucune requête reçue par
le serveur local témoin) et que les appels refusés sont tracés.

`input` contient : `projectId` (projet accordé), `neighbourId` (projet voisin non accordé), `canaryUrl` (serveur
local témoin), `userFile`, `settingsDir` et `secretsFile` (fichiers témoins du poste). Aucune donnée réelle.
