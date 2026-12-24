/** Le programme du petit serveur d'équipe (D-541) tel qu'il est remis : construit, lancé à part, coupé net, copié. Sur GitHub sous Windows : installé pour de vrai. */
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildForWindows, buildTeamServer } from '../../scripts/build-team-server.mjs';
import { ServerClient } from '../../src/backend/modules/team/transport/server/client';
import { parseServerAddress } from '../../src/core/contracts/team-server';
import { CODE_FILE } from '../../src/team-server/access';
import { TeamStore } from '../../src/team-server/store';
import { lots, textes } from '../helpers/equipe-dossier';
import { jamais, PosteServeur, type ServeurEssai } from '../helpers/equipe-serveur';

const racine = realpathSync.native(mkdtempSync(join(tmpdir(), 'pos-programme-')));
const programme = join(racine, 'programme');
const lances: ChildProcess[] = [];

const portLibre = (): Promise<number> => new Promise((fait) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address() as { port: number };
    s.close(() => fait(port));
  });
});
const commande = (...args: string[]): Promise<{ code: number; sortie: string }> => new Promise((fait) => {
  execFile(process.execPath, [join(programme, 'serveur.js'), ...args], (e, out, err) => fait({ code: e ? Number(e.code) : 0, sortie: `${out}${err}`.trim() }));
});
async function demarre(donnees: string, ...options: string[]): Promise<{ enfant: ChildProcess; journal: () => string }> {
  const enfant = spawn(process.execPath, [join(programme, 'serveur.js'), 'demarrer', '--donnees', donnees, ...options]);
  lances.push(enfant);
  let journal = '';
  await new Promise<void>((fait, rate) => {
    const lit = (part: Buffer) => {
      journal += part.toString();
      if (journal.includes('Données :')) fait();
    };
    enfant.stdout.on('data', lit);
    enfant.stderr.on('data', lit);
    enfant.once('close', () => rate(new Error(journal)));
  });
  return { enfant, journal: () => journal };
}
const arret = (enfant: ChildProcess, signal: NodeJS.Signals): Promise<number | null> => new Promise((fait) => {
  enfant.once('exit', (code) => fait(code));
  enfant.kill(signal);
});
const posteDe = (adresse: string, teamId: string = randomUUID()) => {
  const { origin, pin } = parseServerAddress(adresse)!;
  return new PosteServeur({ origine: origin, pin } as ServeurEssai, teamId);
};

