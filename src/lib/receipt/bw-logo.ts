'use client';

const bwCache = new Map<string, string>();

/**
 * Converts a logo image URL to a 1-bit black-and-white PNG data URL using
 * grayscale + Floyd-Steinberg dithering, scaled to thermal printable width
 * (384px for 58mm, 576px for 80mm), and caches the result.
 */
export async function toOneBitLogoDataUrl(
  src: string,
  paperSize: '58mm' | '80mm'
): Promise<string | null> {
  const maxWidth = paperSize === '58mm' ? 384 : 576;
  const cacheKey = `${src}|${maxWidth}`;
  const cached = bwCache.get(cacheKey);
  if (cached) return cached;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const scale = Math.min(1, maxWidth / Math.max(1, img.naturalWidth));
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }

        // White background so transparent PNGs print cleanly on thermal paper
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;
        const gray = new Float32Array(width * height);

        for (let i = 0; i < width * height; i += 1) {
          const idx = i * 4;
          gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        }

        // Floyd-Steinberg dithering
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const i = y * width + x;
            const oldVal = gray[i];
            const newVal = oldVal < 128 ? 0 : 255;
            const err = oldVal - newVal;
            gray[i] = newVal;

            if (x + 1 < width) gray[i + 1] += (err * 7) / 16;
            if (y + 1 < height) {
              if (x > 0) gray[i + width - 1] += (err * 3) / 16;
              gray[i + width] += (err * 5) / 16;
              if (x + 1 < width) gray[i + width + 1] += (err * 1) / 16;
            }
          }
        }

        for (let i = 0; i < width * height; i += 1) {
          const v = gray[i] < 128 ? 0 : 255;
          const idx = i * 4;
          data[idx] = v;
          data[idx + 1] = v;
          data[idx + 2] = v;
          data[idx + 3] = 255;
        }

        ctx.putImageData(imageData, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        bwCache.set(cacheKey, dataUrl);
        resolve(dataUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Memoized wrapper for fetching & dithering the receipt logo by url + paperSize.
 */
export async function getReceiptLogo(
  url: string,
  paperSize: '58mm' | '80mm'
): Promise<string | null> {
  if (!url) return null;
  try {
    return await toOneBitLogoDataUrl(url, paperSize);
  } catch {
    return null;
  }
}
