/**
 * Mandat D-288, tranche j3b (EXT-A-5 ; D-290 Q19) : demande de décision d'un jalon, message prêt à copier, sans trace.
 * Fonction pure `milestoneDecisionRequest` : texte standard « Demande de décision » inchangé, objet complété par le jalon, décideur
 * salué par son nom, délégataires cités pour un jalon réservé, version courante à transmettre (et la version validée si elle
 * diffère), preuve exigée, ce qui manque. Sans décideur nommé : aucun message. Textes saisis neutralisés. Document illisible : jamais nommé.
 */
import { describe, expect, it } from 'vitest';
import { milestoneDecisionRequest, STANDARD_COMMUNICATIONS, standardCommunication, type DecisionRequestInput } from '../../src/core/communications';

const MANQUE = 'Documents obligatoires fournis : 0 sur 1 fourni. Manquant : « PV de recette » (visa de Marie Martin (« Sponsor ») manquant sur la version 2, visé en version 1 seulement).';

const base = (over: Partial<DecisionRequestInput> = {}): DecisionRequestInput => ({
  project: 'MEP — Mise en production',
  date: '07/12/2026',
  author: 'Claire Durand',
  milestone: { kind: 'point', phaseLabel: 'Cadrage', label: 'Go MEP' },
  decider: { label: 'Sponsor', person: 'Marie Martin' },
  delegates: [{ label: 'Suppléant', person: 'Luc Petit' }],
  documents: [
    { label: 'PV de recette', evidence: 'Visas nominatifs (Sponsor) sur la version courante', carrier: { ref: 'PV-1', currentVersion: 2, validatedVersion: 1 } },
  ],
  missing: [MANQUE],
  ...over,
});

