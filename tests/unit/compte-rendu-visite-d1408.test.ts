/** D-1408 : photos côte à côte dans le compte rendu d'une visite, titre gardé avec elles, légendes. */
import { describe, expect, it } from 'vitest';
import { printHtml } from '../../src/core/documents/print-html';
import { captionOfName, cleanCaption, visitReportBody, type ReportPhoto, type VisitReport } from '../../src/core/documents/visit-report';

const id = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const photo = (width = 4000, height = 3000, caption?: string): ReportPhoto => ({ picture: { mime: 'image/png', data: PNG }, width, height, ...(caption === undefined ? {} : { caption }) });
const reserve = (n: number, photos: string[]) => ({ id: `r${n}`, ref: `RS-${n}`, title: `Réserve ${n}`, status: 'open', late: false, company: 'Société Exemple', place: null, owner: null, due: null, lifted: null, photos });
const report = (seen: ReturnType<typeof reserve>[], photos: string[] = []) => ({ visit: { id: 'v', ref: 'VI-1', title: 'Visite', date: '2026-12-15', place: null, people: null, notes: null, photos, open: seen.length }, seen, earlier: [] }) as unknown as VisitReport;

describe('compte rendu plus court', () => {
  it('une photo se met à côté du texte, plusieurs par lignes de trois ; le titre reste avec les premières', () => {
    const links = [1, 2, 3, 4, 5].map((n) => `${id(n)}/IMG_${n}.jpg`);
    const all = new Map(links.map((_, i) => [id(i + 1), photo()]));
    const { body } = visitReportBody(report([reserve(1, [links[0]!]), reserve(2, links.slice(1)), reserve(3, [])]), all);
    const kept = body.filter((b) => b.kind === 'keep');
    expect(kept).toHaveLength(3);
    expect(kept[0]).toMatchObject({ beside: { picture: id(1), width: 60, height: 45 }, blocks: [{ kind: 'heading', text: 'RS-1 Réserve 1' }, { kind: 'paragraph' }] });
    expect(kept[1]!.blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'photos']);
    expect(kept[2]!.blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph']);
    // La quatrième photo passe à la ligne suivante, hors du bloc gardé d'un tenant.
    expect(body.filter((b) => b.kind === 'photos').map((b) => b.photos.length)).toEqual([1]);
  });

  it('les photos de la visite se rangent aussi par trois ; une petite image n’est pas agrandie', () => {
    const { body } = visitReportBody(report([], [`${id(1)}/a.png`, `${id(2)}/b.png`]), new Map([[id(1), photo(96, 96)], [id(2), photo(3000, 4000)]]));
    expect(body.find((b) => b.kind === 'photos')).toMatchObject({ photos: [{ width: 25.4, height: 25.4 }, { width: 33.8, height: 45 }] });
  });

  it('les légendes sont imprimées, échappées, et disent la photo à qui ne la voit pas', () => {
    const { body, pictures } = visitReportBody(report([reserve(1, [`${id(1)}/Fissure au plafond.jpg`, `${id(2)}/IMG_2.jpg`])]), new Map([[id(1), photo()], [id(2), photo(10, 10, '<b>Mur nord</b>')]]));
    const html = printHtml({ title: 'Compte rendu', footer: '', tables: [], body, pictures, orientation: 'portrait' } as never);
    expect(html).toContain('<figcaption style="font-size: 8pt;">Fissure au plafond</figcaption>');
    expect(html).toContain('alt="Photo de RS-1 : Fissure au plafond"');
    expect(html).toContain('&lt;b&gt;Mur nord&lt;/b&gt;');
    expect(html).not.toContain('<b>Mur');
    expect(html.match(/<img /g)).toHaveLength(2);
  });
});

describe('légende dite par le nom du fichier', () => {
  it('un nom clair est repris, un nom d’appareil, une date ou un identifiant ne l’est pas', () => {
    expect(captionOfName('Fissure_au_plafond.jpg')).toBe('Fissure au plafond');
    expect(captionOfName('Porte 12.JPEG')).toBe('Porte 12');
    for (const name of ['IMG_2034.jpg', 'IMG-20261230-WA0001.jpg', 'PXL_20261230_101112.jpg', 'DSC00012.JPG', '20261230_101112.jpg', 'photo-1a2b3c4d5e6fface.jpg', '5F3A2B1C-ABCD-4EFA-8123-DEADBEEF0001.jpg', 'WhatsApp Image 2026-12-30 at 10.11.12.jpeg', 'Capture d’écran 2026-12-30.png', 'photo (2).jpg', 'DJI_0042.JPG', 'GOPR0042.JPG', 'SAM_0042.jpg', 'FullSizeRender.jpg', 'Snapchat-1234567.jpg', 'IMG_0042_HDR.jpg', 'Portrait 3.jpg']) expect(captionOfName(name), name).toBe('');
  });
  it('une légende ne garde ni saut de ligne ni signe caché', () => {
    expect(cleanCaption('  Mur\n nord\u202e \u0007fin ')).toBe('Mur nord fin');
  });
});
