/**
 * D-618 : ce qu'un collègue a ouvert, changé ou arrêté pour la personne d'ici, calculé depuis l'état de l'équipe, le projet reçu et ce qui a déjà été
 * vu. Une histoire au hasard prouve qu'un membre, un profil ou un projet inconnu ne lève jamais d'erreur, et que lire un avis suffit à le faire taire.
 * À la main : `AVIS_GRAINE=7 AVIS_GESTES=2000 npx vitest run tests/unit/equipe-avis.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { TeamAccess, TeamAct, TeamDevice, TeamHeads, TeamProjectScope } from '../../src/core/contracts/team';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';
import { applyChanges, compareNotices, firstSeen, type NoticeFacts, type Place } from '../../src/core/team/notices';
import { TEAM_BASE_PROFILES, TEAM_RUBRICS, type TeamProfileCells } from '../../src/core/team/profiles';
import { hasard } from '../helpers/hasard';

const ROOT = 'racine';
const device = (id: string, memberId: string): TeamDevice => ({ id, memberId, label: id, signKey: id, exchangeKey: id, proof: 'ok' });
const personne = (id: string, admin = false) => ({ id, name: id.toUpperCase(), personId: null, admin });
const [LECTURE, MODIFICATION, SUPPRESSION] = TEAM_BASE_PROFILES.map((p) => p.cells) as [TeamProfileCells, TeamProfileCells, TeamProfileCells];
const profil = (profileId: string): TeamAccess => ({ kind: 'profile', profileId });
const AUCUN: TeamAccess = { kind: 'none' };
const RESPONSABLE: TeamAccess = { kind: 'owner' };

/** Une équipe écrite à la main : Ana l'ouvre sur `ana1`. Un auteur connaît tout ce qui précède, sauf si `sait` dit moins. */
class Histoire {
  ops: TeamActOp[] = [];
  /** Où en est chaque projet chez la personne d'ici ; absent de la liste : pas reçu. */
  readonly places = new Map<string, { place: Place; par: string | null }>();
  private heure = 100;
  constructor() {
    this.ecrit('ana1', [{ kind: 'open', name: 'Équipe', member: personne('ana', true), device: device('ana1', 'ana') }], { sha256: ROOT });
    this.ecrit('ana1', ([['lire', LECTURE], ['modifier', MODIFICATION]] as const).map(([id, cells]) => ({ kind: 'profile-set', profile: { id, name: id, cells }, cut: {} })));
  }
  tetes(sauf = ''): TeamHeads {
    return Object.fromEntries(this.ops.filter((o) => o.deviceId !== sauf).map((o) => [o.deviceId, { seq: o.seq, sha256: o.sha256 }]));
  }
  ecrit(deviceId: string, acts: TeamAct[], plus: { sha256?: string; stamp?: string; sait?: TeamHeads } = {}): this {
    const { sait: { [deviceId]: _soi, ...seen } = this.tetes(deviceId), ...extra } = plus;
    const seq = this.ops.filter((o) => o.deviceId === deviceId).length + 1;
    this.ops.push({ deviceId, seq, sha256: `${deviceId}-${seq}`, stamp: String((this.heure += 1)).padStart(6, '0'), seen, acts, ...extra });
    return this;
  }
  entre(id: string, admin = false): this {
    return this.ecrit('ana1', [{ kind: 'member-add', member: personne(id, admin) }, { kind: 'device-add', device: device(`${id}1`, id) }]);
  }
  /** Partage un projet, et le montre ici. */
  partage(id: string, by = 'ana1'): this {
    this.places.set(id, { place: 'here', par: null });
    return this.ecrit(by, [{ kind: 'project-share', project: { kind: 'project', id, by } }]);
  }
  acces(id: string, memberId: string, access: TeamAccess, par = 'ana1', by = 'ana1'): this {
    return this.ecrit(par, [{ kind: 'access-set', project: { kind: 'project', id, by }, memberId, access, cut: {} }]);
  }
  arrete(id: string, par = 'ana1', by = 'ana1'): this {
    return this.ecrit(par, [{ kind: 'project-unshare', project: { kind: 'project', id, by }, cut: {} }]);
  }
  profil(id: string, cells: TeamProfileCells, name = id, par = 'ana1'): this {
    return this.ecrit(par, [{ kind: 'profile-set', profile: { id, name, cells }, cut: {} }]);
  }
  met(id: string, place: Place, par: string | null = null): this {
    this.places.set(id, { place, par });
    return this;
  }
  /** Calculé une fois par lot écrit. */
  get state(): TeamState {
    if (this.calcule?.lots !== this.ops.length) this.calcule = { lots: this.ops.length, state: new TeamState(this.ops, { teamId: 't', root: ROOT }, { device: () => true, seals: () => true }) };
    return this.calcule.state;
  }
  private calcule: { lots: number; state: TeamState } | null = null;
}