describe('j3b — message de demande de décision', () => {
  it('message complet : objet, destinataire, jalon réservé et délégataires, version courante et validée, preuve, manques', () => {
    const r = milestoneDecisionRequest(base(), 'mail')!;
    expect(r).not.toBeNull();
    expect(r.subject).toBe('MEP — Mise en production — Décision attendue : Go MEP');
    expect(r.body.split('\n')[0]).toBe('Bonjour Marie Martin,');
    expect(r.body).toContain('Pour poursuivre le projet MEP — Mise en production, les décisions suivantes sont attendues :');
    expect(r.body).toContain('- Jalon : point « Go MEP » de l’étape « Cadrage »');
    expect(r.body).toContain('- Décideur : Marie Martin (rôle « Sponsor »)');
    expect(r.body).toContain('- Délégataires prévus par la méthode : Luc Petit (rôle « Suppléant »)');
    expect(r.body).toContain('- PV-1 « PV de recette » : version 2 à transmettre (version validée : 1) ; preuve exigée : Visas nominatifs (Sponsor) sur la version courante');
    expect(r.body).toContain('Ce qui manque');
    expect(r.body).toContain(`- ${MANQUE}`);
    expect(r.body).toContain('visa de Marie Martin (« Sponsor ») manquant sur la version 2');
    expect(r.body).toContain('Pouvez-vous me communiquer votre décision ?');
    expect(r.body.trimEnd().endsWith('Cordialement,\nClaire Durand')).toBe(true);
    expect(r.text.startsWith('Objet : MEP — Mise en production — Décision attendue : Go MEP\n\nBonjour Marie Martin,')).toBe(true);
    expect(r.missing).toEqual([]);
    expect(r.unknown).toEqual([]);
  });

  it('la version transmise est la version courante ; la validée n’est citée que si elle diffère', () => {
    const same = milestoneDecisionRequest(base({ documents: [{ label: 'PV de recette', evidence: 'Version identifiée', carrier: { ref: 'PV-1', currentVersion: 2, validatedVersion: 2 } }] }), 'text')!;
    expect(same.body).toContain('- PV-1 « PV de recette » : version 2 à transmettre ; preuve exigée : Version identifiée');
    expect(same.body).not.toContain('version validée');
    const none = milestoneDecisionRequest(base({ documents: [{ label: 'PV de recette', evidence: 'Pièce obligatoire', carrier: { ref: 'PV-1', currentVersion: null, validatedVersion: null } }] }), 'text')!;
    expect(none.body).toContain('- PV-1 « PV de recette » : aucune version déposée ; preuve exigée : Pièce obligatoire');
    const absent = milestoneDecisionRequest(base({ documents: [{ label: 'Note', evidence: 'Déclaration simple', carrier: null }] }), 'text')!;
    const unmanaged = milestoneDecisionRequest(base({ documents: [{ label: 'Note', evidence: 'Déclaration simple', carrier: { ref: 'T-3', currentVersion: null, validatedVersion: null, managed: false } }] }), 'text')!;
    expect(unmanaged.body).toContain('- T-3 « Note » : pas de fichier géré dans Project OS ; preuve exigée : Déclaration simple');
    expect(absent.body).toContain('- « Note » : aucun document lisible ne le porte pour l’instant ; preuve exigée : Déclaration simple');
  });

  it('sortie d’étape et clôture : le jalon est nommé ; jalon indicatif : aucun délégataire cité ; rien ne manque', () => {
    const exit = milestoneDecisionRequest(base({ milestone: { kind: 'exit', phaseLabel: 'Cadrage', label: 'Go / No go' }, delegates: [], missing: [] }), 'text')!;
    expect(exit.subject).toBe('MEP — Mise en production — Décision attendue : Go / No go');
    expect(exit.body).toContain('- Jalon : sortie de l’étape « Cadrage » (jalon « Go / No go »)');
    expect(exit.body).not.toContain('Délégataires');
    expect(exit.body).toContain('Aucun prérequis non rempli à ce jour.');
    const closure = milestoneDecisionRequest(base({ milestone: { kind: 'closure' }, documents: [] }), 'text')!;
    expect(closure.subject).toBe('MEP — Mise en production — Décision attendue : clôture du projet');
    expect(closure.body).toContain('- Jalon : clôture du projet');
    expect(closure.body).toContain('Aucun document n’est contrôlé à ce jalon.');
  });

  it('délégataire non attribué : cité par son rôle seulement', () => {
    const r = milestoneDecisionRequest(base({ delegates: [{ label: 'Suppléant', person: null }] }), 'text')!;
    expect(r.body).toContain('- Délégataires prévus par la méthode : rôle « Suppléant » (non attribué)');
  });

  it('sans décideur nommé : aucun message (jamais le libellé du rôle à la place de la personne)', () => {
    expect(milestoneDecisionRequest(base({ decider: { label: 'Sponsor', person: null } }), 'mail')).toBeNull();
    expect(milestoneDecisionRequest(base({ decider: { label: 'Sponsor', person: '   ' } }), 'mail')).toBeNull();
    const r = milestoneDecisionRequest(base(), 'text')!;
    expect(r.body).not.toMatch(/Bonjour Sponsor/);
  });

  it('neutralisation : un {{…}} saisi n’est jamais lu comme une variable', () => {
    const r = milestoneDecisionRequest(
      base({
        milestone: { kind: 'point', phaseLabel: 'Cadrage {{auteur}}', label: 'Go {{projet}}' },
        decider: { label: 'Sponsor', person: 'Marie {{date}}' },
        documents: [{ label: 'PV {{risques}}', evidence: 'Pièce obligatoire', carrier: { ref: 'PV-{{x}}', currentVersion: 1, validatedVersion: null } }],
        missing: ['Manquant : « {{{auteur}}} »'],
      }),
      'mail',
    )!;
    expect(r.unknown).toEqual([]);
    expect(r.missing).toEqual([]);
    expect(r.text).not.toContain('{{');
    expect(r.subject).toBe('MEP — Mise en production — Décision attendue : Go { {projet}}');
    expect(r.body.split('\n')[0]).toBe('Bonjour Marie { {date}},');
    expect(r.body).toContain('point « Go { {projet}} » de l’étape « Cadrage { {auteur}} »');
    expect(r.body).toContain('PV-{ {x}} « PV { {risques}} » : version 1 à transmettre');
    expect(r.body).not.toContain('Claire Durand »');
    // `$&` dans un nom n'est pas un motif de remplacement.
    expect(milestoneDecisionRequest(base({ decider: { label: 'Sponsor', person: 'A$&B' } }), 'text')!.body.split('\n')[0]).toBe('Bonjour A$&B,');
  });

  it('un document illisible n’est jamais nommé : seul leur nombre est dit', () => {
    const r = milestoneDecisionRequest(
      base({
        documents: [
          { label: 'PV de recette', evidence: 'Version identifiée', carrier: { ref: 'PV-1', currentVersion: 2, validatedVersion: 2 } },
          { label: 'Dossier secret', evidence: 'Pièce obligatoire', carrier: { ref: 'DS-9', currentVersion: 4, validatedVersion: null }, unreadable: true },
        ],
      }),
      'rich',
    )!;
    for (const t of [r.text, r.html!]) {
      expect(t).not.toContain('Dossier secret');
      expect(t).not.toContain('DS-9');
      expect(t).not.toContain('version 4');
    }
    expect(r.body).toContain('1 document contrôlé à ce jalon n’est pas lisible avec vos droits : ni sa référence ni sa version ne sont citées.');
    expect(r.body).not.toContain('(s)');
  });

  it('le texte standard reste l’un des 17, inchangé ; aucune variable nouvelle', () => {
    expect(STANDARD_COMMUNICATIONS).toHaveLength(17);
    const s = standardCommunication('decision')!;
    expect(s.subject).toBe('{{projet}} — Décision attendue');
    expect(s.body).toContain('{{decisions_attendues}}');
    for (const f of ['text', 'mail', 'teams', 'rich'] as const) {
      const r = milestoneDecisionRequest(base(), f)!;
      expect(r.unknown).toEqual([]);
      expect(r.text).toContain('Marie Martin');
    }
  });
});
