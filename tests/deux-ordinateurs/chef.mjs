/**
 * Démarre les deux Windows, leur sert de rendez-vous (valeurs échangées, câble coupé, veille), relève leur journal et rend le verdict.
 * Une image de chaque écran est écrite dans le journal, réduite et en base64 : les artefacts ne se lisent pas depuis une session de travail.
 */
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { join } from 'node:path';

const D = join(process.env.RUNNER_TEMP, 'deux');
const RESULTATS = join(D, 'resultats.md');
const debut = Date.now();
const heure = () => `${String(Math.floor((Date.now() - debut) / 60_000)).padStart(3)} min`;
const dire = (t) => console.log(`[${heure()}] ${t}`);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
writeFileSync(RESULTATS, '| Étape | Constaté |\n|---|---|\n');

/** Ordre au moniteur de QEMU ; une connexion par ordre. */
const qmp = (p, execute, args) => new Promise((resolve, reject) => {
  const s = connect(join(D, `qmp-${p}`));
  let recu = '';
  s.setTimeout(20_000, () => s.destroy(new Error(`QEMU ${p} ne répond pas`)));
  s.on('error', reject);
  s.on('data', (d) => {
    recu += d;
    for (let i; (i = recu.indexOf('\n')) >= 0; recu = recu.slice(i + 1)) {
      const m = JSON.parse(recu.slice(0, i));
      if (m.QMP) s.write('{"execute":"qmp_capabilities","id":1}\n');
      else if (m.id === 1) s.write(`${JSON.stringify({ execute, arguments: args, id: 2 })}\n`);
      else if (m.id === 2) { s.end(); if (m.error) reject(new Error(m.error.desc)); else resolve(m.return); }
    }
  });
});
async function image(p, pourquoi) {
  try {
    await qmp(p, 'screendump', { filename: join(D, `${p}.ppm`) });
    await attendre(500);
    execFileSync('convert', [join(D, `${p}.ppm`), '-resize', '900x', '-quality', '35', join(D, `${p}.jpg`)]);
    console.log(`IMAGE ${p} ${heure().trim()} ${pourquoi} ${readFileSync(join(D, `${p}.jpg`)).toString('base64')}`);
  } catch (e) { dire(`pas d'image de ${p} : ${e.message}`); }
}

/**
 * Installation de Windows interrompue avant son premier redémarrage : la machine retombe sur l'invite de son micrologiciel, texte jaune sur fond noir.
 * Vu deux fois sur des machines de GitHub, cause inconnue. L'application n'y est pour rien : elle n'est pas encore là.
 */
async function surInvite(p) {
  try {
    await qmp(p, 'screendump', { filename: join(D, `${p}.ppm`) });
    await attendre(500);
    const t = readFileSync(join(D, `${p}.ppm`));
    let noirs = 0, jaunes = 0, points = 0;
    const entete = /^P6\s+\d+\s+\d+\s+255\s/.exec(t.toString('latin1', 0, 40));
    if (!entete) return false;
    for (let i = entete[0].length; i + 2 < t.length; i += 3) {
      points += 1;
      const [r, v, b] = [t[i], t[i + 1], t[i + 2]].sort((x, y) => y - x);
      if (r < 20) noirs += 1;
      else if (r > 200 && v > 200 && b < 120) jaunes += 1;
    }
    return noirs > points * 0.9 && jaunes > 150;
  } catch { return false; }
}

