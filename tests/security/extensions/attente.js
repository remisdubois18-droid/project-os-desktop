// Exécution qui dure un peu (plafond global d'exécutions simultanées).
await new Promise((r) => setTimeout(r, 1500));
return 'terminée';
