/**
 * T9c — phrases de l'export d'un projet : l'avertissement « en clair » est exact et ne parle pas du « dossier partagé » (il est vrai pour un fichier posé
 * n'importe où) ; `notCarried` est dit en mots simples ; aucun jargon ; aucune phrase de la page Partage (`PLAIN_WARNING`, `PLAIN_MORE`) n'est réutilisée.
 * Les promesses sont comparées au comportement par `t9-export-api` et l'e2e `t9-exporter-projet` (leçon 8).
 */
import { describe, expect, it } from 'vitest';
import { PLAIN_MORE, PLAIN_WARNING } from '../../src/renderer/features/sharing/sharing-messages';
import * as messages from '../../src/renderer/components/export-project-messages';

const FORBIDDEN = /workflow|objet|trait\b|Studio|dérogation|identifiant|module|\(s\)|bientôt|JSON|CSV/i;
const all = (): string[] => Object.values(messages).flatMap((v) => (typeof v === 'string' ? [v] : []));

describe('phrases exactes', () => {
  it('avertissement avant le clic', () => {
    expect(messages.EXPORT_PLAIN_WARNING).toBe('Ce fichier est en clair : toute personne qui ouvre ce fichier peut lire tout le projet.');
    expect(messages.EXPORT_PLAIN_MORE).toBe('Les éléments supprimés et les anciens textes voyagent aussi dans le fichier.');
    expect(messages.EXPORT_NOT_INCLUDED).toBe('Les documents et les pièces jointes ne sont pas dans ce fichier.');
    expect(messages.EXPORT_SIGNED).toBe('Le fichier est signé par ce poste.');
    expect(messages.EXPORT_ENTRY).toBe('Exporter le projet…');
  });
  it('n’emploie pas les phrases de la page Partage, qui parlent du dossier partagé', () => {
    expect(PLAIN_WARNING).toMatch(/dossier partagé/);
    for (const s of all()) {
      expect(s).not.toBe(PLAIN_WARNING);
      expect(s).not.toBe(PLAIN_MORE);
    }
    expect(messages.EXPORT_PLAIN_WARNING).not.toMatch(/dossier partagé/);
    expect(messages.EXPORT_PLAIN_MORE).not.toMatch(/dossier partagé/);
  });
  it('un projet prêté ou donné, l’espace d’équipe, un fichier existant : chacun a sa phrase', () => {
    expect(messages.EXPORT_LENT).toBe('Ce projet est prêté ou donné : il ne peut pas être exporté tant que le prêt dure ou que vous ne l’avez pas repris.');
    expect(messages.EXPORT_TEAM).toBe('Dans un espace d’équipe, un projet ne s’exporte pas dans un fichier : les projets se partagent par les droits.');
    expect(messages.EXPORT_EXISTS).toBe('Un fichier existe déjà à cet emplacement : rien n’a été remplacé. Choisissez un autre nom.');
  });
  it('comment le reprendre : par le dossier réservé du dossier partagé de l’autre poste (jamais un chemin quelconque)', () => {
    expect(messages.EXPORT_REOPEN).toContain('« projets-partages »');
    expect(messages.EXPORT_REOPEN).toContain('Ouvrir un projet du dossier partagé');
  });
});

describe('le résultat en mots simples', () => {
  const result = { path: '/x/Projet.posprojet', counts: { projects: 1, items: 12 }, events: 30, warnings: ['Un fichier n’est que sur ce poste.'], notCarried: { links: 2, meeting_minutes_drafts: 1, tout_autre_nom_technique: 4 } };
  const view = messages.exportResultView(result, 'Mon projet');
  it('où est le fichier, combien de lignes, ce qui ne voyage pas, comment le reprendre', () => {
    expect(view.headline).toBe('Le projet « Mon projet » est exporté : /x/Projet.posprojet');
    expect(view.lines[0]).toBe('13 lignes et 30 événements de l’historique.');
    expect(view.lines).toContain(messages.EXPORT_NOT_INCLUDED);
    expect(view.lines).toContain('2 liens vers d’autres projets ne sont pas repris.');
    expect(view.lines).toContain('1 brouillon de compte rendu à texte parlé n’est pas repris.');
    expect(view.lines).toContain('Un fichier n’est que sur ce poste.');
    expect(view.lines[view.lines.length - 1]).toBe(messages.EXPORT_REOPEN);
  });
  it('une clé technique inconnue n’est jamais montrée', () => {
    const text = [view.headline, ...view.lines].join('\n');
    expect(text).not.toContain('tout_autre_nom_technique');
    expect(text).toContain('4 éléments appartiennent aux autres données propres à ce poste et ne sont pas repris.');
  });
  it('le résultat répète l’avertissement « en clair » et « signé »', () => {
    expect(view.lines[1]).toBe(`${messages.EXPORT_PLAIN_WARNING} ${messages.EXPORT_SIGNED}`);
  });
  it('aucun mot interdit, aucune forme d’UUID, aucun second format cité', () => {
    for (const s of [...all(), view.headline, ...view.lines]) {
      expect(s, s).not.toMatch(FORBIDDEN);
      expect(s, s).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    }
  });
  it('nom de fichier proposé : celui du projet, avec l’extension du fichier du projet', () => {
    expect(messages.exportDefaultName('Mon projet')).toBe('Mon projet.posprojet');
  });
});
