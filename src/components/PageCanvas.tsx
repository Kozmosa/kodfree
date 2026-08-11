import React, { useEffect, useRef, useState, useMemo } from 'react';
import { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import {
  AnnotationLayerBuilder,
  EventBus,
  PDFFindController,
  SimpleLinkService,
  TextLayerBuilder,
} from 'pdfjs-dist/web/pdf_viewer.mjs';
import { CropSettings, ReadingTheme } from '../types';
import { PdfTextHighlighter } from '../utils/pdfTextHighlighter';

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
  requestRenderSlot?: (pageNumber: number, signal: AbortSignal) => Promise<(() => void) | null>;
  onEffectiveZoomChange?: (scale: number) => void;
}

interface UserHighlight {
  id: string;
  text: string;
  rects: Array<{ x: number; y: number; width: number; height: number }>;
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
  requestRenderSlot,
  onEffectiveZoomChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const annotationLayerRef = useRef<HTMLDivElement>(null);
  const onPageUnmountedRef = useRef(onPageUnmounted);
  const selectionAnchorRef = useRef<{ node: Node; offset: number } | null>(null);
  const [pageProxy, setPageProxy] = useState<PDFPageProxy | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({ width: 600, height: 800 });
  const [isRendering, setIsRendering] = useState(false);
  const [isRendered, setIsRendered] = useState(false);
  const [highlights, setHighlights] = useState<UserHighlight[]>([]);
  const [selectionRects, setSelectionRects] = useState<UserHighlight['rects']>([]);
  const [pendingHighlight, setPendingHighlight] = useState<{
    text: string;
    x: number;
    y: number;
    rects: UserHighlight['rects'];
  } | null>(null);
  const documentFingerprint = pdfDoc.fingerprints?.[0] || 'document';
  const highlightStorageKey = `kodfree-highlights:${documentFingerprint}:${pageNumber}`;
  const legacyHighlightStorageKey = `paperfocus-highlights:${documentFingerprint}:${pageNumber}`;

  useEffect(() => {
    onPageUnmountedRef.current = onPageUnmounted;
  }, [onPageUnmounted]);

  useEffect(() => {
    try {
      const storedHighlights =
        localStorage.getItem(highlightStorageKey) ??
        localStorage.getItem(legacyHighlightStorageKey) ??
        '[]';
      setHighlights(JSON.parse(storedHighlights));
      if (!localStorage.getItem(highlightStorageKey) && storedHighlights !== '[]') {
        localStorage.setItem(highlightStorageKey, storedHighlights);
      }
      localStorage.removeItem(legacyHighlightStorageKey);
    } catch {
      setHighlights([]);
    }
    setPendingHighlight(null);
  }, [highlightStorageKey, legacyHighlightStorageKey]);

  const persistHighlights = (next: UserHighlight[]) => {
    setHighlights(next);
    localStorage.setItem(highlightStorageKey, JSON.stringify(next));
  };

  const handleTextSelection = () => {
    const host = textLayerRef.current;
    const selection = document.getSelection();
    if (!host || !selection || selection.isCollapsed || selection.rangeCount === 0) {
      setPendingHighlight(null);
      setSelectionRects([]);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!host.contains(range.commonAncestorContainer)) return;

    const hostRect = host.getBoundingClientRect();
    const rects = Array.from(range.getClientRects())
      .filter((rect) => rect.width > 1 && rect.height > 1)
      .map((rect) => ({
        x: (rect.left - hostRect.left) / effectiveZoomScale,
        y: (rect.top - hostRect.top) / effectiveZoomScale,
        width: rect.width / effectiveZoomScale,
        height: rect.height / effectiveZoomScale,
      }));
    if (!rects.length) return;
    setSelectionRects(rects);
    const lastRect = rects.at(-1)!;
    setPendingHighlight({
      text: selection.toString().replaceAll('\u0000', '').normalize('NFC'),
      x: Math.min(dimensions.width - 72 / effectiveZoomScale, lastRect.x + lastRect.width),
      y: lastRect.y + lastRect.height,
      rects,
    });
  };

  const getCaretPosition = (x: number, y: number, target?: EventTarget | null) => {
    const targetSpan = target instanceof Element
      ? target.closest<HTMLElement>('.pdf-text-layer span')
      : null;
    const textNode = targetSpan?.firstChild;
    if (targetSpan && textNode?.nodeType === Node.TEXT_NODE) {
      const rect = targetSpan.getBoundingClientRect();
      const textLength = textNode.textContent?.length ?? 0;
      const ratio = rect.width > 0 ? Math.max(0, Math.min(1, (x - rect.left) / rect.width)) : 0;
      return { node: textNode, offset: Math.round(ratio * textLength) };
    }

    const caretPosition = document.caretPositionFromPoint?.(x, y);
    if (caretPosition) {
      return { node: caretPosition.offsetNode, offset: caretPosition.offset };
    }
    const caretRange = (document as Document & {
      caretRangeFromPoint?: (clientX: number, clientY: number) => Range | null;
    }).caretRangeFromPoint?.(x, y);
    return caretRange
      ? { node: caretRange.startContainer, offset: caretRange.startOffset }
      : null;
  };

