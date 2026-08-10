import React, { useEffect, useRef, useState, useMemo } from 'react';
import { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { CropSettings, ReadingTheme } from '../types';

interface PageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  zoomScale: number;
  cropSettings: CropSettings;
  readingTheme: ReadingTheme;
  isVisibleInViewport: boolean;
  onPageRendered?: (pageNumber: number, renderTimeMs: number, memoryMb: number, dpr: number) => void;
  onPageUnmounted?: (pageNumber: number) => void;
  isCropEditMode?: boolean;
  onCropChange?: (newCrop: Partial<CropSettings>) => void;
  fitMode?: boolean | 'width';
  fitContainerWidth?: number;
  fitContainerHeight?: number;
  renderDpr?: number;
  onEffectiveZoomChange?: (scale: number) => void;
}

export const PageCanvas: React.FC<PageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  zoomScale,
  cropSettings,
  readingTheme,
  isVisibleInViewport,
  onPageRendered,
  onPageUnmounted,
  isCropEditMode = false,
  onCropChange,
  fitMode,
  fitContainerWidth,
  fitContainerHeight,
  renderDpr = 1.5,
  onEffectiveZoomChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pageProxy, setPageProxy] = useState<PDFPageProxy | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({ width: 600, height: 800 });
  const [isRendering, setIsRendering] = useState(false);
  const [isRendered, setIsRendered] = useState(false);

  // Active crop margins for this specific page (handles odd/even asymmetry)
  const activeCrop = useMemo(() => {
    if (!cropSettings.enabled) {
      return { top: 0, bottom: 0, left: 0, right: 0 };
    }
    const isEven = pageNumber % 2 === 0;
    if (cropSettings.asymmetricEvenOdd && isEven) {
      return {
        top: cropSettings.top,
        bottom: cropSettings.bottom,
        left: cropSettings.evenLeft ?? cropSettings.left,
        right: cropSettings.evenRight ?? cropSettings.right,
      };
    }
    return {
      top: cropSettings.top,
      bottom: cropSettings.bottom,
      left: cropSettings.left,
      right: cropSettings.right,
    };
  }, [cropSettings, pageNumber]);

  // Load page proxy metadata
  useEffect(() => {
    let isCancelled = false;
    pdfDoc.getPage(pageNumber).then((page) => {
      if (!isCancelled) {
        setPageProxy(page);
        const unscaledViewport = page.getViewport({ scale: 1.0 });
        setDimensions({ width: unscaledViewport.width, height: unscaledViewport.height });
      }
    }).catch(err => {
      console.warn(`Error getting page ${pageNumber}:`, err);
    });

    return () => {
      isCancelled = true;
    };
  }, [pdfDoc, pageNumber]);

  // Calculate auto-fit zoom scale if fitMode is enabled.
  // fitMode=true fits within both container width & height (single page view);
  // fitMode='width' fits the viewport width only (continuous scroll view).
  const effectiveZoomScale = useMemo(() => {
    if (
      !fitMode ||
      !fitContainerWidth ||
      (fitMode === true && !fitContainerHeight) ||
      !dimensions.width ||
      !dimensions.height
    ) {
      return zoomScale;
    }
    const cropWPct = Math.max(10, 100 - activeCrop.left - activeCrop.right);
    const cropHPct = Math.max(10, 100 - activeCrop.top - activeCrop.bottom);

    const croppedW = (dimensions.width * cropWPct) / 100;
    const croppedH = (dimensions.height * cropHPct) / 100;

    // Account for a small inset so the fitted page never touches the viewport edge.
    const availW = Math.max(100, fitContainerWidth - 8);
    if (fitMode === true) {
      const availH = Math.max(100, (fitContainerHeight as number) - 8);
      // Single-page mode is a true "fit page" view. Applying the global zoom
      // multiplier here shrinks an already fitted page a second time.
      return Math.min(availW / croppedW, availH / croppedH);
    }

    const fitScale = availW / croppedW;
    return fitScale * (zoomScale / 1.15);
  }, [fitMode, fitContainerWidth, fitContainerHeight, dimensions, activeCrop, zoomScale]);

  useEffect(() => {
    onEffectiveZoomChange?.(effectiveZoomScale);
  }, [effectiveZoomScale, onEffectiveZoomChange]);

  // Canvas rendering & aggressive memory recycling logic
  useEffect(() => {
    if (!pageProxy || !canvasRef.current) return;

    let renderTask: any = null;
    let startTime = performance.now();

    if (isVisibleInViewport) {
      setIsRendering(true);
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: false });

      if (ctx) {
        // Supersample above the CSS display size. The parent viewer dynamically
        // adjusts this multiplier to stay within the shared memory budget.
        const dpr = renderDpr;
        const scaledViewport = pageProxy.getViewport({ scale: effectiveZoomScale * dpr });

        canvas.width = Math.floor(scaledViewport.width);
        canvas.height = Math.floor(scaledViewport.height);

        renderTask = pageProxy.render({
          canvasContext: ctx,
          viewport: scaledViewport,
        });

        renderTask.promise
          .then(() => {
            setIsRendering(false);
            setIsRendered(true);
            const renderTime = performance.now() - startTime;
            const memoryMb = (canvas.width * canvas.height * 4) / (1024 * 1024);
            if (onPageRendered) onPageRendered(pageNumber, renderTime, memoryMb, dpr);
          })
          .catch((err: any) => {
            if (err?.name !== 'RenderingCancelledException') {
              console.error(`Page ${pageNumber} render error:`, err);
            }
            setIsRendering(false);
          });
      }
    } else {
      // Memory Recycling when scrolled out of view!
      if (isRendered) {
        const canvas = canvasRef.current;
        if (canvas) {
          // Immediately free GPU memory
          canvas.width = 0;
          canvas.height = 0;
        }
        pageProxy.cleanup();
        setIsRendered(false);
        setIsRendering(false);
        if (onPageUnmounted) onPageUnmounted(pageNumber);
      }
    }

    return () => {
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [pageProxy, isVisibleInViewport, effectiveZoomScale, pageNumber, renderDpr]);

  // Math for Visual Crop Clipping via CSS
  // Container aspect box width and height after cropping
  const visibleWidthPct = Math.max(10, 100 - activeCrop.left - activeCrop.right);
  const visibleHeightPct = Math.max(10, 100 - activeCrop.top - activeCrop.bottom);

  // Uncropped page dimensions scaled
  const fullPageWidth = dimensions.width * effectiveZoomScale;
  const fullPageHeight = dimensions.height * effectiveZoomScale;

  // Cropped Container dimensions
  const containerWidth = (fullPageWidth * visibleWidthPct) / 100;
  const containerHeight = (fullPageHeight * visibleHeightPct) / 100;

  // Theme filters
  const getThemeFilter = () => {
    switch (readingTheme) {
      case 'dark':
        return 'brightness(0.95) contrast(1.05)';
      case 'invert':
        return 'invert(0.92) hue-rotate(180deg) contrast(1.1)'; // High readability for scanned docs in dark mode
      case 'sepia':
        return 'sepia(0.35) contrast(1.05) brightness(0.98)';
      default:
        return 'none';
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex items-center justify-center ${fitMode ? 'my-0' : 'my-4'} transition-all duration-150 select-none`}
      style={{
        width: `${containerWidth}px`,
        height: `${containerHeight}px`,
      }}
    >
      {/* Visual Crop Clipping Mask Container */}
      <div
        className={`relative overflow-hidden bg-white dark:bg-gray-900 ${
          fitMode ? '' : 'shadow-2xl rounded-sm border border-gray-200 dark:border-gray-800'
        }`}
        style={{
          width: `${containerWidth}px`,
          height: `${containerHeight}px`,
        }}
      >
        {/* Inner Canvas Container shifted to crop margins */}
        <div
          className="absolute transition-transform duration-75"
          style={{
            width: `${fullPageWidth}px`,
            height: `${fullPageHeight}px`,
            left: `${-(fullPageWidth * activeCrop.left) / 100}px`,
            top: `${-(fullPageHeight * activeCrop.top) / 100}px`,
            filter: getThemeFilter(),
          }}
        >
          <canvas
            ref={canvasRef}
            className="block w-full h-full"
            style={{
              width: `${fullPageWidth}px`,
              height: `${fullPageHeight}px`,
            }}
          />
        </div>

        {/* Loading Skeleton Placeholder when rendering */}
        {(!isRendered || isRendering) && (
          <div className="absolute inset-0 bg-gray-100 dark:bg-gray-800/80 animate-pulse flex flex-col items-center justify-center text-gray-400">
            <span className="text-xs font-mono font-bold uppercase tracking-widest">正在渲染第 {pageNumber} 页...</span>
          </div>
        )}

        {/* Live Interactive Crop Handle Overlay (When editing crop interactively) */}
        {isCropEditMode && onCropChange && (
          <InteractiveCropOverlay
            activeCrop={activeCrop}
            onCropChange={onCropChange}
            containerWidth={containerWidth}
            containerHeight={containerHeight}
          />
        )}
      </div>
    </div>
  );
};

interface InteractiveCropOverlayProps {
  activeCrop: { top: number; bottom: number; left: number; right: number };
  onCropChange: (newCrop: Partial<CropSettings>) => void;
  containerWidth: number;
  containerHeight: number;
}

const InteractiveCropOverlay: React.FC<InteractiveCropOverlayProps> = ({
  activeCrop,
  onCropChange,
}) => {
  const isDraggingRef = useRef<string | null>(null);
  const startPosRef = useRef<{ x: number; y: number; crop: any }>({ x: 0, y: 0, crop: activeCrop });

  const handleMouseDown = (edge: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isDraggingRef.current = edge;
    startPosRef.current = {
      x: e.clientX,
      y: e.clientY,
      crop: { ...activeCrop },
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const dx = moveEvent.clientX - startPosRef.current.x;
      const dy = moveEvent.clientY - startPosRef.current.y;

      const deltaLeft = Math.round((dx / 500) * 100);
      const deltaTop = Math.round((dy / 700) * 100);

      const edge = isDraggingRef.current;
      const initial = startPosRef.current.crop;

      if (edge === 'top') {
        const next = Math.max(0, Math.min(45, initial.top + deltaTop));
        onCropChange({ top: next });
      } else if (edge === 'bottom') {
        const next = Math.max(0, Math.min(45, initial.bottom - deltaTop));
        onCropChange({ bottom: next });
      } else if (edge === 'left') {
        const next = Math.max(0, Math.min(45, initial.left + deltaLeft));
        onCropChange({ left: next });
      } else if (edge === 'right') {
        const next = Math.max(0, Math.min(45, initial.right - deltaLeft));
        onCropChange({ right: next });
      }
    };

    const handleMouseUp = () => {
      isDraggingRef.current = null;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  return (
    <div className="absolute inset-0 pointer-events-none border-2 border-black dark:border-white rounded-2xs z-20">
      {/* Top Handle */}
      <div
        onMouseDown={(e) => handleMouseDown('top', e)}
        className="absolute top-0 left-0 right-0 h-3 bg-black/15 dark:bg-white/15 hover:bg-black/30 dark:hover:bg-white/30 cursor-ns-resize pointer-events-auto flex items-center justify-center"
      >
        <div className="w-8 h-1 bg-black dark:bg-white rounded-full" />
      </div>
      {/* Bottom Handle */}
      <div
        onMouseDown={(e) => handleMouseDown('bottom', e)}
        className="absolute bottom-0 left-0 right-0 h-3 bg-black/15 dark:bg-white/15 hover:bg-black/30 dark:hover:bg-white/30 cursor-ns-resize pointer-events-auto flex items-center justify-center"
      >
        <div className="w-8 h-1 bg-black dark:bg-white rounded-full" />
      </div>
      {/* Left Handle */}
      <div
        onMouseDown={(e) => handleMouseDown('left', e)}
        className="absolute top-0 bottom-0 left-0 w-3 bg-black/15 dark:bg-white/15 hover:bg-black/30 dark:hover:bg-white/30 cursor-ew-resize pointer-events-auto flex items-center justify-center"
      >
        <div className="h-8 w-1 bg-black dark:bg-white rounded-full" />
      </div>
      {/* Right Handle */}
      <div
        onMouseDown={(e) => handleMouseDown('right', e)}
        className="absolute top-0 bottom-0 right-0 w-3 bg-black/15 dark:bg-white/15 hover:bg-black/30 dark:hover:bg-white/30 cursor-ew-resize pointer-events-auto flex items-center justify-center"
      >
        <div className="h-8 w-1 bg-black dark:bg-white rounded-full" />
      </div>

      <div className="absolute top-2 left-2 bg-black text-white dark:bg-white dark:text-black text-[9px] font-mono font-bold uppercase tracking-widest px-2 py-0.5 rounded-xs shadow-md">
        拖拽边缘调整切边
      </div>
    </div>
  );
};
