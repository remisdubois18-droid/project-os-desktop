/**
 * Constat FDP-06 (audit du 21/12/2026) — masquage avant l'envoi à une IA : mentions de santé (« Santé n ») et mots de passe
 * ou clés (« Secret n »). Fonctions pures, données fictives. Les phrases de l'audit sont rejouées telles quelles ; les
 * phrases ordinaires voisines (« mot de passe oublié », « le service santé ») ne reçoivent aucune étiquette.
 */
import { describe, expect, it } from 'vitest';
import { maskNotices, maskText, MASK_NOTICE_LIMIT, NO_KNOWN_DATA, unmaskText } from '../../src/core/providers/anonymize';

const mask = (t: string) => maskText(t, NO_KNOWN_DATA);
const kinds = (t: string) => mask(t).spans.map((s) => [s.label.replace(/ \d+$/u, ''), s.original]);

describe('mentions de santé (FDP-06)', () => {
  it('phrases de l’audit : l’arrêt maladie et la dépression ne partent plus en clair', () => {
    expect(mask('arrêt maladie de trois semaines (dépression)').text).toBe('Santé 1 de trois semaines (Santé 2)');
    expect(mask('Arrêt maladie de trois semaines pour le chef de projet du lot 2 (hospitalisation).').text).toBe('Santé 1 de trois semaines pour le chef de projet du lot 2 (Santé 2).');
  });

  it('sans accent, en capitales, au pluriel, avec un tiret ; même mention, même étiquette', () => {
    expect(kinds('ARRET MALADIE prolongé ; arret maladie levé ; arrêts maladie cumulés')).toEqual([
      ['Santé', 'ARRET MALADIE'],
      ['Santé', 'arret maladie'],
      ['Santé', 'arrêts maladie'],
    ]);
    const m = mask('Mi-temps thérapeutique accordé, puis mi temps therapeutique prolongé.');
    expect(m.text).toBe('Santé 1 accordé, puis Santé 1 prolongé.');
    expect(m.counts.health).toBe(1);
  });

  it('expression la plus longue d’abord : « congé de longue maladie » est une seule mention', () => {
    expect(kinds('Placé en congé de longue maladie depuis mars.')).toEqual([['Santé', 'congé de longue maladie']]);
  });

  it('situations courantes : handicap, RQTH, grossesse, burn-out, accident du travail, raisons de santé', () => {
    const t = 'Agent en situation de handicap (RQTH), qui est enceinte, sorti d’un burn-out après un accident du travail ; absent pour raisons de santé.';
    expect(kinds(t).map(([, o]) => o)).toEqual(['situation de handicap', 'RQTH', 'est enceinte', 'burn-out', 'accident du travail', 'raisons de santé']);
  });

  it('mots voisins ordinaires : rien n’est masqué', () => {
    for (const t of ['Le service santé au travail organise une réunion.', 'La maintenance du serveur est prévue.', 'Le plan de mobilité est validé.', 'L’hôpital de jour ouvre une salle.', 'Installer les enceintes de la salle du conseil.', 'Dans l’enceinte de la structure.']) expect(mask(t).spans, t).toEqual([]);
  });

  it('au féminin (relecture indépendante) : hospitalisée, handicapée, malade', () => {
    expect(mask('Mme Durand est hospitalisée depuis lundi.', ).text).toBe('Mme Personne 1 est Santé 1 depuis lundi.');
    expect(kinds('Agent handicapée ; travailleuse handicapée ; elles sont malades.').map(([, o]) => o)).toEqual(['handicapée', 'handicapée', 'malades']);
  });

  it('retraduite sur le poste telle qu’elle était écrite', () => {
    const t = 'Arrêt maladie de Paul, hospitalisation prévue.';
    const m = mask(t);
    expect(unmaskText(m.text, m)).toEqual({ text: t, unknown: [] });
  });
});

