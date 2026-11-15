/**
 * F3B partie B (leçons 2 et 3 de l'audit croisé) — fichiers du dossier FORGÉS : un message n'apparaît jamais à tort, la liste n'est
 * jamais bloquée, rien n'est écrit dans le dossier (ni rangé, ni temporaire), et un identifiant forgé passé à « Fermer » est refusé
 * en entier, réglages octet pour octet inchangés. Postes simulés ; l'en-tête n'étant pas couvert par le code de contrôle, un
 * fichier forgé cohérent est fabriqué à partir d'un vrai (le corps est gardé).
 */
import { mkdirSync, readFileSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { endNotices } from '../../src/backend/modules/projectfile/end-notices';
import { call, relayKit, tree, type RelayKit } from './f3-montage';
import { folderListing, forgeFile, lend, marieGivesBack, names, notices, take } from './f3b-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const OTHER = '99999999-9999-4999-8999-999999999999';

/** Prêt de Paul à Marie, retour de Marie ; Paul n'a rien fait. */
async function returned() {
  kit = await relayKit({ lea: true });
  await lend(kit);
  await take(kit);
  await marieGivesBack(kit);
}
const settingsBytes = () => readFileSync(kit.paul.app.settings.file, 'utf8');

describe('F3B partie B — fichiers forgés du dossier', () => {
  it('un retour qui répond à l’offre d’un autre prêt, ou d’une autre personne : aucun message', async () => {
    await returned();
    const { back } = names(kit);
    // Le vrai retour est retiré du jeu : on le remplace par des copies forgées.
    forgeFile(kit, back, '20261030-Forge-un.posprojet', (h) => {
      h.relay.inReplyTo = OTHER;
    });
    forgeFile(kit, back, '20261030-Forge-deux.posprojet', (h) => {
      h.createdBy = { id: 'x', name: 'Mallory' };
      h.relay.from = { id: 'x', name: 'Mallory' };
    });
    const before = tree(kit.shared);
    const out = (await notices(kit.paul)).map((n) => n.fromName);
    // Le vrai retour reste le seul à répondre à l'offre de Paul avec le nom de la contrepartie.
    expect(out).toEqual(['Marie']);
    expect(tree(kit.shared)).toEqual(before);
  });

  it('une offre « repris » pour un autre projet ou plus ancienne que l’état commun : aucun message', async () => {
    await returned();
    const { gift } = names(kit);
    forgeFile(kit, gift, '20261030-Autre-projet.posprojet', (h) => {
      h.project.id = OTHER;
      h.createdBy = { id: 'lea', name: 'Léa' };
      h.relay.takeover = true;
      h.history.events = 500;
    });
    forgeFile(kit, gift, '20261030-Vieille-reprise.posprojet', (h) => {
      h.createdBy = { id: 'lea', name: 'Léa' };
      h.relay.takeover = true;
      h.history.events = 1;
    });
    expect((await notices(kit.paul)).map((n) => n.kind)).toEqual(['returned']);
  });

  it('une reprise plus récente par une autre personne dit « repris », avec un nom nettoyé et borné', async () => {
    kit = await relayKit({ lea: true });
    await lend(kit);
    const { gift } = names(kit);
    const hostile = `Léa‮\u0000\n${'y'.repeat(400)}`;
    // Fichier signé par le sceau de Léa, que Paul a reconnue (un en-tête resigné ; le nom dans l'en-tête est hostile).
    forgeFile(kit, gift, '20261030-Reprise-de-Lea.posprojet', (h) => {
      h.createdBy = { id: 'lea', name: hostile };
      h.relay.takeover = true;
      h.history.events += 5;
      h.relay.relayId = OTHER;
    }, kit.lea!.secrets);
    const out = await notices(kit.paul);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe('taken_over');
    expect(out[0]!.text).not.toMatch(/[‮\u0000\n]/);
    expect(out[0]!.text.length).toBeLessThan(400);
    expect(out[0]!.text).not.toMatch(/motif/i);
  });

  it('F1B (D-88) : le même en-tête réécrit mais NON resigné, ou signé par un inconnu, ne fabrique aucun message', async () => {
    kit = await relayKit({ lea: true });
    await lend(kit);
    const { gift } = names(kit);
    const forge = (h: any) => {
      h.createdBy = { id: 'lea', name: 'Léa' };
      h.relay.takeover = true;
      h.history.events += 5;
      h.relay.relayId = OTHER;
    };
    forgeFile(kit, gift, '20261030-Reprise-non-signee.posprojet', forge); // l'ancienne signature ne correspond plus
    const before = tree(kit.shared);
    expect(await notices(kit.paul)).toEqual([]);
    expect(tree(kit.shared)).toEqual(before);
    // Signé par Léa que Paul a reconnue : le même fichier, lui, dit « repris ».
    forgeFile(kit, gift, '20261030-Reprise-signee.posprojet', forge, kit.lea!.secrets);
    expect((await notices(kit.paul)).map((n) => n.kind)).toEqual(['taken_over']);
  });

  it('un dépôt de moi-même sous mon ancien nom ou mon identifiant ne dit rien', async () => {
    kit = await relayKit();
    await lend(kit);
    const { gift } = names(kit);
    forgeFile(kit, gift, '20261030-Moi-meme.posprojet', (h) => {
      h.relay.takeover = true;
      h.history.events += 9;
      h.createdBy = { id: 'autre', name: 'Paul' };
    });
    forgeFile(kit, gift, '20261030-Moi-aussi.posprojet', (h) => {
      h.relay.takeover = true;
      h.history.events += 9; // même identifiant que Paul
    });
    expect(await notices(kit.paul)).toEqual([]);
  });

  it('taille ou en-tête discordants, auteur absent : jamais une preuve, la liste n’est pas bloquée', async () => {
    await returned();
    const { back } = names(kit);
    const shortened = `${kit.reserved}/20261030-Tronque.posprojet`;
    writeFileSync(shortened, readFileSync(`${kit.reserved}/${back}`));
    truncateSync(shortened, 600);
    forgeFile(kit, back, '20261030-Sans-auteur.posprojet', (h) => {
      delete h.createdBy;
    });
    forgeFile(kit, back, '20261030-Sha-hors-forme.posprojet', (h) => {
      h.body.sha256 = 'ZZ';
    });
    const out = await notices(kit.paul);
    expect(out).toHaveLength(1); // seul le vrai retour compte
  });

  it('noms réservés, liens, dossiers, flux : ignorés, rien n’est rangé ni écrit', async () => {
    await returned();
    const { back } = names(kit);
    const src = `${kit.reserved}/${back}`;
    for (const n of ['CON.posprojet', 'NUL.posprojet', 'a:b.posprojet', 'fin.posprojet.', 'x.posprojet:flux']) {
      // Windows (NTFS) retire le point final (« fin.posprojet. » devient « fin.posprojet », une vraie copie du retour, nom valide) et
      // « x.posprojet:flux » crée « x.posprojet » (vide) avec un flux : ces deux noms ne peuvent pas y être éprouvés tels quels.
      if (process.platform === 'win32' && (n === 'fin.posprojet.' || n === 'x.posprojet:flux')) continue;
      try {
        writeFileSync(`${kit.reserved}/${n}`, readFileSync(src));
      } catch {
        /* le système refuse : tant mieux */
      }
    }
    mkdirSync(`${kit.reserved}/dossier.posprojet`);
    try {
      symlinkSync(src, `${kit.reserved}/lien.posprojet`);
    } catch {
      /* pas de lien possible ici */
    }
    const before = folderListing(kit);
    const treeBefore = tree(kit.shared);
    expect((await notices(kit.paul)).map((n) => n.kind)).toEqual(['returned']);
    expect(folderListing(kit)).toEqual(before);
    expect(tree(kit.shared)).toEqual(treeBefore);
    expect(folderListing(kit).some((f) => f.includes('.project-os-tmp'))).toBe(false);
  });

  it('liste tronquée : un message d’un fichier non lu n’apparaît pas ; aucune erreur, aucune écriture', async () => {
    await returned();
    const session = kit.paul.app.requireSession();
    const out = await endNotices({ session, settings: kit.paul.app.settings, profile: kit.paul.app.profile() }, { maxFiles: 0 });
    expect(out).toEqual({ notices: [] });
    const out2 = await endNotices({ session, settings: kit.paul.app.settings, profile: kit.paul.app.profile() }, { maxEntries: 1 });
    expect(Array.isArray(out2.notices)).toBe(true);
  });

  it('« Fermer » avec un identifiant forgé : refusé en entier, réglages octet pour octet inchangés', async () => {
    await returned();
    const [n] = await notices(kit.paul);
    const before = settingsBytes();
    const sha = 'a'.repeat(64);
    const forged = [
      `${OTHER}:returned:${sha}`, // prêt qui n'est pas celui de ce poste (ni d'un autre projet)
      `${n!.id.slice(0, 36)}:returned:${'Z'.repeat(64)}`,
      `${n!.id.slice(0, 36)}:rendu:${sha}`,
      `${n!.id}‮`,
      `${n!.id}\n`,
      '',
      'x'.repeat(5000),
      '../../etc/passwd',
      `${kit.seed.projectId}:returned:${sha}`, // identifiant de PROJET : jamais un identifiant de message
    ];
    for (const id of forged) {
      await expect(call(kit.paul.app, 'projectfile.dismissEndNotice', { id })).rejects.toBeTruthy();
    }
    await expect(call(kit.paul.app, 'projectfile.dismissEndNotice', { id: n!.id, extra: 1 } as never)).rejects.toBeTruthy();
    expect(settingsBytes()).toBe(before);
    expect(kit.paul.app.requireSession().db.all('SELECT * FROM events WHERE action LIKE ?', '%notice%')).toEqual([]);
  });

  it('chez un second poste : le même identifiant forgé est refusé, rien n’est écrit', async () => {
    await returned();
    const [n] = await notices(kit.paul);
    const before = readFileSync(kit.marie.app.settings.file, 'utf8');
    // Marie n'a aucun prêt ouvert : l'identifiant de Paul n'est pas un prêt de Marie.
    await expect(call(kit.marie.app, 'projectfile.dismissEndNotice', { id: n!.id })).rejects.toBeTruthy();
    expect(readFileSync(kit.marie.app.settings.file, 'utf8')).toBe(before);
    expect(await notices(kit.marie)).toEqual([]);
  });

  it('plus de cent messages fermés : les plus anciens sortent ; réglages illisibles ou forgés : profil et espaces conservés', async () => {
    await returned();
    const space = kit.paul.app.requireSession().info.id;
    kit.paul.app.settings.update((d) => {
      d.endNoticesClosed[space] = Array.from({ length: 150 }, (_, i) => `${String(i).padStart(36, '0')}:returned:${'b'.repeat(64)}`);
    });
    const [n] = await notices(kit.paul);
    await call(kit.paul.app, 'projectfile.dismissEndNotice', { id: n!.id });
    const list = kit.paul.app.settings.get().endNoticesClosed[space]!;
    expect(list).toHaveLength(100);
    expect(list.at(-1)).toBe(n!.id);
    // Fichier de réglages altéré à la main : la valeur illisible ne fait perdre ni le profil ni les espaces récents.
    const file = kit.paul.app.settings.file;
    const current = JSON.parse(readFileSync(file, 'utf8'));
    current.endNoticesClosed = { [space]: [1, { a: 2 }], autre: 'texte' };
    writeFileSync(file, JSON.stringify(current));
    const reloaded = new AppSettingsStore(file.replace(/settings\.json$/, ''));
    expect(reloaded.get().profile).toEqual(current.profile);
    expect(reloaded.get().recent).toEqual(current.recent);
    expect(reloaded.get().endNoticesClosed[space] ?? []).toEqual([]);
    current.endNoticesClosed = 'n’importe quoi';
    writeFileSync(file, JSON.stringify(current));
    expect(new AppSettingsStore(file.replace(/settings\.json$/, '')).get().endNoticesClosed).toEqual({});
  });
});