/** Un ordinateur, et ce que sa personne y a déjà vu. */
class Poste {
  vu = new Map<string, string>();
  constructor(readonly h: Histoire, readonly id = 'bo1', readonly membre = 'bo') {}
  get faits(): NoticeFacts {
    const { state, ops, places } = this.h;
    return { state, ops, memberId: this.membre, deviceId: this.id, place: (id) => places.get(id)?.place ?? 'away', placedBy: (id) => places.get(id)?.par ?? null };
  }
  /** Un passage d'échange. */
  passe(): this {
    this.vu = this.vu.has('me') ? applyChanges(this.vu, compareNotices(this.faits, this.vu).quiet) : new Map(firstSeen(this.faits).flatMap(([k, v]) => (v === null ? [] : [[k, v]])));
    return this;
  }
  get avis() {
    return compareNotices(this.faits, this.vu).notices;
  }
  /** Les avis, un par ligne : sorte, auteur, projets. */
  get dit(): string[] {
    return this.avis.map((n) => [n.kind, n.byMemberId ?? '?', ...(n.profileId ? [n.profileId] : []), ...n.projectIds].join(' '));
  }
  /** « C'est vu » sur tout. */
  lit(): this {
    for (const n of this.avis) this.vu = applyChanges(this.vu, n.changes);
    return this;
  }
}

/** Bo est entré, `p` lui est ouvert en modification, et il l'a vu. */
function ouvert(): { h: Histoire; bo: Poste } {
  const h = new Histoire().entre('bo').partage('p').acces('p', 'bo', profil('modifier'));
  const bo = new Poste(h).passe().lit().passe();
  expect(bo.dit).toEqual([]);
  return { h, bo };
}

describe('ce qui se dit', () => {
  it('ouvert, changé, retiré, arrêté : une fois chacun, avec son auteur', () => {
    const { h, bo } = ouvert();
    h.partage('q').acces('q', 'bo', RESPONSABLE);
    expect(bo.dit).toEqual(['opened ana q']);
    expect(bo.avis[0]!.changes).toEqual([['project:q', 'open owner']]);
    bo.lit();
    h.acces('p', 'bo', profil('lire'));
    expect(bo.passe().dit).toEqual(['changed ana p']);
    bo.lit();
    h.acces('p', 'bo', AUCUN);
    expect(bo.dit).toEqual(['closed ana p']);
    bo.lit();
    h.arrete('q');
    expect(bo.dit).toEqual(['stopped ana q']);
    expect(bo.lit().passe().dit).toEqual([]);
    expect([...bo.vu]).toEqual([['me', 'in'], ['admin', 'no']]);
  });

  it('supprimé, restauré, effacé : l’auteur vient du projet', () => {
    const { h, bo } = ouvert();
    h.entre('cy').met('p', 'trash', 'cy1');
    expect(bo.dit).toEqual(['trashed cy p']);
    bo.lit();
    h.met('p', 'here', 'ana1');
    expect(bo.dit).toEqual(['restored ana p']);
    bo.lit();
    h.met('p', 'erased', 'cy1');
    expect(bo.dit).toEqual(['erased cy p']);
    expect(bo.lit().passe().dit).toEqual([]);
  });

  it('un projet supprimé peut ensuite être fermé, arrêté ou effacé', () => {
    for (const [suite, attendu] of [[(h: Histoire) => h.acces('p', 'bo', AUCUN), 'closed ana p'], [(h: Histoire) => h.arrete('p'), 'stopped ana p'], [(h: Histoire) => h.met('p', 'erased', 'ana1'), 'erased ana p']] as const) {
      const { h, bo } = ouvert();
      h.met('p', 'trash', 'ana1');
      bo.lit();
      suite(h);
      expect(bo.dit).toEqual([attendu]);
    }
  });

  it('administrateur, puis plus', () => {
    const { h, bo } = ouvert();
    const nomme = (admin: boolean) => h.ecrit('ana1', [{ kind: 'member-admin', memberId: 'bo', admin, cut: {} }]);
    nomme(true);
    expect(bo.dit).toEqual(['adminGiven ana']);
    bo.lit();
    nomme(false);
    expect(bo.dit).toEqual(['adminTaken ana']);
    expect(bo.lit().dit).toEqual([]);
  });

  it('dix projets ouverts d’un coup : une seule ligne par auteur, et l’ordre des sortes', () => {
    const h = new Histoire().entre('bo').entre('cy', true).partage('vu').acces('vu', 'bo', profil('lire'));
    const bo = new Poste(h).passe().lit().passe();
    for (let i = 0; i < 10; i++) h.partage(`p${i}`).acces(`p${i}`, 'bo', profil('modifier'));
    h.partage('de-cy').acces('de-cy', 'bo', profil('modifier'), 'cy1');
    h.arrete('vu').ecrit('ana1', [{ kind: 'member-admin', memberId: 'bo', admin: true, cut: {} }]);
    expect(bo.dit).toEqual(['adminGiven ana', 'stopped ana vu', `opened ana ${Array.from({ length: 10 }, (_, i) => `p${i}`).join(' ')}`, 'opened cy de-cy']);
    // Lire le premier laisse les autres.
    bo.vu = applyChanges(bo.vu, bo.avis[0]!.changes);
    expect(bo.dit).toHaveLength(3);
  });

  it('un profil changé : un seul avis pour trois projets', () => {
    const { h, bo } = ouvert();
    for (const id of ['q', 'r', 's']) h.partage(id).acces(id, 'bo', profil(id === 's' ? 'lire' : 'modifier'));
    bo.passe().lit().passe();
    h.profil('modifier', SUPPRESSION);
    expect(bo.dit).toEqual(['profile ana modifier p q r']);
    expect(bo.lit().passe().dit).toEqual([]);
  });
});

