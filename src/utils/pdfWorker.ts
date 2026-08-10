import * as pdfjsLib from 'pdfjs-dist';

// Configure the worker for pdfjs-dist
const workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

export { pdfjsLib };

/**
 * Load PDF Document from ArrayBuffer, Blob URL, or HTTP URL with stream/range configurations.
 */
export async function loadPdfDocument(source: ArrayBuffer | Uint8Array | string) {
  let loadingTask;

  if (typeof source === 'string') {
    loadingTask = pdfjsLib.getDocument({
      url: source,
      disableAutoFetch: true, // Only fetch ranges needed for current view
      disableStream: false,
      cMapUrl: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/cmaps/`,
      cMapPacked: true,
    });
  } else {
    loadingTask = pdfjsLib.getDocument({
      data: source,
      cMapUrl: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/cmaps/`,
      cMapPacked: true,
    });
  }

  return loadingTask.promise;
}
