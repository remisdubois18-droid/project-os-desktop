/** Images d'une page que son modèle peut garder (D-737) : telles quelles si elles s'y prêtent, réduites sinon. */
import type { NativeBlock, NativePictures } from '../../../../core/contracts/api/documents-native';
import { whiteboardImageBytes } from '../../../../core/diagrams/whiteboard-image';
import { PAGE_TEMPLATE_MAX_BYTES } from '../../../../core/work-templates/model';
import { preparePicture, reusable, type PictureEngine } from '../../../components/rich-editor/page/picture';

/** Place laissée au texte du modèle. */
const PICTURES_MAX = PAGE_TEMPLATE_MAX_BYTES - 2 * 1024 * 1024;

export interface KeptPage {
  blocks: NativeBlock[];
  /** Octets de chaque image gardée, par le repère qu'elle a dans `blocks` ; une image absente d'ici n'est pas reprise. */
  pictures: Record<string, string>;
}

export async function keptPage(blocks: readonly NativeBlock[], pictures: NativePictures, engine?: PictureEngine): Promise<KeptPage> {
  // Le repère d'une image lue est celui du fichier Word : le modèle lui en donne un à lui.
  const ids = new Map<string, string>();
  const kept: Record<string, string> = {};
  let size = 0;
  const out: NativeBlock[] = [];
  for (const b of blocks) {
    if (b.kind !== 'image') {
      out.push(b);
      continue;
    }
    let id = ids.get(b.picture);
    if (!id) {
      id = `image-${ids.size + 1}`;
      ids.set(b.picture, id);
      const data = await dataOf(pictures[b.picture], engine);
      if (data !== null && size + data.length <= PICTURES_MAX) {
        size += data.length;
        kept[id] = data;
      }
    }
    out.push({ ...b, picture: id });
  }
  return { blocks: out, pictures: kept };
}

async function dataOf(picture: NativePictures[string] | undefined, engine: PictureEngine | undefined): Promise<string | null> {
  if (!picture) return null;
  if (reusable(picture)) return picture.data;
  const read = whiteboardImageBytes(picture.data);
  if (!read.ok) return null;
  const bytes = read.bytes.slice();
  const made = await preparePicture({ size: bytes.byteLength, arrayBuffer: async () => bytes.buffer }, engine);
  return made.ok ? made.picture.data : null;
}