describe('ce qui ne se dit pas', () => {
  it('ce que la personne n’avait pas : fermé, arrêté, supprimé ou effacé', () => {
    const h = new Histoire().entre('bo');
    const bo = new Poste(h).passe();
    h.partage('a').partage('b').acces('b', 'bo', profil('lire')).arrete('b').partage('c').acces('c', 'bo', profil('lire')).met('c', 'trash', 'ana1').partage('d').acces('d', 'bo', profil('lire')).met('d', 'erased', 'ana1');
    expect(bo.dit).toEqual([]);
    expect([...bo.passe().vu.keys()].filter((k) => k.startsWith('project:'))).toEqual([]);
  });

  it('deux changements qui s’annulent avant d’être lus', () => {
    const { h, bo } = ouvert();
    h.acces('p', 'bo', profil('lire')).acces('p', 'bo', profil('modifier')).arrete('p').partage('p').profil('modifier', LECTURE).profil('modifier', MODIFICATION);
    expect(bo.dit).toEqual([]);
  });

  it('un projet ouvert mais pas encore reçu attend d’être là', () => {
    const { h, bo } = ouvert();
    h.partage('q').acces('q', 'bo', profil('lire')).met('q', 'away');
    expect(bo.passe().dit).toEqual([]);
    expect(bo.vu.has('project:q')).toBe(false);
    h.met('q', 'here');
    expect(bo.passe().dit).toEqual(['opened ana q']);
  });

  it('fermé ou arrêté quand plus rien n’en est ici : la ligne part sans un mot', () => {
    for (const fin of ['closed', 'stopped']) {
      const { h, bo } = ouvert();
      if (fin === 'closed') h.acces('p', 'bo', AUCUN);
      else h.arrete('p');
      h.met('p', 'away');
      expect(bo.dit).toEqual([]);
      expect(bo.passe().vu.has('project:p')).toBe(false);
    }
  });

  it('un profil renommé, changé avant que le projet soit lu, ou supprimé', () => {
    const { h, bo } = ouvert();
    h.profil('modifier', MODIFICATION, 'Rédaction');
    expect(bo.dit).toEqual([]);
    h.profil('neuf', LECTURE).partage('q').acces('q', 'bo', profil('neuf'));
    bo.passe();
    h.profil('neuf', SUPPRESSION);
    expect(bo.dit).toEqual(['opened ana q']);
    expect(bo.passe().lit().dit).toEqual([]);
    h.ecrit('ana1', [{ kind: 'profile-remove', profileId: 'neuf', cut: {} }]);
    expect(bo.passe().dit).toEqual([]);
  });

  it('de nouveau dans l’équipe : rien d’autre que les vraies différences', () => {
    const { h, bo } = ouvert();
    bo.vu.set('me', 'out');
    expect(bo.dit).toEqual([]);
    expect(bo.passe().vu.get('me')).toBe('in');
    h.acces('p', 'bo', profil('lire'));
    expect(bo.dit).toEqual(['changed ana p']);
  });
});

