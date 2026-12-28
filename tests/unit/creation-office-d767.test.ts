/** D-767, D-768 — réglage « Création dans le projet » : contrôle de la méthode, comparaison, édition et fiche à imprimer. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { autoCreateText, autoMomentLabel, createsExpected } from '../../src/core/domain/auto-create';
import { diffMethods } from '../../src/core/domain/method-diff';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { updateDeliverable } from '../../src/core/studio/deliverable-editing';
import { updateMeeting } from '../../src/core/studio/meeting-editing';
import { atelier } from '../helpers/sm22-atelier';

const avec = (change: (d: any) => void): MethodDefinition => {
  const d = structuredClone(atelier()) as any;
  change(d);
  return d;
};
const doc = (d: any, id: string) => d.deliverables.find((x: any) => x.id === id);
const problemes = (d: MethodDefinition) => validateMethodDefinition(d).issues.filter((i) => i.path?.includes('autoCreate'));

describe('contrôle de la méthode', () => {
  it('un réglage juste est accepté, et la méthode sans réglage reste telle quelle', () => {
    const d = avec((x) => {
      doc(x, 'doc_demande').autoCreate = { when: 'start' };
      doc(x, 'doc_dp').autoCreate = { when: 'required' };
      x.expectedMeetings[0].autoCreate = { when: 'required', after: 0 };
    });
    expect(problemes(d)).toEqual([]);
    expect(createsExpected(d)).toBe(true);
    expect(createsExpected(atelier())).toBe(false);
    expect(validateMethodDefinition(d)).toEqual({ ok: true, definition: d, issues: [] });
  });
  it('« quand il devient obligatoire » sans règle qui le rende obligatoire est signalé', () => {
    expect(problemes(avec((x) => { doc(x, 'doc_planning').autoCreate = { when: 'required' }; }))).toHaveLength(1);
  });
  it('une sorte d’élément qui demande une autre réponse ne peut pas se créer d’office', () => {
    const d = avec((x) => {
      doc(x, 'doc_demande').autoCreate = { when: 'start' };
      x.objectTypes.find((t: any) => t.key === 'livrable').fields.push({ key: 'service', label: 'Service', type: 'text', required: true });
    });
    expect(problemes(d)).toHaveLength(1);
  });
  it('un délai négatif ou démesuré est refusé', () => {
    for (const after of [-1, 251, 1.5]) expect(validateMethodDefinition(avec((x) => { x.expectedMeetings[0].autoCreate = { when: 'start', after }; })).ok).toBe(false);
  });
});

describe('édition et textes', () => {
  it('le réglage se pose et se retire', () => {
    const pose = updateDeliverable(atelier(), 'doc_demande', { autoCreate: { when: 'start' } });
    if ('refused' in pose) throw new Error(pose.refused);
    expect(doc(pose.def, 'doc_demande').autoCreate).toEqual({ when: 'start' });
    const retire = updateDeliverable(pose.def, 'doc_demande', { autoCreate: null });
    if ('refused' in retire) throw new Error(retire.refused);
    expect(retire.def).toEqual(atelier());
    const reunion = updateMeeting(atelier(), 'reu_lancement', { autoCreate: { when: 'start', after: 3 } });
    if ('refused' in reunion) throw new Error(reunion.refused);
    expect(reunion.def.expectedMeetings![0]!.autoCreate).toEqual({ when: 'start', after: 3 });
  });
  it('la comparaison de versions dit le changement en toutes lettres', () => {
    const texte = JSON.stringify(diffMethods(atelier(), avec((x) => { doc(x, 'doc_demande').autoCreate = { when: 'start' }; })));
    expect(texte).toContain('création dans le projet : À la main → D’office, au début de l’étape');
  });
  it('chaque choix a ses mots', () => {
    expect(autoMomentLabel('start', 'deliverable', null)).toBe('D’office, au début de la dernière étape');
    expect(autoCreateText({ phase: 'a', autoCreate: { when: 'required', after: 1 } }, 'meeting')).toBe('D’office, quand elle devient obligatoire, date proposée 1 jour de travail après');
    expect(autoCreateText({ phase: 'a', autoCreate: { when: 'start', after: 0 } }, 'meeting')).toBe('D’office, au début de l’étape, date proposée le jour même');
  });
});
