/* Opens a picture and makes smaller copies of it. Redrawing also leaves out hidden details, such as where a photo was taken. */
export async function openPicture(file) {
  if (file.size > 40e6) throw Error('size'); try { return await createImageBitmap(file); } catch { throw Error('kind'); }
}
export async function shrink(im, big, q = .84) {
  const k = Math.min(1, big / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  const as = t => new Promise(r => c.toBlob(r, t, q)); let blob = await as('image/webp'); if (blob?.type !== 'image/webp') blob = await as('image/jpeg'); // some browsers can't write WebP
  if (!blob) throw Error('kind'); return { blob, w: c.width, h: c.height };
}
export const WHY = { size: 'is too big. Use one under 40 MB', kind: 'isn’t a picture this browser can open. Try a JPG, PNG or WebP' };
