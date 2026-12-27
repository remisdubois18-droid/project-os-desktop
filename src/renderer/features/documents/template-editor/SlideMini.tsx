/** Vignette d'une diapositive (D-756) : la même composition, en petit et sans rien à écrire. */
import { memo, useContext } from 'react';
import type { SlideDesign } from '../../../../core/contracts/api/documents-template-editor';
import { freed } from '../../../../core/documents/template-compose';
import { readableText } from '../../../../core/documents/template-slots';
import { BlockContent, blockLook, points } from './FreeBlocks';
import { place } from './FreeSlide';
import { PlacedData } from './SlotInput';

export const SlideMini = memo(function SlideMini({ slide }: { slide: SlideDesign }) {
  const placed = useContext(PlacedData);
  const { title, blocks, back } = freed(slide);
  return (
    <span className="template-slide free-canvas template-mini" data-kind="free" data-back={back} aria-hidden="true">
      {title.trim() && <span className="free-title" style={{ fontSize: points(28) }}><span className="free-still template-slide-title">{readableText(title, placed)}</span></span>}
      {blocks.map((b, i) => <span key={i} className="template-mini-block" style={{ ...place(b), ...blockLook(b, back) }}><BlockContent block={b} /></span>)}
    </span>
  );
});
