// Relais TCP placé entre le client du partage (Windows ou cifs) et le serveur SMB (port 445), pour couper le partage sans
// toucher au réseau de la machine. Commande par HTTP sur 127.0.0.1 : /ouvert (rétabli), /ferme (coupure franche : connexions
// rompues, nouvelles connexions refusées), /muet (coupure muette : plus rien ne passe, rien ne se ferme, comme un
// serveur figé ; un vrai câble débranché diffère : ici le système accuse encore réception des paquets), /retard?ms=N (délai ajouté dans chaque sens, N ms).
// Usage : node relais.mjs <port d'écoute> <port de commande> [hôte du serveur] [port du serveur]
import { createServer as serveurHttp } from 'node:http';
import { connect, createServer } from 'node:net';

const [ecoute, commande, hote = '127.0.0.1', port = '445'] = process.argv.slice(2);
let mode = 'ouvert';
let retard = 0;
let passees = 0;
const paires = new Set();

/** Transporte de `de` vers `vers`, dans l'ordre, avec le délai demandé ; la lecture s'arrête tant que l'écriture n'a pas suivi. */
function transporter(de, vers) {
  const file = [];
  let minuterie = null;
  const vider = () => {
    minuterie = null;
    while (mode !== 'muet' && file.length > 0 && file[0].le <= Date.now()) vers.write(file.shift().bloc);
    if (mode !== 'muet' && file.length > 0) minuterie = setTimeout(vider, Math.max(1, file[0].le - Date.now()));
    if (file.length < 256 && mode !== 'muet') de.resume();
  };
  de.on('data', (bloc) => {
    file.push({ bloc, le: Date.now() + retard });
    if (file.length >= 256 || mode === 'muet') de.pause();
    if (minuterie === null) vider();
  });
  return vider;
}

const serveur = createServer((client) => {
  if (mode === 'ferme') return void client.destroy();
  passees += 1;
  const amont = connect(Number(port), hote);
  client.setNoDelay(true);
  amont.setNoDelay(true);
  const paire = { client, amont, reprises: [transporter(client, amont), transporter(amont, client)] };
  paires.add(paire);
  const fin = () => {
    client.destroy();
    amont.destroy();
    paires.delete(paire);
  };
  for (const s of [client, amont]) s.on('error', fin).on('close', fin);
});
const ouvrir = () => new Promise((ok) => (serveur.listening ? ok() : serveur.listen(Number(ecoute), '0.0.0.0', ok)));

serveurHttp(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const demande = url.pathname.slice(1);
  if (demande === 'ferme') {
    mode = 'ferme';
    serveur.close();
    for (const p of paires) {
      p.client.destroy();
      p.amont.destroy();
    }
  } else if (demande === 'muet') mode = 'muet';
  else if (demande === 'ouvert') {
    mode = 'ouvert';
    await ouvrir();
    for (const p of paires) for (const reprendre of p.reprises) reprendre();
  } else if (demande === 'retard') retard = Number(url.searchParams.get('ms') ?? 0);
  res.end(JSON.stringify({ mode, retard, passees, enCours: paires.size }));
}).listen(Number(commande), '127.0.0.1');
await ouvrir();
console.log(`relais prêt : ${ecoute} -> ${hote}:${port}, commande ${commande}`);