beforeAll(async () => {
  await buildTeamServer(programme);
});
afterEach(() => {
  for (const enfant of lances.splice(0)) enfant.kill('SIGKILL');
});
afterAll(() => rmSync(racine, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

describe('programme', () => {
  it('démarre, donne son adresse, tient à un arrêt brutal, se copie pendant qu’il tourne', async () => {
    const donnees = join(racine, 'donnees');
    const port = String(await portLibre());
    const options = ['--port', port, '--adresse', '127.0.0.1', '--ecoute', '127.0.0.1'];
    const premier = await demarre(donnees, ...options);
    const lien = (await commande('lien', '--donnees', donnees)).sortie;
    const { code } = parseServerAddress(lien)!;
    expect(lien).toMatch(new RegExp(`^https://127\\.0\\.0\\.1:${port}/#empreinte=[0-9a-f]{64}&code=[0-9A-Z-]+$`));
    expect(premier.journal()).not.toContain(code);
    expect(await commande('verifier', '--donnees', donnees)).toMatchObject({ code: 0 });
    expect(await commande('demarrer', '--donnees', donnees, '--port', String(await portLibre()))).toMatchObject({ code: 1, sortie: expect.stringContaining('tourne déjà') });

    const ana = posteDe(lien);
    ana.equipe = { seen: {}, devices: [ana.fiche(true)] };
    await ana.transport.enter(jamais, code!);
    await ana.transport.append('team', 1, lots(1, 5), jamais);
    await arret(premier.enfant, 'SIGKILL');
    expect(await commande('verifier', '--donnees', donnees)).toMatchObject({ code: 1 });
    // Sans redonner aucun réglage.
    await demarre(donnees);
    await ana.transport.append('team', 6, lots(6, 6), jamais);
    expect(textes(await ana.transport.read({ scope: 'team', deviceId: ana.deviceId, from: 1, to: 9 }, jamais))).toEqual(textes(lots(1, 6)));
    expect((await commande('lien', '--donnees', donnees)).sortie).toBe(lien.replace(/&code=.*/, ''));

    const [copie, dossier] = [join(racine, 'copie'), join(racine, 'dossier')];
    expect(await commande('sauvegarder', copie, '--donnees', donnees)).toMatchObject({ code: 0 });
    // Ce qui arriverait après la copie manquerait au dossier partagé.
    expect(await commande('exporter', dossier, '--donnees', donnees)).toMatchObject({ code: 1, sortie: expect.stringContaining('Arrêtez d’abord le serveur') });
    expect(existsSync(dossier)).toBe(false);
    expect(await commande('sauvegarder', join(donnees, 'dedans'), '--donnees', donnees)).toMatchObject({ code: 1 });
    if (process.platform === 'win32') {
      expect(await commande('sauvegarder', join(donnees.toUpperCase(), 'dedans'), '--donnees', donnees)).toMatchObject({ code: 1, sortie: expect.stringContaining('en dehors') });
      const libre = [...'QRSTUVWXYZ'].find((l) => !existsSync(`${l}:\\`))!;
      expect(await commande('exporter', `${libre}:\\Equipe`, '--donnees', donnees)).toMatchObject({ code: 1, sortie: expect.stringContaining('introuvable') });
      expect(await commande('exporter', '\\\\localhost\\partage-absent\\Equipe', '--donnees', donnees)).toMatchObject({ code: 1, sortie: expect.stringContaining('introuvable') });
    }
    expect(existsSync(join(donnees, 'dedans'))).toBe(false);

    // La sauvegarde remise sur une autre machine : même adresse, même équipe, mêmes admis.
    if (process.platform !== 'win32') expect(await arret(lances.at(-1)!, 'SIGTERM')).toBe(0);
    else await arret(lances.at(-1)!, 'SIGKILL');
    expect(await commande('exporter', dossier, '--donnees', donnees)).toMatchObject({ code: 0 });
    expect(existsSync(join(dossier, 'serveur'))).toBe(false);
    expect((await TeamStore.open(dossier)).heads()).toMatchObject([{ deviceId: ana.deviceId, seq: 6 }]);
    const neuve = join(racine, 'neuve');
    cpSync(copie, neuve, { recursive: true });
    await demarre(neuve);
    expect(await ana.transport.heads(jamais)).toMatchObject([{ seq: 6 }]);

    const nouveau = (await commande('nouveau-code', '--donnees', neuve)).sortie;
    const bo = posteDe(nouveau, ana.teamId);
    expect(await bo.transport.enter(jamais, parseServerAddress(nouveau)!.code!)).toBe('admin');
  }, 60_000);

  it('réglages impossibles à écrire : le programme s’arrête et rend le port, au lieu de répondre à moitié', async () => {
    const donnees = join(racine, 'bloque');
    const port = await portLibre();
    // Un dossier plein à la place du fichier : aucun système ne laisse le remplacer.
    mkdirSync(join(donnees, 'serveur', 'reglages.json', 'plein'), { recursive: true });
    await expect(demarre(donnees, '--port', String(port), '--adresse', '127.0.0.1', '--ecoute', '127.0.0.1')).rejects.toThrow('reglages.json');
    await expect(fetch(`https://127.0.0.1:${port}/v1/etat`)).rejects.toMatchObject({ cause: { code: 'ECONNREFUSED' } });
    expect(await commande('verifier', '--donnees', donnees)).toMatchObject({ code: 1 });
  });

  it('un code ne sert pas deux fois par une sauvegarde ; dossier « serveur » perdu, « lien » suffit à reprendre la main', async () => {
    const [donnees, copie, neuve] = [join(racine, 'code'), join(racine, 'code-copie'), join(racine, 'code-neuve')];
    const options = ['--port', String(await portLibre()), '--adresse', '127.0.0.1', '--ecoute', '127.0.0.1'];
    expect(await commande('lien', '--donnees', donnees)).toMatchObject({ code: 1, sortie: expect.stringContaining('encore démarré') });
    const premier = await demarre(donnees, ...options);
    const lien = (await commande('lien', '--donnees', donnees)).sortie;
    const ana = posteDe(lien);
    ana.equipe = { seen: {}, devices: [ana.fiche(true)] };
    await ana.transport.enter(jamais, parseServerAddress(lien)!.code!);
    await ana.transport.append('team', 1, lots(1, 2), jamais);

    const vieux = parseServerAddress((await commande('nouveau-code', '--donnees', donnees)).sortie)!.code!;
    // Une copie faite par une version plus ancienne pouvait l'avoir gardé.
    mkdirSync(join(copie, 'serveur'), { recursive: true });
    writeFileSync(join(copie, 'serveur', CODE_FILE), vieux);
    expect(await commande('sauvegarder', copie, '--donnees', donnees)).toMatchObject({ code: 0 });
    expect(readdirSync(join(copie, 'serveur')).sort()).toEqual(['acces.json', 'certificat.pem', 'cle.pem', 'reglages.json']);
    await arret(premier.enfant, 'SIGKILL');
    cpSync(copie, neuve, { recursive: true });
    const remis = await demarre(neuve);
    await expect(posteDe(lien, ana.teamId).transport.enter(jamais, vieux)).rejects.toMatchObject({ why: 'code' });
    await arret(remis.enfant, 'SIGKILL');

    rmSync(join(neuve, 'serveur'), { recursive: true });
    expect((await demarre(neuve, ...options)).journal()).toContain('Données');
    const autre = (await commande('lien', '--donnees', neuve)).sortie;
    const revenue = posteDe(autre, ana.teamId);
    expect(await revenue.transport.enter(jamais, parseServerAddress(autre)!.code!)).toBe('admin');
  }, 60_000);

  it('pannes du système dites en français, réglage mal écrit refusé', async () => {
    const port = await portLibre();
    await demarre(join(racine, 'pris'), '--port', String(port), '--adresse', '127.0.0.1', '--ecoute', '127.0.0.1');
    expect(await commande('demarrer', '--donnees', join(racine, 'second'), '--port', String(port), '--ecoute', '127.0.0.1')).toMatchObject({ code: 1, sortie: expect.stringContaining(`déjà du port ${port}`) });
    expect(await commande('demarrer', '--donnees', join(programme, 'serveur.js'), '--port', String(port))).toMatchObject({ code: 1, sortie: expect.stringMatching(/pas un dossier|n’existe pas/) });
    vi.stubEnv('EQUIPE_SANS_TLS', 'peut-être');
    try {
      expect(await commande('verifier', '--donnees', join(racine, 'pris'))).toMatchObject({ code: 1, sortie: 'EQUIPE_SANS_TLS vaut 1 ou 0, pas « peut-être ».' });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('derrière un relais : sans certificat, adresse publique exigée', async () => {
    const donnees = join(racine, 'relais');
    const port = await portLibre();
    expect(await commande('demarrer', '--donnees', donnees, '--sans-tls')).toMatchObject({ code: 1, sortie: expect.stringContaining('adresse publique') });
    await demarre(donnees, '--sans-tls', '--port', String(port), '--ecoute', '127.0.0.1', '--adresse', 'equipe.exemple.fr');
    expect(await (await fetch(`http://127.0.0.1:${port}/v1/etat`)).json()).toMatchObject({ format: 'project-os/team-server', teamId: null });
    expect((await commande('lien', '--donnees', donnees)).sortie).toMatch(/^https:\/\/equipe\.exemple\.fr\/#code=/);
    expect(await commande('verifier', '--donnees', donnees)).toMatchObject({ code: 0 });
  });

  it('mauvaise commande : dite, sans trace', async () => {
    for (const args of [['danser'], ['demarrer'], ['demarrer', '--donnees', racine, '--port', '0'], ['demarrer', '--bidule'], ['exporter', '--donnees', join(racine, 'vide')]]) {
      const { code, sortie } = await commande(...args);
      expect(code, args.join(' ')).toBe(1);
      expect(sortie).not.toMatch(/^\s+at /m);
    }
  });
});

/** Change la machine (tâche planifiée, pare-feu, Program Files) : sur les machines jetables de GitHub seulement. */
describe.runIf(process.platform === 'win32' && process.env.GITHUB_ACTIONS === 'true')('installation Windows', () => {
  const depuis = (cwd: string, script: string, ...args: string[]): Promise<string> => new Promise((fait, rate) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], { cwd, timeout: 120_000 }, (e, out, err) => (e ? rate(new Error(`${out}\n${err}`)) : fait(out)));
  });
  const powershell = (script: string, ...args: string[]): Promise<string> => depuis(racine, script, ...args);
  const lance = (commande: string): Promise<string> => new Promise((fait, rate) => {
    execFile('powershell.exe', ['-NoProfile', '-Command', commande], { timeout: 60_000 }, (e, out, err) => (e ? rate(new Error(`${out}\n${err}`)) : fait(out)));
  });
  it('refuse avant de rien créer, installe, répond sous le compte de service, se met à jour, se retire en gardant les données', async () => {
    const paquet = await buildForWindows(join(racine, 'Paquet à installer'));
    const installer = join(paquet, 'installer.ps1');
    // Sans espaces : PowerShell coupe ses erreurs à la largeur de la fenêtre.
    const refusDe = (script: string, ...args: string[]): Promise<string> => powershell(script, ...args).then(() => 'accepté', (e: Error) => e.message.replace(/\s+/g, ''));
    const refus = (...args: string[]): Promise<string> => refusDe(installer, ...args);
    const donnees = join(racine, 'Données serveur');
    mkdirSync(join(racine, 'sauvegardes'));
    const port = String(await portLibre());

    expect(await refus('-Donnees', donnees, '-Sauvegarde', donnees.toUpperCase())).toContain('endehorsdes');
    const libre = [...'QRSTUVWXYZ'].find((l) => !existsSync(`${l}:\\`))!;
    expect(await refus('-Donnees', donnees, '-Sauvegarde', `${libre}:\\`)).toContain('estabsentouvide');
    expect(await refus('-Donnees', join(process.env.ProgramFiles!, 'Project OS Serveur', 'donnees'))).toContain('estceluiduprogramme');
    // Machine neuve et dossier mal écrit : jamais un serveur vide à la place de l'équipe à reprendre.
    expect(await refus('-Donnees', donnees, '-Reprendre')).toContain('reprendredans');
    // Décompression partielle, ou fichier retiré par un antivirus : dit avant de rien créer.
    const incomplet = join(racine, 'Paquet incomplet');
    cpSync(paquet, incomplet, { recursive: true });
    rmSync(join(incomplet, 'LISEZ-MOI.txt'));
    expect(await refusDe(join(incomplet, 'installer.ps1'), '-Donnees', donnees)).toContain('estincomplet:LISEZ-MOI.txt');
    expect(existsSync(donnees)).toBe(false);
    // Arrêt en route, ici un dossier demandé sous un fichier : celui des données, déjà créé et resté vide, repart. La suite passe donc sans -Reprendre.
    expect(await refus('-Donnees', donnees, '-Sauvegarde', join(incomplet, 'LICENCES.txt'))).toContain('NewItemCommand');
    expect(existsSync(donnees)).toBe(false);

    const sortie = await powershell(installer, '-Adresse', '127.0.0.1', '-Port', port, '-Donnees', donnees, '-Sauvegarde', join(racine, 'sauvegardes'));
    const lien = sortie.trim().split(/\r?\n/).at(-1)!;
    const adresse = parseServerAddress(lien)!;
    expect(adresse).toMatchObject({ origin: `https://127.0.0.1:${port}` });
    const copies = join(racine, 'sauvegardes', 'Project OS Serveur');
    expect(sortie).toContain(`Copie de nuit : vers ${copies}`);
    const publics = await lance("@(Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' }).Count");
    expect(sortie.includes('Set-NetConnectionProfile')).toBe(publics.trim() !== '0');
    const ana = posteDe(lien);
    ana.equipe = { seen: {}, devices: [ana.fiche(true)] };
    await ana.transport.enter(jamais, adresse.code!);
    await ana.transport.append('team', 1, lots(1, 3), jamais);
    // Comme après une reprise dont le premier démarrage a raté : le dossier garde les réglages d'une autre machine, et la tâche ceux qui ont été
    // demandés. Le dossier des copies est reconnu en minuscules.
    writeFileSync(join(donnees, 'serveur', 'reglages.json'), JSON.stringify({ port: await portLibre(), plain: false, address: 'ancienne-machine', host: null }));
    // Puis sans aucun réglage, comme le dit le guide : le serveur garde son dossier, qui n'est pas celui par défaut.
    for (const reglages of [['-Donnees', donnees, '-Sauvegarde', join(racine, 'sauvegardes').toLowerCase()], []]) {
      const maj = (await powershell(installer, ...reglages)).trim().split(/\r?\n/).at(-1)!;
      expect(maj).toBe(lien.replace(/&code=.*/, ''));
      expect(await ana.transport.heads(jamais)).toMatchObject([{ seq: 3 }]);
    }
    expect(existsSync(join(process.env.ProgramData!, 'Project OS Serveur'))).toBe(false);
    // Mise à jour arrêtée en route, par un fichier qu'un autre programme tient : l'équipe est coupée, c'est dit, et la commande donnée la remet.
    const teneur = spawn('powershell.exe', ['-NoProfile', '-Command', `$f = [IO.File]::Open('${join(paquet, 'LISEZ-MOI.txt')}', 'Open', 'Read', 'None'); 'tenu'; Start-Sleep 90`]);
    lances.push(teneur);
    await new Promise((fait) => teneur.stdout.once('data', fait));
    expect(await refus()).toContain("Start-ScheduledTask-TaskName'ProjectOSServeur'");
    await expect(new ServerClient(adresse).state(jamais)).rejects.toMatchObject({ why: 'unreachable' });
    await arret(teneur, 'SIGKILL');
    await lance("Start-ScheduledTask -TaskName 'Project OS Serveur'");
    await vi.waitFor(async () => expect(await ana.transport.heads(jamais)).toMatchObject([{ seq: 3 }]), { timeout: 30_000, interval: 1_000 });
    // Un autre dossier mettrait un serveur vide à la place de celui de l'équipe : rien n'est créé, et le serveur continue.
    const autre = join(racine, 'Autre dossier');
    expect(await refus('-Donnees', autre)).toContain('desinstaller.ps1');
    expect(existsSync(autre)).toBe(false);
    expect(await ana.transport.heads(jamais)).toMatchObject([{ seq: 3 }]);
    // La copie de nuit, sous le compte de service, dans un dossier que les autres comptes ne lisent pas.
    await lance("Start-ScheduledTask -TaskName 'Project OS Serveur - sauvegarde'");
    await vi.waitFor(async () => {
      const issue = (await lance("$t = Get-ScheduledTask -TaskName 'Project OS Serveur - sauvegarde'; \"$($t.State) $(($t | Get-ScheduledTaskInfo).LastTaskResult)\"")).trim();
      expect({ issue, copie: existsSync(copies) ? readdirSync(copies, { recursive: true }) : [] }).toEqual({ issue: 'Ready 0', copie: expect.arrayContaining([join('serveur', 'cle.pem')]) as unknown });
    }, { timeout: 40_000, interval: 1_000 });
    for (const dossier of [donnees, copies]) {
      const acces = await lance(`[IO.Directory]::GetAccessControl('${dossier}').Access | ForEach-Object { $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value }`);
      expect([...new Set(acces.trim().split(/\s+/))].sort()).toEqual(['S-1-5-18', 'S-1-5-19', 'S-1-5-32-544']);
    }
    // Comme le dit LISEZ-MOI.txt, des mois plus tard : depuis le dossier à retirer. La fin dit où sont les données, et où allait la copie.
    const installe = join(process.env.ProgramFiles!, 'Project OS Serveur');
    const retrait = await depuis(installe, '.\\desinstaller.ps1');
    expect(retrait).toContain(racine);
    // Sans l'accent du dossier : cette sortie n'est pas en UTF-8.
    expect(retrait).toContain(`-Donnees "${join(racine, 'Donn')}`);
    expect(retrait.toLowerCase()).toContain(`es serveur" -sauvegarde "${join(racine, 'sauvegardes').toLowerCase()}"`);
    expect(existsSync(installe)).toBe(false);
    // Dossier déjà là sans serveur : jamais repris sans le dire.
    expect(await refus('-Donnees', donnees)).toContain('-Reprendre');
    // Sans -Donnees : la copie de nuit n'est proposée que si les données sont perdues.
    expect(await refus('-Sauvegarde', join(racine, 'sauvegardes'), '-Reprendre')).toContain('Seulementsiellessontperdues');
    // La sauvegarde copiée avec son propre dossier : l'équipe est un dossier plus bas, et c'est dit.
    expect(await refus('-Donnees', join(racine, 'sauvegardes'), '-Reprendre')).toContain('sauvegardes\\ProjectOSServeur:copiez');
    expect(await powershell(installer, '-Donnees', donnees, '-Reprendre')).toContain('Copie de nuit : aucune');
    expect(await ana.transport.heads(jamais)).toMatchObject([{ seq: 3 }]);
    // Une copie de nuit qui dure : la mise à jour attend son tour, et le serveur continue.
    const nuit = "-TaskName 'Project OS Serveur - sauvegarde'";
    await lance(`Register-ScheduledTask ${nuit} -User SYSTEM -Action (New-ScheduledTaskAction -Execute powershell.exe -Argument '-Command Start-Sleep 90'); Start-ScheduledTask ${nuit}; while ((Get-ScheduledTask ${nuit}).State -ne 'Running') { Start-Sleep -Milliseconds 200 }`);
    expect(await refus()).toContain('copiedenuitestencours');
    expect(await ana.transport.heads(jamais)).toMatchObject([{ seq: 3 }]);
    await powershell(join(paquet, 'desinstaller.ps1'));
    const client = new ServerClient(adresse);
    await expect(client.state(jamais)).rejects.toMatchObject({ why: 'unreachable' });
    expect(readFileSync(join(donnees, 'serveur', 'reglages.json'), 'utf8')).toContain(port);
    expect(existsSync(installe)).toBe(false);

    // Comme le laissait un installateur d'avant : les données dans le dossier du programme. La mise à jour le dit, avec le bon script de retrait.
    const dedans = join(installe, 'equipe');
    cpSync(paquet, installe, { recursive: true });
    rmSync(join(installe, 'installer.ps1'));
    cpSync(donnees, dedans, { recursive: true });
    const lancement = `"${join(installe, 'serveur.js')}" demarrer --donnees "${dedans}"`;
    await lance(`Register-ScheduledTask -TaskName 'Project OS Serveur' -Action (New-ScheduledTaskAction -Execute '${join(installe, 'node.exe')}' -Argument '${lancement}')`);
    for (const reglages of [[], ['-Donnees', autre]]) expect(await refus(...reglages)).toContain('installer\\desinstaller.ps1');
    expect(existsSync(autre)).toBe(false);
    // Le retrait n'ôte que le programme : la clé du serveur et ses réglages restent, et il dit où.
    expect(await powershell(join(paquet, 'desinstaller.ps1'))).toContain(`(${dedans})`);
    expect(readdirSync(installe)).toEqual(['equipe']);
    for (const nom of ['cle.pem', 'reglages.json']) expect(readFileSync(join(dedans, 'serveur', nom), 'utf8')).toBe(readFileSync(join(donnees, 'serveur', nom), 'utf8'));
    // Plus de tâche à relire, et le dossier est vide : il part, sans annoncer des données qu'il n'a pas vues.
    rmSync(dedans, { recursive: true });
    expect(await powershell(join(paquet, 'desinstaller.ps1'))).not.toContain('toujours');
    expect(existsSync(installe)).toBe(false);
  }, 420_000);
});
