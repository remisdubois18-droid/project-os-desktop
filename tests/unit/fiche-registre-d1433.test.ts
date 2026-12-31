/** D-1433 (UC-37) : fiche du registre remplie d'après les réglages. Noyau pur : ce qui est réglé se dit, ce qui n'est pas connu reste à compléter. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { countBlanks, REGISTER_DATA, registerBlocks, type RegisterBlock, type RegisterData, type RegisterFacts } from '../../src/core/retention/register';
import { registerDocxParts } from '../../src/core/retention/register-docx';
import { OLD_DATA_KINDS } from '../../src/core/retention/old-data';

const all = (on: boolean) => Object.fromEntries(REGISTER_DATA.map((k) => [k, on])) as Record<RegisterData, boolean>;
const rule = (kind: 'audio' | 'transcript', over = {}) => ({ kind, days: null, from: 'created' as const, justification: null, setBy: null, setAt: null, auto: null, lastAutoRun: null, ...over });
const EMPTY: RegisterFacts = {
  workspaceName: 'Essai', on: '2026-12-30', controller: null, data: all(false), password: 'none', lockAfterMinutes: null, recoverySheet: false, team: null, projectFolders: 0,
  services: [], readers: [], connections: [], recordings: { audio: rule('audio'), transcript: rule('transcript') }, closed: null,
  old: OLD_DATA_KINDS.map((kind) => ({ kind, months: null, count: null })), backups: null, keepPhotoPlace: false,
};
const FULL: RegisterFacts = {
  ...EMPTY, controller: 'Direction des projets', data: all(true), password: 'asked', lockAfterMinutes: 15, recoverySheet: true, team: { members: 4, projects: 2, place: 'folder' }, projectFolders: 1,
  services: [
    { label: 'Mistral AI', transcription: false, place: { zone: 'eu', country: 'France', contract: 'business' } },
    { label: 'Transcription du poste', transcription: true, place: { zone: 'station', country: null, contract: 'none' } },
  ],
  readers: [{ app: 'claude', projects: 1 }],
  connections: [{ what: 'Messagerie', count: 2 }, { what: 'Microsoft 365', count: 1 }],
  recordings: { audio: rule('audio', { days: 180, from: 'minutes', setAt: 'x', auto: { enabledBy: 'x', enabledAt: 'x' } }), transcript: rule('transcript', { setAt: 'x' }) },
  closed: { years: 5, mode: 'erase', setAt: '', setBy: '' },
  old: OLD_DATA_KINDS.map((kind) => ({ kind, months: kind === 'guests' ? 6 : null, count: null })),
  backups: { rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: 8, synced: null, network: true }, keepPhotoPlace: true,
};
const lines = (blocks: RegisterBlock[]) => blocks.flatMap((b) => (b.kind === 'table' ? b.rows.map((r) => r.join(' | ')) : [b.kind === 'field' ? `${b.label} : ${b.text}` : b.text]));
const line = (blocks: RegisterBlock[], start: string) => lines(blocks).find((l) => l.startsWith(start));

describe('fiche du registre (D-1433)', () => {
  it('rien de réglé : tout ce qui manque est laissé entre crochets, rien n’est inventé', () => {
    const b = registerBlocks(EMPTY);
    expect(line(b, 'Responsable du traitement')).toBe('Responsable du traitement : [organisation, adresse]');
    expect(line(b, 'Projets clos')).toContain('[aucune durée choisie');
    expect(line(b, 'Sauvegardes |')).toContain('[aucune sauvegarde programmée');
    expect(line(b, 'Aucun par un service d’IA')).toBe('Aucun par un service d’IA ni par un outil relié sur cet ordinateur.');
    expect(line(b, '[L’Espace de travail n’a pas de mot de passe')).toBeDefined();
    expect(line(b, 'Pas utilisé dans cet Espace de travail')).toContain('travail en équipe');
    for (const absent of ['Son des réunions', 'Invités', 'Parties prenantes', 'Contacts des fournisseurs', 'Copie de sécurité']) expect(line(b, absent), absent).toBeUndefined();
    expect(line(b, 'Données sensibles')).toContain('aucune n’est demandée');
    expect(countBlanks(b)).toBeGreaterThan(8);
  });

  it('chaque réglage se lit dans la fiche', () => {
    const b = registerBlocks(FULL);
    expect(line(b, 'Responsable du traitement')).toContain('Direction des projets [à vérifier');
    expect(line(b, 'Son des réunions')).toBe('Son des réunions | 6 mois après le compte rendu, ou après l’ajout de l’enregistrement s’il n’y a pas de compte rendu. Effacement automatique, à l’ouverture de l’Espace de travail');
    expect(line(b, 'Transcriptions')).toBe('Transcriptions | Sans limite [à justifier]');
    expect(line(b, 'Projets clos')).toBe('Projets clos | 5 ans après la clôture. Effacement à l’échéance, annoncé 30 jours avant');
    expect(line(b, 'Invités d’un événement, dans')).toBe('Invités d’un événement, dans un projet en cours | 6 mois après le dernier jour du programme, ou après l’ajout de l’invité s’il est plus tardif. Signalé, puis effacé à la main');
    expect(line(b, 'Courriels et invitations envoyés, dans')).toContain('[aucune durée choisie');
    expect(line(b, 'Sauvegardes |')).toBe('Sauvegardes | Chaque vendredi, dans un dossier en réseau [lequel, et qui l’administre]. 8 dernières gardées');
    expect(line(b, 'Les 4 membres de l’équipe')).toContain('2 projets partagés');
    expect(line(b, 'Mistral AI')).toContain('Union européenne');
    expect(line(b, 'Transcription du poste')).toContain('rien ne part');
    expect(line(b, 'L’application Claude (Anthropic)')).toContain('1 projet choisi');
    expect(line(b, 'Les outils reliés')).toContain('Messagerie (2), Microsoft 365. [');
    expect(lines(b).filter((l) => l.endsWith('[Garantie prévue par le contrat.]'))).toEqual(['Claude (Anthropic) : États-Unis. [Garantie prévue par le contrat.]']);
    expect(line(b, 'À vérifier aussi')).toBe('À vérifier aussi : les outils reliés ; le lieu d’échange de l’équipe. [Pays, et garantie prévue par le contrat.]');
    expect(line(b, 'Le lieu d’échange de l’équipe')).toContain('un dossier partagé [où');
    expect(line(b, 'Pays et contrats des services')).toContain('non vérifiées auprès du fournisseur');
    expect(line(b, 'Il se verrouille après 15 minutes')).toBeDefined();
    expect(line(b, 'Le lieu de la prise de vue reste')).toBeDefined();
    expect(line(b, 'Pas utilisé dans cet Espace de travail')).toBeUndefined();
  });

  it('un journal de chantier demande les incidents : la fiche ne dit plus qu’aucune donnée sensible n’est demandée (D-1521)', () => {
    const b = registerBlocks({ ...EMPTY, data: { ...all(false), siteLog: true, requesters: true } });
    expect(line(b, 'Données sensibles')).toContain('Un accident touche à la santé, un vol à une infraction [consigne donnée');
    expect(lines(b).join('\n')).not.toContain('aucune n’est demandée');
    expect(line(b, 'Personnes citées dans un journal de chantier')).toBeDefined();
    expect(line(b, 'Demandeurs et commanditaires du portefeuille')).toBeDefined();
  });

  it('ne rassure pas à tort : mot de passe retenu ici, sauvegardes dans un service en ligne, outils reliés sans IA', () => {
    const b = registerBlocks({ ...FULL, password: 'remembered', services: [], readers: [], team: null, backups: { ...FULL.backups!, synced: 'OneDrive', network: false } });
    expect(line(b, '[Cet ordinateur retient le mot de passe')).toContain('À décider.]');
    expect(lines(b).some((l) => l.includes('se verrouille'))).toBe(false);
    expect(line(b, 'Sauvegardes |')).toContain('dans un dossier synchronisé par OneDrive.');
    expect(line(b, 'Aucun par un service d’IA')).toBe('Aucun par un service d’IA sur cet ordinateur.');
    expect(line(b, 'À vérifier aussi')).toContain('les outils reliés ; OneDrive, pour les sauvegardes.');
    // Lieu inconnu : il est demandé, le chemin n'est pas recopié.
    expect(line(registerBlocks({ ...FULL, backups: { ...FULL.backups!, network: false } }), 'Sauvegardes |')).toContain('Chaque vendredi, [où : disque');
  });

  it('même plan que le modèle de l’Aide : aucune catégorie de personnes oubliée', () => {
    const guide = readFileSync(join(__dirname, '..', '..', 'docs', 'guide', 'MODELES-RGPD.md'), 'utf8');
    const section = guide.slice(guide.indexOf('### Personnes et données'), guide.indexOf('### Qui peut lire'));
    const rows = registerBlocks(FULL).flatMap((b) => (b.kind === 'table' && b.columns[0] === 'Personnes' ? b.rows : []));
    // La fiche ajoute les destinataires d'un envoi ; « répondent » y est au passé.
    expect(rows.length).toBe(section.split('\n').filter((l) => /^\| (?!Personnes \|)[A-Z]/.test(l)).length + 1);
    for (const title of ['Qui et pourquoi', 'Personnes et données', 'Qui peut lire les données', 'Combien de temps', 'Comment les données sont protégées']) {
      expect(guide).toContain(`### ${title}`);
      expect(registerBlocks(FULL)).toContainEqual({ kind: 'heading', text: title });
    }
  });

  it('le document Word surligne ce qui reste à compléter, et protège les signes', () => {
    const xml = registerDocxParts(registerBlocks({ ...FULL, workspaceName: 'A & <B>' })).find((p) => p.name === 'word/document.xml')!.text;
    expect(xml).toContain('« A &amp; &lt;B&gt; »');
    expect(xml).toMatch(/<w:highlight w:val="yellow"\/><\/w:rPr><w:t xml:space="preserve">\[nom, contact\]/);
    expect((xml.match(/<w:highlight/g) ?? []).length).toBe(countBlanks(registerBlocks(FULL)));
  });
});
