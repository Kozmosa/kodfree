import { CropSettings } from '../types';
import { PDFPageProxy } from 'pdfjs-dist';

/**
 * Fast automatic white border detection algorithm.
 * Renders the page onto a tiny offscreen canvas and calculates
 * white margin ratios.
 */
export async function detectPageAutoCrop(
  page: PDFPageProxy,
  whitenessThreshold = 240, // RGB values above this are considered background "white"
  paddingPercent = 1 // Add 1% safety padding so content isn't clipped too close
): Promise<{ top: number; bottom: number; left: number; right: number }> {
  try {
    const viewport = page.getViewport({ scale: 0.25 }); // Low res for fast scan
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { top: 10, bottom: 10, left: 8, right: 8 };
    }

    await (page.render({
      canvasContext: ctx,
      viewport: viewport,
      canvasFactory: undefined,
    } as any)).promise;

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    const w = canvas.width;
    const h = canvas.height;

    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;

    // Scan pixels for non-white content
    // Step by 2 pixels for extreme speed
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];

        // If pixel is not transparent and not white background
        const isNonWhite = a > 20 && (r < whitenessThreshold || g < whitenessThreshold || b < whitenessThreshold);
        if (isNonWhite) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    // Cleanup offscreen canvas
    canvas.width = 0;
    canvas.height = 0;

    if (minX >= maxX || minY >= maxY) {
      // Failed to find content, return default moderate margins
      return { top: 10, bottom: 10, left: 8, right: 8 };
    }

    // Convert pixel coordinates to percentage
    let top = Math.max(0, Math.floor((minY / h) * 100) - paddingPercent);
    let bottom = Math.max(0, Math.floor(((h - maxY) / h) * 100) - paddingPercent);
    let left = Math.max(0, Math.floor((minX / w) * 100) - paddingPercent);
    let right = Math.max(0, Math.floor(((w - maxX) / w) * 100) - paddingPercent);

    // Limit maximum auto crop to 35% to avoid over-cropping
    top = Math.min(top, 35);
    bottom = Math.min(bottom, 35);
    left = Math.min(left, 30);
    right = Math.min(right, 30);

    return { top, bottom, left, right };
  } catch (err) {
    console.warn('Auto-crop calculation error:', err);
    return { top: 10, bottom: 10, left: 8, right: 8 };
  }
}
