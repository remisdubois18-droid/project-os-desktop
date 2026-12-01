/**
 * Images **réellement rangées** par le produit construit (TB-7, relance 2, point 0) : octets relevés par l'e2e
 * `tests/e2e/tableau-blanc-7-images.spec.ts` (lignes « [TB-7 octets rangés] » de sa sortie, Linux, 2026-12-01), recopiés
 * tels quels en base64. Ce sont les témoins de ce que le ré-encodage de la fenêtre écrit : le contrôle « au rangement » doit
 * toujours les admettre. Si la fenêtre change d'encodeur, rejouer l'e2e et comparer son relevé à celui du journal de la fiche.
 */

/** PNG de 64 × 48 points (deux bandes opaques), collé avec des métadonnées, rangé : `IHDR` 8, 6, 0, 0, 0 ; `IHDR, IDAT, IDAT, IEND` ; 237 octets. */
export const STORED_PNG_PASTED =
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAYAAAChS3wfAAAAoklEQVR4AeyVsQ3AMAzDghzi/4/KL+muRegUQGKBDoYnUXS7z8x9+c6c+/Ldq/wBQLkACwMwoJwAJ1AuAB9BToATKCfACZQL0PcX0MI5ASXSNmNAW+OaFwOUSNuMAW2Na14MUCJtMwa0Na55MUCJtM0YkN64y4cBjlD6HgPSG3b5MMARSt9jQHrDLh8GOELpewxIb9jlwwBHKH2PAWkN/83zAQAA///K9Bs1AAAABklEQVQDAJQshiGUp42KAAAAAElFTkSuQmCC';

/** PNG de 64 × 48 points à points transparents, collé, rangé : `IHDR` 8, 6, 0, 0, 0 ; `IHDR, IDAT, IDAT, IEND` ; 256 octets. */
export const STORED_PNG_TRANSPARENT =
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAYAAAChS3wfAAAAtUlEQVR4AeySsQ2AQAwD0Q+SWdkTdoE+BRYFWHIOieKVIrHv1ll1fflXHfvTv5m/Zd5vX08BdgTmAzDADMC+HgPsCMwHYIAZgH09BtgRmA/AADMA+3oMsCP4+YC+DgN6I9PeGDCNeM+LAb2RaW8MmEa858WA3si0NwZMI97zYkBvZNobA9KJq3wYoBpKn2NAOmGVDwNUQ+lzDEgnrPJhgGoofY4B6YRVPgxQDaXPMSCN8Ns8NwAAAP//hx1g3QAAAAZJREFUAwDAqD9BTkHSigAAAABJRU5ErkJggg==';

/** JPEG de 80 × 60 points, collé avec un Exif, rangé : trame `FFC0`, précision 8, 3 composantes ; un `SOS` de longueur 12, 3 composantes ; 394 octets. */
export const STORED_JPEG_PASTED =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAA8AFADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFwEBAQEBAAAAAAAAAAAAAAAACAAJB//EABkRAQADAQEAAAAAAAAAAAAAAAAHRMKCg//aAAwDAQACEQMRAD8AiQDlR+gCQkKvJCVMH3/PQ2zFS7yAFSNgAkrwDK1pKAJCQq8kJUwff89DbMVLvIAVI2ACSvAMrWkoAkJCryQlTB9/z0NsxUu8gBUjYAJK8AytaSgCQkKvJCVMH3/PQ2zFS7yAFSNgAk//2Q==';