describe('qui l’a fait', () => {
  it('un administrateur qui redit la fermeture avec sa coupure n’en devient pas l’auteur', () => {
    const { h, bo } = ouvert();
    h.entre('cy', true).acces('p', 'bo', AUCUN).acces('p', 'bo', AUCUN, 'cy1');
    expect(bo.dit).toEqual(['closed ana p']);
    // Les actes sont datés : arrivés dans un autre ordre, ils disent le même auteur.
    h.ops.reverse();
    expect(bo.dit).toEqual(['closed ana p']);
  });

  it('un acte refusé n’a pas d’auteur', () => {
    const { h, bo } = ouvert();
    h.entre('cy').acces('p', 'bo', profil('lire'), 'cy1').acces('p', 'bo', profil('lire'));
    expect(h.state.refusedActs.get('cy1 1')).toEqual([0]);
    expect(bo.dit).toEqual(['changed ana p']);
  });

  it('un responsable nommé d’en haut, changé en vain par un autre responsable : aucun avis', () => {
    const h = new Histoire().entre('bo').entre('cy').partage('p').acces('p', 'bo', RESPONSABLE).acces('p', 'cy', RESPONSABLE);
    const bo = new Poste(h).passe().lit().passe();
    // Cy ne savait pas que Bo était responsable : son acte est accepté, sans l'emporter.
    h.ecrit('cy1', [{ kind: 'access-set', project: { kind: 'project', id: 'p', by: 'ana1' }, memberId: 'bo', access: profil('lire'), cut: {} }], { sait: { ana1: { seq: 5, sha256: 'ana1-5' } } });
    expect(bo.dit).toEqual([]);
  });

  it('ses propres gestes, faits d’un autre ordinateur, se notent sans rien dire', () => {
    const { h, bo } = ouvert();
    h.ecrit('bo1', [{ kind: 'device-add', device: device('bo2', 'bo') }]).partage('q', 'bo2').partage('r').acces('r', 'bo', profil('lire'));
    expect(bo.dit).toEqual(['opened ana r']);
    expect(bo.passe().vu.get('project:q')).toBe('open owner');
    h.met('q', 'trash', 'bo2');
    expect(bo.passe().dit).toEqual(['opened ana r']);
    expect(bo.vu.get('project:q')).toBe('trash');
    h.met('q', 'erased', 'bo2');
    expect(bo.passe().vu.has('project:q')).toBe(false);
  });

  it('la personne, puis Ana, dans le même passage : c’est le geste d’Ana qui se dit', () => {
    const h = new Histoire().entre('bo', true).partage('p');
    const bo = new Poste(h).passe();
    h.acces('p', 'bo', profil('modifier'), 'bo1');
    expect(bo.dit).toEqual([]);
    h.acces('p', 'bo', profil('lire'));
    expect(bo.dit).toEqual(['changed ana p']);
    // Déjà noté, puis changé deux fois.
    bo.passe().lit().passe();
    h.acces('p', 'bo', profil('modifier'), 'bo1').acces('p', 'bo', RESPONSABLE);
    expect(bo.dit).toEqual(['changed ana p']);
  });

  it('partagé de nouveau, par quelqu’un d’autre que celui qui avait donné l’accès', () => {
    const { h, bo } = ouvert();
    h.entre('cy').arrete('p');
    bo.lit();
    h.partage('p', 'cy1').acces('p', 'bo', profil('lire'), 'cy1', 'cy1');
    expect(bo.dit).toEqual(['opened cy p']);
  });
});

