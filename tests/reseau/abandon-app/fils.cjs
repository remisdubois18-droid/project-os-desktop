/** Touche le partage par un appel synchrone : bloqué tant que le serveur se tait. */
const { statSync } = require('node:fs');
process.parentPort.on('message', () => {
  try {
    statSync(process.argv[2]);
  } catch {
    /* seul le blocage compte */
  }
});
process.parentPort.postMessage('prêt');