  const handleTextPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const hitTarget = document.elementFromPoint(event.clientX, event.clientY);
    const caret = getCaretPosition(event.clientX, event.clientY, hitTarget);
    if (caret && textLayerRef.current?.contains(caret.node)) {
      event.preventDefault();
      document.getSelection()?.removeAllRanges();
      setSelectionRects([]);
      setPendingHighlight(null);
      selectionAnchorRef.current = caret;
    }
  };

  const handleTextPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const anchor = selectionAnchorRef.current;
    if (!anchor || (event.buttons & 1) === 0) return;
    const hitTarget = document.elementFromPoint(event.clientX, event.clientY);
    const focus = getCaretPosition(event.clientX, event.clientY, hitTarget);
    if (
      !focus ||
      !focus.node.textContent ||
      !textLayerRef.current?.contains(focus.node) ||
      focus.node.parentElement?.closest('.endOfContent')
    ) return;

    const anchorRange = document.createRange();
    anchorRange.setStart(anchor.node, anchor.offset);
    anchorRange.collapse(true);
    const focusRange = document.createRange();
    focusRange.setStart(focus.node, focus.offset);
    focusRange.collapse(true);

    const range = document.createRange();
    if (anchorRange.compareBoundaryPoints(Range.START_TO_START, focusRange) <= 0) {
      range.setStart(anchor.node, anchor.offset);
      range.setEnd(focus.node, focus.offset);
    } else {
      range.setStart(focus.node, focus.offset);
      range.setEnd(anchor.node, anchor.offset);
    }

    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    event.preventDefault();
  };

  const handleTextPointerUp = () => {
    selectionAnchorRef.current = null;
    requestAnimationFrame(handleTextSelection);
  };

  const handleTextDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const hitTarget = document.elementFromPoint(event.clientX, event.clientY);
    const targetSpan = hitTarget?.closest?.('.pdf-text-layer span');
    const textNode = targetSpan?.firstChild;
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return;
    const range = document.createRange();
    range.selectNodeContents(textNode);
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    requestAnimationFrame(handleTextSelection);
  };

  useEffect(() => {
    let frame = 0;
    const updateSelection = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(handleTextSelection);
    };
    document.addEventListener('selectionchange', updateSelection);
    return () => {
      document.removeEventListener('selectionchange', updateSelection);
      cancelAnimationFrame(frame);
    };
  });

  const addPendingHighlight = () => {
    if (!pendingHighlight) return;
    persistHighlights([
      ...highlights,
      { id: crypto.randomUUID(), text: pendingHighlight.text, rects: pendingHighlight.rects },
    ]);
    document.getSelection()?.removeAllRanges();
    setSelectionRects([]);
    setPendingHighlight(null);
  };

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
    let loadedPage: PDFPageProxy | null = null;
    pdfDoc.getPage(pageNumber).then((page) => {
      loadedPage = page;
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
      loadedPage?.cleanup();
    };
  }, [pdfDoc, pageNumber]);

  useEffect(() => {
    return () => {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      onPageUnmountedRef.current?.(pageNumber);
    };
  }, [pageNumber]);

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

  const viewerServices = useMemo(() => {
    const eventBus = new EventBus();
    const linkService = new SimpleLinkService({ eventBus });
    linkService.setDocument(pdfDoc);
    const findController = new PDFFindController({ eventBus, linkService });
    findController.setDocument(pdfDoc);
    return { eventBus, linkService, findController };
  }, [pdfDoc]);

  // PDF.js Viewer text layer: mature cross-line selection/copy plus find highlighting.
  useEffect(() => {
    const host = textLayerRef.current;
    if (!pageProxy || !host || !isVisibleInViewport) return;

    let cancelled = false;
    host.replaceChildren();
    const highlighter = new PdfTextHighlighter(
      viewerServices.findController,
      viewerServices.eventBus,
      pageNumber - 1
    );
    const textLayer = new TextLayerBuilder({
      pdfPage: pageProxy,
      highlighter: highlighter as never,
      enablePermissions: false,
      onAppend: (layer: HTMLDivElement) => {
        layer.classList.add('pdf-text-layer');
        layer.style.setProperty('--total-scale-factor', String(effectiveZoomScale));
        host.append(layer);
      },
    });

    const renderTextLayer = async () => {
      try {
        const viewport = pageProxy.getViewport({ scale: effectiveZoomScale });
        await textLayer.render({
          viewport,
          images: undefined as never,
          textContentParams: {
            includeMarkedContent: true,
            disableNormalization: true,
          },
        });
        if (cancelled) textLayer.cancel();
      } catch (error: any) {
        if (!cancelled && error?.name !== 'AbortException') {
          console.warn(`Page ${pageNumber} text layer render error:`, error);
        }
      }
    };

    renderTextLayer();
    return () => {
      cancelled = true;
      textLayer.cancel();
      host.replaceChildren();
    };
  }, [pageProxy, pageNumber, effectiveZoomScale, isVisibleInViewport, viewerServices]);

  // PDF-native links, notes and form widgets.
  useEffect(() => {
    const host = annotationLayerRef.current;
    if (!pageProxy || !host || !isVisibleInViewport) return;
    host.replaceChildren();
    const builder = new AnnotationLayerBuilder({
      pdfPage: pageProxy,
      linkService: viewerServices.linkService,
      renderForms: true,
      onAppend: (layer: HTMLDivElement) => host.append(layer),
    });
    builder.render({ viewport: pageProxy.getViewport({ scale: effectiveZoomScale }) }).catch((error) => {
      console.warn(`Page ${pageNumber} annotation layer render error:`, error);
    });
    return () => {
      builder.cancel();
      host.replaceChildren();
    };
  }, [pageProxy, pageNumber, effectiveZoomScale, isVisibleInViewport, viewerServices]);

  // Canvas rendering & aggressive memory recycling logic
  useEffect(() => {
    if (!pageProxy || !canvasRef.current) return;

    let renderTask: any = null;
    let releaseSlot: (() => void) | null = null;
    const abortController = new AbortController();

    if (isVisibleInViewport) {
      setIsRendering(true);
      const render = async () => {
        releaseSlot = requestRenderSlot
          ? await requestRenderSlot(pageNumber, abortController.signal)
          : () => {};
        if (!releaseSlot || abortController.signal.aborted || !canvasRef.current) {
          releaseSlot?.();
          releaseSlot = null;
          return;
        }

        const startTime = performance.now();
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: false });
        if (!ctx) {
          releaseSlot();
          releaseSlot = null;
          return;
        }

        const dpr = renderDpr;
        const scaledViewport = pageProxy.getViewport({ scale: effectiveZoomScale * dpr });
        canvas.width = Math.floor(scaledViewport.width);
        canvas.height = Math.floor(scaledViewport.height);
        renderTask = pageProxy.render({ canvasContext: ctx, viewport: scaledViewport });

        try {
          await renderTask.promise;
          if (!abortController.signal.aborted) {
            setIsRendering(false);
            setIsRendered(true);
            const renderTime = performance.now() - startTime;
            const memoryMb = (canvas.width * canvas.height * 4) / (1024 * 1024);
            if (onPageRendered) onPageRendered(pageNumber, renderTime, memoryMb, dpr);
          }
        } catch (err: any) {
          if (err?.name !== 'RenderingCancelledException') {
            console.error(`Page ${pageNumber} render error:`, err);
          }
          if (!abortController.signal.aborted) {
            setIsRendering(false);
          }
        } finally {
          releaseSlot?.();
          releaseSlot = null;
        }
      };
      void render();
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
      abortController.abort();
      if (renderTask) {
        renderTask.cancel();
      }
      releaseSlot?.();
      releaseSlot = null;
    };
  }, [pageProxy, isVisibleInViewport, effectiveZoomScale, pageNumber, renderDpr, requestRenderSlot]);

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
      className={`relative flex items-center justify-center ${fitMode ? 'my-0' : 'my-4'} transition-all duration-150`}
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
          className="absolute isolate transition-transform duration-75"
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
            className="relative z-10 block h-full w-full select-none mix-blend-multiply"
            style={{
              width: `${fullPageWidth}px`,
              height: `${fullPageHeight}px`,
            }}
          />
          <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
            {highlights.flatMap((highlight) =>
              highlight.rects.map((rect, index) => (
                <span
                  key={`${highlight.id}-${index}`}
                  title={highlight.text}
                  className="absolute bg-amber-300/45"
                  style={{
                    left: rect.x * effectiveZoomScale,
                    top: rect.y * effectiveZoomScale,
                    width: rect.width * effectiveZoomScale,
                    height: rect.height * effectiveZoomScale,
                  }}
                />
              ))
            )}
          </div>
          <div className="pointer-events-none absolute inset-0 z-[1]" aria-hidden="true">
            {selectionRects.map((rect, index) => (
              <span
                key={index}
                className="absolute bg-blue-500/35"
                style={{
                  left: rect.x * effectiveZoomScale,
                  top: rect.y * effectiveZoomScale,
                  width: rect.width * effectiveZoomScale,
                  height: rect.height * effectiveZoomScale,
                }}
              />
            ))}
          </div>
          <div
            ref={textLayerRef}
            onPointerDown={handleTextPointerDown}
            onPointerMove={handleTextPointerMove}
            onPointerUp={handleTextPointerUp}
            onPointerCancel={() => { selectionAnchorRef.current = null; }}
            onDoubleClick={handleTextDoubleClick}
            className="absolute inset-0 z-20 cursor-text select-text"
          />
          <div ref={annotationLayerRef} className="absolute inset-0 z-30 pointer-events-none" />
          {pendingHighlight && (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={addPendingHighlight}
              className="absolute z-40 rounded-sm bg-black px-2 py-1 text-[10px] font-bold text-white shadow-lg hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-200"
              style={{
                left: pendingHighlight.x * effectiveZoomScale,
                top: pendingHighlight.y * effectiveZoomScale + 4,
              }}
            >
              高亮
            </button>
          )}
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
