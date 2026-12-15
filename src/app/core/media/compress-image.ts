// Réencode une photo dans le navigateur avant l'envoi : taille réduite, et les données du fichier d'origine
// (lieu GPS, appareil, date) ne sont pas recopiées, puisque seule l'image dessinée est exportée.
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
export const PHOTO_MAX_INPUT_BYTES = 15 * 1024 * 1024;

export async function compressImage(file: File, maxSide: number, quality: number): Promise<Blob> {
  if (!PHOTO_ACCEPT.split(',').includes(file.type)) {
    throw new Error('FORMAT');
  }
  if (file.size > PHOTO_MAX_INPUT_BYTES) {
    throw new Error('TAILLE');
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('FORMAT');
    }
    // Fond blanc : une image PNG transparente ne devient pas noire en JPEG.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('FORMAT'))), 'image/jpeg', quality),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('FORMAT'));
    image.src = url;
  });
}