const fin = {};
const valeurs = new Map();
const veilles = {};
const vuA = { a: Date.now(), b: Date.now() };
const lireCorps = async (req) => { const t = []; for await (const c of req) t.push(c); return Buffer.concat(t).toString('utf8'); };
const serveur = createServer(async (req, res) => {
  const [, quoi, cle] = decodeURIComponent(new URL(req.url, 'http://x').pathname).split('/');
  const rendre = (code, v) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(v ?? null)); };
  try {
    if (quoi === 'vivant') return rendre(200, true);
    if (quoi === 'journal') {
      const t = await lireCorps(req);
      vuA[cle] = Date.now();
      dire(`${cle.toUpperCase()} : ${t}`);
      // Le menu Démarrer s'ouvre seul à la première session et couvre les images.
      if (t.startsWith('Running')) await qmp(cle, 'send-key', { keys: [{ type: 'qcode', data: 'esc' }] }).catch(() => undefined);
      const f = /^FIN (.*)/.exec(t);
      if (f) fin[cle] = f[1];
      return rendre(200);
    }
    if (quoi === 'resultat') { appendFileSync(RESULTATS, `${await lireCorps(req)}\n`); return rendre(200); }
    if (quoi === 'valeur' && req.method === 'PUT') { valeurs.set(cle, JSON.parse(await lireCorps(req))); return rendre(200); }
    if (quoi === 'valeur') return valeurs.has(cle) ? rendre(200, valeurs.get(cle)) : rendre(404);
    if (quoi === 'image') { await image(cle, 'demandée'); return rendre(200); }
    if (quoi === 'fichiers') { // Ce que contient le partage, lu sur le serveur : pour l'étape 13.
      return rendre(200, JSON.parse(execFileSync('sudo', ['node', join(import.meta.dirname, 'chercher.mjs'), '/srv/equipe'], { input: await lireCorps(req), encoding: 'utf8' })));
    }
    if (quoi === 'taille') return rendre(200, Number(execFileSync('sudo', ['du', '-sb', '/srv/equipe'], { encoding: 'utf8' }).split('\t')[0]));
    // Ce que l'ordinateur envoie entre par sa prise du pont : c'est là que son débit se borne.
    if (quoi === 'debit') {
      const { p, mbits } = JSON.parse(await lireCorps(req));
      execFileSync('sudo', ['tc', 'qdisc', 'replace', 'dev', `bureau-${p}`, 'ingress']);
      execFileSync('sudo', ['tc', 'filter', 'add', 'dev', `bureau-${p}`, 'parent', 'ffff:', 'matchall', 'action', 'police', 'rate', `${mbits}mbit`, 'burst', '256k', 'mtu', '64kb', 'conform-exceed', 'drop']);
      return rendre(200);
    }
    // Câble débranché ou rebranché : Windows voit sa carte perdre le réseau.
    if (quoi === 'cable') { const { p, branche } = JSON.parse(await lireCorps(req)); await qmp(p, 'set_link', { name: 'bureau', up: branche }); dire(`câble de ${p} : ${branche ? 'branché' : 'débranché'}`); return rendre(200); }
    // Cette machine va se mettre en veille prolongée : son arrêt est attendu, et elle se rallume au bout du délai.
    if (quoi === 'veille') { const { p, secondes } = JSON.parse(await lireCorps(req)); veilles[p] = secondes; return rendre(200); }
    return rendre(404);
  } catch (e) { dire(`rendez-vous : ${e.stack}`); return rendre(500, e.message); }
});
serveur.listen(7000, '10.78.0.1');