describe('la place dans l’équipe', () => {
  it('retirée : seul cet avis, quel que soit le reste ; le premier retrait donne l’auteur', () => {
    const { h, bo } = ouvert();
    h.entre('cy', true).acces('p', 'bo', AUCUN).ecrit('cy1', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]).ecrit('ana1', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
    expect(bo.dit).toEqual(['removed cy']);
    expect(bo.passe().lit().dit).toEqual([]);
    expect(bo.vu.get('project:p')).toBe('open modifier');
  });

  it('cet ordinateur retiré par un autre, ou par la personne elle-même', () => {
    for (const [par, attendu] of [['ana1', ['deviceRemoved ana']], ['bo1', []], ['bo2', []]] as const) {
      const { h, bo } = ouvert();
      h.ecrit('bo1', [{ kind: 'device-add', device: device('bo2', 'bo') }]).ecrit(par, [{ kind: 'device-remove', deviceId: 'bo1', cut: {} }]);
      // Partie d'elle-même, puis rangée par un administrateur : toujours son geste à elle.
      if (par !== 'ana1') h.ecrit('ana1', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
      expect(bo.dit).toEqual(attendu);
    }
  });

  it('deux ordinateurs qui se retirent l’un l’autre : dit des deux côtés', () => {
    const { h, bo } = ouvert();
    h.ecrit('bo1', [{ kind: 'device-add', device: device('bo2', 'bo') }]);
    const bo2 = new Poste(h, 'bo2').passe();
    const sait = h.tetes();
    h.ecrit('bo1', [{ kind: 'device-remove', deviceId: 'bo2', cut: {} }], { sait }).ecrit('bo2', [{ kind: 'device-remove', deviceId: 'bo1', cut: {} }], { sait });
    expect([bo.dit, bo2.dit]).toEqual([['rivals ?'], ['rivals ?']]);
  });

  it('sorti sans que personne l’ait décidé', () => {
    const { h, bo } = ouvert();
    const sceau = (data: string) => ({ header: { teamId: 't', deviceId: 'bo1', seq: 1, scope: { kind: 'team' } }, data }) as never;
    h.ecrit('ana1', [{ kind: 'device-forked', first: sceau('un'), second: sceau('deux') }]);
    expect(bo.dit).toEqual(['out ?']);
  });

  it('pas encore inscrite ici, ou aucun premier passage : rien', () => {
    const h = new Histoire().partage('p');
    expect(new Poste(h).passe().vu.size).toBe(0);
    h.entre('bo').acces('p', 'bo', profil('lire'));
    expect(new Poste(h).dit).toEqual([]);
  });
});

describe('premier passage', () => {
  it('qui crée l’équipe n’apprend rien de ses propres projets ; un nouveau venu apprend ceux qu’on lui a ouverts', () => {
    const h = new Histoire().partage('p').entre('bo').acces('p', 'bo', profil('lire')).partage('q').acces('q', 'bo', profil('lire')).met('q', 'away');
    const ana = new Poste(h, 'ana1', 'ana').passe();
    expect(ana.dit).toEqual([]);
    expect(ana.vu.get('project:p')).toBe('open owner');
    const bo = new Poste(h).passe();
    expect(bo.dit).toEqual(['opened ana p']);
    h.met('q', 'here');
    expect(bo.passe().dit).toEqual(['opened ana p q']);
  });

  it('un second ordinateur n’apprend rien, même des projets qui arrivent plus tard ou qui sont déjà supprimés', () => {
    const { h } = ouvert();
    h.ecrit('bo1', [{ kind: 'device-add', device: device('bo2', 'bo') }]).partage('q').acces('q', 'bo', RESPONSABLE).met('q', 'away').partage('r').acces('r', 'bo', profil('lire')).met('r', 'trash', 'ana1');
    const bo2 = new Poste(h, 'bo2').passe();
    expect([...bo2.vu]).toEqual([['me', 'in'], ['admin', 'no'], ['project:p', 'open modifier'], ['project:q', 'open owner'], ['project:r', 'trash'], ['profile:lire', expect.any(String)], ['profile:modifier', expect.any(String)]]);
    h.met('q', 'here');
    expect(bo2.passe().dit).toEqual([]);
    h.acces('q', 'bo', profil('lire'));
    expect(bo2.dit).toEqual(['changed ana q']);
  });
});

/* ---------------------------------------------------------------- Au hasard */

const GRAINES = process.env.AVIS_GRAINE ? [Number(process.env.AVIS_GRAINE)] : Array.from({ length: 20 }, (_, i) => i + 1);
const GESTES = Number(process.env.AVIS_GESTES ?? 70);
const MEMBRES = ['ana', 'bo', 'cy', 'dan'];
const PROJETS = ['p', 'q', 'r'];
const PROFILS = ['lire', 'modifier', 'neuf', 'jamais-vu'];

/** Ce que les lignes doivent dire quand tout est lu, écrit sans le code essayé. */
function attendu({ faits: { state, memberId, deviceId, place }, vu }: Poste): Record<string, string> {
  const ici = state.listDevices().find((d) => d.device.id === deviceId);
  if (!ici) return Object.fromEntries(vu);
  if (ici.removed) return { ...Object.fromEntries(vu), me: 'out' };
  const lignes: Record<string, string> = { me: 'in', admin: state.listMembers().find((m) => m.id === memberId)!.admin ? 'yes' : 'no' };
  const ids = new Set([...state.listProjects().map((p) => p.id), ...[...vu.keys()].filter((k) => k.startsWith('project:')).map((k) => k.slice(8))]);
  const profils = new Set<string>();
  for (const id of ids) {
    const acces = state.listProjects().filter((p) => p.id === id).sort((a, b) => (a.by < b.by ? -1 : 1)).map((p) => state.accessOf(p, memberId)).filter((a) => a.kind !== 'none');
    for (const a of acces) if (a.kind === 'profile') profils.add(a.profileId);
    const avant = vu.get(`project:${id}`);
    const ou = place(id, null);
    const [premier] = acces;
    if (ou === 'erased' || !premier) continue;
    const maintenant = ou === 'away' ? avant : ou === 'trash' ? avant && 'trash' : `open ${premier.kind === 'profile' ? premier.profileId : 'owner'}`;
    if (maintenant !== undefined) lignes[`project:${id}`] = maintenant;
  }
  for (const id of profils) {
    const connu = state.listProfiles().find((p) => p.id === id);
    const ligne = connu ? TEAM_RUBRICS.map((r) => connu.cells[r] ?? 'read').join(',') : vu.get(`profile:${id}`);
    if (ligne !== undefined) lignes[`profile:${id}`] = ligne;
  }
  return lignes;
}

describe('au hasard : actes refusés, inconnus, croisés ou antidatés', () => {
  const sortes = new Map<string, number>();
  it.each(GRAINES)('graine %i : jamais une erreur, jamais son propre geste, et lire suffit à faire taire', (graine) => {
    const h = hasard(graine);
    const histoire = new Histoire().entre('bo', true).entre('cy').entre('dan');
    const postes = MEMBRES.map((m) => new Poste(histoire, `${m}1`, m));
    // Une base restaurée ou une autre version peuvent laisser des lignes que ce code n'écrirait pas.
    postes[3]!.vu = new Map([['me', 'in'], ['admin', '?'], ['project:parti', 'open profil-parti'], ['project:p', 'open '], ['project:q', 'jamais écrit'], ['profile:profil-parti', ''], ['autre', 'x']]);
    let sait = new Map<string, TeamHeads>();
    const ordinateurs = [...MEMBRES.map((m) => `${m}1`), 'fantome'];
    const auteur = (): string => (h.nombre(3) === 0 ? 'ana1' : h.parmi(ordinateurs)!);
    const portee = (): TeamProjectScope => ({ kind: 'project', id: h.parmi(PROJETS)!, by: h.parmi(['ana1', 'ana1', 'cy1', 'bo1'])! });
    const cases = (): TeamProfileCells => h.parmi([LECTURE, MODIFICATION, SUPPRESSION])!;
    const membre = (): string => h.parmi([...MEMBRES, 'inconnu'])!;
    const acte = (par: string): TeamAct => {
      const n = h.nombre(100);
      if (n < 20) return { kind: 'project-share', project: { ...portee(), by: h.nombre(5) === 0 ? 'ana1' : par } };
      if (n < 28) return { kind: 'project-unshare', project: portee(), cut: {} };
      if (n < 68) return { kind: 'access-set', project: portee(), memberId: membre(), access: h.parmi([AUCUN, RESPONSABLE, profil(h.parmi(PROFILS)!), profil(h.parmi(PROFILS)!)])!, cut: {} };
      if (n < 80) return { kind: 'profile-set', profile: { id: h.parmi(PROFILS.slice(0, 3))!, name: 'X', cells: cases() }, cut: {} };
      if (n < 84) return { kind: 'profile-remove', profileId: h.parmi(PROFILS)!, cut: {} };
      if (n < 91) return { kind: 'member-admin', memberId: membre(), admin: h.nombre(2) === 0, cut: {} };
      if (n < 95) return { kind: 'device-add', device: device(`${par.slice(0, -1)}${h.nombre(3) + 2}`, par.slice(0, -1)) };
      if (n < 96) return { kind: 'device-remove', deviceId: h.parmi(ordinateurs)!, cut: {} };
      if (n < 97) return { kind: 'member-remove', memberId: membre(), cut: {} };
      if (n < 98) return { kind: 'member-add', member: personne(`m${h.nombre(9)}`) };
      const header = { teamId: 't', deviceId: h.parmi(ordinateurs)!, seq: 1 + h.nombre(9), scope: { kind: 'team' } };
      const sceau = (data: string) => ({ header, data }) as never;
      return { kind: 'device-forked', first: sceau('un'), second: sceau('deux') };
    };

    for (let i = 0; i < GESTES; i++) {
      const par = auteur();
      // Une personne sur trois écrit sans avoir tout reçu, parfois en antidatant.
      if (h.nombre(3) > 0) sait = new Map(sait).set(par, histoire.tetes(par));
      histoire.ecrit(par, Array.from({ length: 1 + h.nombre(3) }, () => acte(par)), { sait: sait.get(par) ?? {}, ...(h.nombre(8) === 0 ? { stamp: `${String(100 + h.nombre(i + 1)).padStart(6, '0')}-${i}` } : {}) });
      // Deux ordinateurs d'une même personne qui se retirent sans s'être vus.
      const paire = h.nombre(30) === 0 && ordinateurs.filter((d) => d.startsWith(h.parmi(MEMBRES)!));
      if (paire && paire.length > 1) for (const [a, b] of [[paire[0]!, paire[1]!], [paire[1]!, paire[0]!]]) histoire.ecrit(a!, [{ kind: 'device-remove', deviceId: b!, cut: {} }], { sait: sait.get(a!) ?? {} });
      for (const m of histoire.state.listDevices()) if (!ordinateurs.includes(m.device.id)) {
        ordinateurs.push(m.device.id);
        postes.push(new Poste(histoire, m.device.id, m.device.memberId));
      };
      if (h.nombre(3) === 0) histoire.met(h.parmi([...PROJETS, 'parti'])!, h.parmi(['here', 'here', 'here', 'trash', 'erased', 'away'] as const)!, h.parmi([...ordinateurs, 'jamais-inscrit', null])!);

      for (const poste of h.melanger(postes).slice(0, 3)) {
        const { faits } = poste;
        if (!poste.vu.has('me')) {
          poste.passe();
          continue;
        }
        const { notices, quiet } = compareNotices(faits, poste.vu);
        const ou = `graine ${graine}, geste ${i}, ${poste.id}`;
        const sujets = [...quiet, ...notices.flatMap((n) => n.changes)].map(([sujet]) => sujet);
        expect(new Set(sujets).size, `${ou} : un sujet dit deux fois`).toBe(sujets.length);
        for (const n of notices) {
          sortes.set(n.kind, (sortes.get(n.kind) ?? 0) + 1);
          expect(n.byMemberId, `${ou} : son propre geste`).not.toBe(poste.membre);
          expect(n.changes.length, ou).toBeGreaterThan(0);
        }
        // Noter le reste en silence ne change aucun avis.
        const note = applyChanges(poste.vu, quiet);
        expect(compareNotices(faits, note), ou).toEqual({ notices, quiet: [] });
        const lu = applyChanges(note, notices.flatMap((n) => n.changes));
        expect(compareNotices(faits, lu), `${ou} : encore un avis après lecture`).toEqual({ notices: [], quiet: [] });
        const { autre: _etrangere, ...lignes } = Object.fromEntries(lu);
        const { autre: _aussi, ...voulu } = attendu(poste);
        expect(lignes, ou).toEqual(voulu);
        poste.vu = h.nombre(2) === 0 ? lu : note;
      }
    }
  });

  it.skipIf(process.env.AVIS_GRAINE)('chaque sorte d’avis est bien passée par là', () => {
    expect([...sortes.keys()].sort()).toEqual(['adminGiven', 'adminTaken', 'changed', 'closed', 'deviceRemoved', 'erased', 'opened', 'out', 'profile', 'removed', 'restored', 'rivals', 'stopped', 'trashed']);
  });
});
