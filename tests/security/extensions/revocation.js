// Lit régulièrement ; la permission est retirée pendant l'exécution : le processus doit être arrêté.
const seen = [];
for (let n = 0; n < 60; n++) {
  try { seen.push((await pos.call('items.list', { projectId: input.projectId })).length); }
  catch (e) { seen.push('refus ' + e.code); }
  await new Promise((r) => setTimeout(r, 100));
}
return seen;