/** L'horloge de B avance de 90 secondes sur celle de A, comme entre deux vrais ordinateurs mal réglés. */
const horloge = (p) => new Date(Date.now() + 3_600_000 + (p === 'b' ? 90_000 : 0)).toISOString().slice(0, 19);
const machines = {};
function allumer(p) {
  const i = p === 'a' ? 0 : 1;
  const f = (n) => join(D, n);
  const m = spawn('qemu-system-x86_64', [
    '-name', p, '-machine', 'q35,accel=kvm,smm=off', '-cpu', 'host,hv_relaxed,hv_spinlocks=0x1fff,hv_vapic,hv_time', '-smp', '2', '-m', '6G',
    '-drive', 'if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd', '-drive', `if=pflash,format=raw,file=${f(`vars-${p}.fd`)}`,
    '-drive', `if=none,id=disque,format=qcow2,cache=unsafe,discard=unmap,file=${f(`disque-${p}.qcow2`)}`, '-device', `nvme,drive=disque,serial=essai${p},bootindex=1`,
    '-drive', `if=none,id=win,media=cdrom,readonly=on,file=${f('windows.iso')}`, '-device', 'ide-cd,drive=win,bus=ide.0,bootindex=2',
    '-drive', `if=none,id=essai,media=cdrom,readonly=on,file=${f(`essai-${p}.iso`)}`, '-device', 'ide-cd,drive=essai,bus=ide.1',
    '-netdev', `tap,id=n1,ifname=bureau-${p},script=no,downscript=no`, '-device', `e1000e,id=bureau,netdev=n1,mac=52:54:00:77:00:0${i + 1}`,
    '-netdev', `tap,id=n2,ifname=essai-${p},script=no,downscript=no`, '-device', `e1000e,id=pilote,netdev=n2,mac=52:54:00:78:00:0${i + 1}`,
    '-device', 'VGA,edid=on,xres=1440,yres=900', '-display', 'none', '-device', 'qemu-xhci', '-device', 'usb-tablet',
    '-rtc', `base=${horloge(p)}`, '-qmp', `unix:${f(`qmp-${p}`)},server=on,wait=off`,
  ], { stdio: ['ignore', 'inherit', 'inherit'] });
  machines[p] = m;
  m.on('exit', (c) => {
    const secondes = veilles[p];
    dire(`machine ${p} arrêtée (${c})${secondes ? `, en veille ${secondes} s` : ''}`);
    if (!secondes) { fin[p] ??= 'machine arrêtée'; return; }
    delete veilles[p];
    setTimeout(() => { vuA[p] = Date.now(); allumer(p); dire(`machine ${p} rallumée`); }, secondes * 1_000);
  });
}
for (const p of ['a', 'b']) allumer(p);

/** Le disque d'installation demande « appuyez sur une touche » pendant quelques secondes. */
async function appuyer(...lesquels) {
  for (let i = 0; i < 25; i++) {
    await attendre(1_000);
    for (const p of lesquels) await qmp(p, 'send-key', { keys: [{ type: 'qcode', data: 'ret' }] }).catch(() => undefined);
  }
}
const reprises = { a: 0, b: 0 };
let vues = 0;

let code = 1;
try {
  await appuyer('a', 'b');
  const limite = debut + 120 * 60_000;
  let prochaine = 1;
  while (!(fin.a && fin.b) && Date.now() < limite) {
    await attendre(5_000);
    const minutes = (Date.now() - debut) / 60_000;
    // Premières minutes de l'installation, une image toutes les 40 secondes : ce qui l'interrompt ne se voit que là.
    if (minutes < 6 && minutes > (vues + 1) * 0.66) { vues += 1; await image('a', 'installation'); }
    for (const p of minutes < 30 ? ['a', 'b'] : []) {
      if (reprises[p] >= 2 || !(await surInvite(p))) continue;
      reprises[p] += 1;
      dire(`${p} : installation de Windows interrompue, reprise depuis le disque (${reprises[p]} sur 2)`);
      await qmp(p, 'system_reset').catch((e) => dire(`reprise de ${p} : ${e.message}`));
      await appuyer(p);
    }
    if (minutes >= prochaine) {
      const muet = ['a', 'b'].filter((p) => Date.now() - vuA[p] > 4 * 60_000);
      for (const p of muet) await image(p, 'sans nouvelles');
      prochaine = minutes + 5;
      if (['a', 'b'].some((p) => !fin[p] && Date.now() - vuA[p] > 45 * 60_000)) { dire('un ordinateur ne donne plus de nouvelles depuis 45 minutes'); break; }
    }
    // Un ordinateur en échec laisse l'autre l'attendre pour rien.
    if (['a', 'b'].some((p) => fin[p] && fin[p] !== '0')) { await attendre(60_000); break; }
  }
  for (const p of ['a', 'b']) await image(p, 'à la fin');
  dire(`fin : A ${fin.a ?? 'sans réponse'}, B ${fin.b ?? 'sans réponse'}`);
  code = fin.a === '0' && fin.b === '0' ? 0 : 1;
} finally {
  for (const m of Object.values(machines)) m.kill();
}
process.exit(code);