describe('mots de passe et clés (FDP-06)', () => {
  it('phrase de l’audit : la valeur annoncée est masquée, l’annonce reste', () => {
    expect(mask('mot de passe Admin2026!').text).toBe('mot de passe Secret 1');
    expect(mask('Le mot de passe Admin2026! est à changer.').text).toBe('Le mot de passe Secret 1 est à changer.');
  });

  it('après « : », « = » ou entre guillemets, toute valeur est prise', () => {
    expect(mask('Mot de passe : azerty.').text).toBe('Mot de passe : Secret 1.');
    expect(mask('pwd=motdepasse ; mdp provisoire : bienvenue').text).toBe('pwd=Secret 1 ; mdp provisoire : Secret 2');
    expect(mask('le code d’accès est « Soleil 2026 » pour la salle').text).toBe('le code d’accès est « Secret 1 » pour la salle');
    expect(mask('Clé API : abcd-efgh-ijkl').text).toBe('Clé API : Secret 1');
  });

  it('sans signe d’affectation, seulement une valeur qui ne ressemble pas à un mot ordinaire', () => {
    for (const t of ['Mot de passe oublié ?', 'Le mot de passe est changé chaque mois.', 'Le secret professionnel s’applique.', 'Le jeton de présence est versé.', 'Tokens de session expirés.']) expect(mask(t).spans, t).toEqual([]);
    expect(mask('le mot de passe est Ete2026').text).toBe('le mot de passe est Secret 1');
    expect(mask('le jeton tmpXyZ reste valable').text).toBe('le jeton Secret 1 reste valable');
  });

  it('formes courantes relevées par la relecture : mots entre l’annonce et la valeur, tabulation, valeur à la ligne', () => {
    expect(mask('Mot de passe administrateur : azerty').text).toBe('Mot de passe administrateur : Secret 1');
    expect(mask('mot de passe root: toor').text).toBe('mot de passe root: Secret 1');
    expect(mask('mot de passe du compte admin : Xy12').text).toBe('mot de passe du compte admin : Secret 1');
    expect(mask('Mot de passe Wi-Fi invité : bienvenue').text).toBe('Mot de passe Wi-Fi invité : Secret 1');
    expect(mask('mdp:\tazerty').text).toBe('mdp:\tSecret 1');
    expect(mask('Mot de passe :\nAzerty12').text).toBe('Mot de passe :\nSecret 1');
    expect(mask('Le mot de passe du serveur est Azer12').text).toBe('Le mot de passe du serveur est Secret 1');
  });

  it('formes connues de clés reconnues sans annonce', () => {
    const fake = (n: number, c = 'a') => c.repeat(n);
    for (const key of [`sk-ant-api03-${fake(24, 'Q')}`, `ghp_${fake(36, 'B')}`, `AKIA${fake(16, 'C')}`, `eyJ${fake(12, 'h')}.eyJ${fake(12, 'p')}.${fake(16, 's')}`, `xoxb-${fake(12, '1')}-${fake(12, 'z')}`]) {
      expect(mask(`Voir ${key} dans le fichier.`).text, key).toBe('Voir Secret 1 dans le fichier.');
    }
  });

  it('retraduit sur le poste', () => {
    const t = 'Compte de test, mot de passe : Ab12!x.';
    const m = mask(t);
    expect(m.text).toBe('Compte de test, mot de passe : Secret 1.');
    expect(unmaskText(m.text, m)).toEqual({ text: t, unknown: [] });
  });
});

describe('aperçu : ce qui a été remplacé est dit (FDP-06)', () => {
  it('compte des mentions de santé et des mots de passe, jamais leur valeur', () => {
    const notices = maskNotices(mask('Arrêt maladie ; mot de passe : Zx9-Qr'));
    expect(notices[0]).toBe('Avant l’envoi, ce poste a remplacé par des étiquettes (« Personne 1 », « Montant A »…) : 1 mention de santé, 1 mot de passe ou clé.');
    expect(notices.join(' ')).not.toContain('Zx9-Qr');
    expect(MASK_NOTICE_LIMIT).toContain('mentions de santé');
    expect(MASK_NOTICE_LIMIT).toContain('mots de passe ou clés annoncés');
  });

  it('une étiquette « Santé 1 » ou « Secret 1 » déjà écrite n’est pas reprise : les neuves commencent après', () => {
    expect(mask('Santé 1 déjà posée ; arrêt maladie.').text).toBe('Santé 1 déjà posée ; Santé 2.');
  });
});

describe('durée proportionnelle à la taille (SEC-N19) avec les nouveaux motifs (FDP-06)', () => {
  it('200 000 signes hostiles masqués en moins d’une seconde chacun', () => {
    const N = 200_000;
    const fill = (unit: string) => unit.repeat(Math.ceil(N / unit.length)).slice(0, N);
    for (const hostile of ['mdp' + ' '.repeat(N), 'mot de passe' + '\u00A0'.repeat(N) + '\n', 'mdp ' + 'a'.repeat(N), 'mot de passe ' + 'x '.repeat(N / 2), fill('mot de passe '), fill('mdp:'), fill('-----BEGIN RSA PRIVATE KEY-----\n'), fill('arret maladie '), fill('sk-'), fill('a'.repeat(50) + ' '), fill('« ')]) {
      const t0 = performance.now();
      mask(hostile);
      expect(performance.now() - t0, hostile.slice(0, 20)).toBeLessThan(1000);
    }
  });
});
