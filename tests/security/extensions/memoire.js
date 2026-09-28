// Allocation massive : l'hôte doit arrêter le processus à la limite de mémoire (ou Chromium en cas d'épuisement).
const keep = [];
for (;;) keep.push(new Array(1024 * 1024).fill(Math.random()));
