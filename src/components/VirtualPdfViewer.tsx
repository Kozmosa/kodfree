import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { PDFDocumentProxy } from 'pdfjs-dist';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CropSettings, ReadingTheme, ViewMode, PerformanceStats, RenderQualityMode } from '../types';
import { PageCanvas } from './PageCanvas';

interface VirtualPdfViewerProps {
  pdfDoc: PDFDocumentProxy;
  totalPages: number;
  currentPage: number;
  zoomScale: number;
  cropSettings: CropSettings;
  readingTheme: ReadingTheme;
  viewMode: ViewMode;
  isCropEditMode: boolean;
  renderQuality: RenderQualityMode;
  onPageChange: (newPage: number) => void;
  onScrollRatioChange?: (ratio: number) => void;
  onCropChange: (newCrop: Partial<CropSettings>) => void;
  onStatsUpdate: (stats: Partial<PerformanceStats>) => void;
  onEffectiveZoomChange?: (scale: number) => void;
}

export const VirtualPdfViewer: React.FC<VirtualPdfViewerProps> = ({
  pdfDoc,
  totalPages,
  currentPage,
  zoomScale,
  cropSettings,
  readingTheme,
  viewMode,
  isCropEditMode,
  renderQuality,
  onPageChange,
  onScrollRatioChange,
  onCropChange,
  onStatsUpdate,
  onEffectiveZoomChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visiblePages, setVisiblePages] = useState<Set<number>>(new Set([currentPage]));
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({ width: 800, height: 600 });
  const activeCanvasesCountRef = useRef(0);
  const recycledCanvasesCountRef = useRef(0);
  const renderedPagesSetRef = useRef<Set<number>>(new Set());
  const lastWheelTimeRef = useRef<number>(0);
  const canvasMemoryRef = useRef<Map<number, { memoryMb: number; dpr: number }>>(new Map());
  const [renderDpr, setRenderDpr] = useState(2.5);
  const maxQualityDpr = renderQuality === 'standard' ? 1.5 : renderQuality === 'clear' ? 2 : 2.5;

  const getTotalCanvasMemory = (entries: Map<number, { memoryMb: number; dpr: number }>) => {
    let total = 0;
    entries.forEach((entry) => {
      total += entry.memoryMb;
    });
    return total;
  };

  useEffect(() => {
    // Re-attempt the selected quality ceiling when the user changes modes;
    // the measured-memory callback will immediately step it down if needed.
    setRenderDpr(maxQualityDpr);
  }, [maxQualityDpr]);

  // ResizeObserver for measuring container dimensions
  useEffect(() => {
    if (!containerRef.current) return;
    const updateDimensions = () => {
      if (containerRef.current) {
        setContainerSize({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    updateDimensions();
    const observer = new ResizeObserver(updateDimensions);
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Discrete Wheel Navigation for Single Page Mode
  const handleWheel = (e: React.WheelEvent) => {
    if (viewMode !== 'single') return;
    const now = Date.now();
    if (now - lastWheelTimeRef.current < 200) return; // 200ms throttle

    if (Math.abs(e.deltaY) > 12) {
      if (e.deltaY > 0 && currentPage < totalPages) {
        lastWheelTimeRef.current = now;
        onPageChange(currentPage + 1);
      } else if (e.deltaY < 0 && currentPage > 1) {
        lastWheelTimeRef.current = now;
        onPageChange(currentPage - 1);
      }
    }
  };

  const isScrollUpdatingRef = useRef(false);
  const isProgrammaticScrollRef = useRef(false);
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;

  // Buffer range around current page (e.g. render current +/- 2 pages)
  const bufferPagesCount = 2;

  // Calculate pages to keep mounted based on viewport scroll position
  const updateVisiblePages = useCallback(() => {
    if (!containerRef.current || viewMode === 'single') return;

    const container = containerRef.current;
    const scrollTop = container.scrollTop;
    const scrollHeight = container.scrollHeight - container.clientHeight;

    if (scrollHeight > 0 && onScrollRatioChange) {
      onScrollRatioChange(scrollTop / scrollHeight);
    }

    // Determine current page based on scroll positions of page elements
    const pageElements = container.querySelectorAll('[data-page-number]');
    let closestPage = currentPageRef.current;
    let minDiff = Infinity;
    const containerCenter = container.getBoundingClientRect().top + container.clientHeight / 2;

    const newVisibleSet = new Set<number>();

    pageElements.forEach((el) => {
      const pageNum = parseInt(el.getAttribute('data-page-number') || '1', 10);
      const rect = el.getBoundingClientRect();
      const elCenter = rect.top + rect.height / 2;
      const diff = Math.abs(elCenter - containerCenter);

      if (diff < minDiff) {
        minDiff = diff;
        closestPage = pageNum;
      }

      // Check if element is near viewport (within 1.5 screen heights)
      const isNearViewport =
        rect.bottom >= -window.innerHeight * 0.8 &&
        rect.top <= window.innerHeight * 1.8;

      if (isNearViewport) {
        newVisibleSet.add(pageNum);
      }
    });

    if (!isProgrammaticScrollRef.current && closestPage !== currentPageRef.current) {
      isScrollUpdatingRef.current = true;
      onPageChange(closestPage);
    }

    // Always ensure current page +/- bufferPagesCount are included in visible set
    for (
      let i = Math.max(1, closestPage - bufferPagesCount);
      i <= Math.min(totalPages, closestPage + bufferPagesCount);
      i++
    ) {
      newVisibleSet.add(i);
    }

    setVisiblePages(newVisibleSet);
  }, [totalPages, viewMode, onPageChange, onScrollRatioChange]);

  // Scroll event listener with requestAnimationFrame throttling
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let rafId: number;
    const handleScroll = () => {
      rafId = requestAnimationFrame(updateVisiblePages);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    updateVisiblePages(); // Initial check

    return () => {
      container.removeEventListener('scroll', handleScroll);
      cancelAnimationFrame(rafId);
    };
  }, [updateVisiblePages]);

  // Handle page jump explicitly
  const scrollToPage = useCallback((pageNum: number) => {
    const container = containerRef.current;
    if (!container) return;
    const targetEl = container.querySelector(`[data-page-number="${pageNum}"]`);
    if (targetEl) {
      const containerRect = container.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      isProgrammaticScrollRef.current = true;
      container.scrollTo({
        top: container.scrollTop + targetRect.top - containerRect.top - 24,
        behavior: 'auto',
      });
      requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    }
  }, []);

  // When currentPage changes externally (e.g. from thumbnail or jump input)
  useEffect(() => {
    if (viewMode === 'single') {
      setVisiblePages(new Set([currentPage]));
    } else {
      if (isScrollUpdatingRef.current) {
        isScrollUpdatingRef.current = false;
      } else {
        scrollToPage(currentPage);
      }
    }
  }, [currentPage, viewMode, scrollToPage]);

  // Performance callbacks
  const updateRenderBudget = (entries: Map<number, { memoryMb: number; dpr: number }>) => {
    const baseMemoryMb = Array.from(entries.values()).reduce(
      (total, entry) => total + entry.memoryMb / (entry.dpr * entry.dpr),
      0
    );
    const eligibleDprs = [1.5, 2, 2.5].filter(
      (dpr) => dpr <= maxQualityDpr && baseMemoryMb * dpr * dpr <= 100
    );
    const nextDpr = eligibleDprs.at(-1) ?? 1.5;
    setRenderDpr((current) => (current === nextDpr ? current : nextDpr));
  };

  const handlePageRendered = (pageNum: number, renderTimeMs: number, memoryMb: number, dpr: number) => {
    renderedPagesSetRef.current.add(pageNum);
    if (viewMode === 'single') {
      canvasMemoryRef.current.clear();
    }
    canvasMemoryRef.current.set(pageNum, { memoryMb, dpr });
    activeCanvasesCountRef.current = canvasMemoryRef.current.size;
    const totalMemoryMb = getTotalCanvasMemory(canvasMemoryRef.current);
    onStatsUpdate({
      activeCanvases: activeCanvasesCountRef.current,
      recycledCanvases: recycledCanvasesCountRef.current,
      renderedPages: new Set(renderedPagesSetRef.current),
      avgRenderTimeMs: Math.round(renderTimeMs),
      estimatedVramMb: Math.round(totalMemoryMb),
      dprUsed: dpr,
    });
    updateRenderBudget(canvasMemoryRef.current);
  };

  const handlePageUnmounted = (pageNum: number) => {
    recycledCanvasesCountRef.current += 1;
    canvasMemoryRef.current.delete(pageNum);
    const totalMemoryMb = getTotalCanvasMemory(canvasMemoryRef.current);
    onStatsUpdate({
      recycledCanvases: recycledCanvasesCountRef.current,
      activeCanvases: canvasMemoryRef.current.size,
      estimatedVramMb: Math.round(totalMemoryMb),
    });
    updateRenderBudget(canvasMemoryRef.current);
  };

  // Generate page list for rendering
  const pagesToRender = useMemo(() => {
    const pages = [];
    for (let p = 1; p <= totalPages; p++) {
      pages.push(p);
    }
    return pages;
  }, [totalPages]);

  // Background Theme Styling
  const getContainerBg = () => {
    switch (readingTheme) {
      case 'dark':
      case 'invert':
        return 'bg-gray-950 text-gray-100';
      case 'sepia':
        return 'bg-[#f4ecd8] text-[#433422]';
      default:
        return 'bg-gray-100 dark:bg-gray-950 text-gray-900 dark:text-gray-100';
    }
  };

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      className={`relative flex-1 w-full h-full ${
        viewMode === 'single' ? 'overflow-hidden flex items-center justify-center p-0 select-none' : 'overflow-y-auto overflow-x-auto flex flex-col items-center py-6 px-4 custom-scrollbar'
      } transition-colors duration-200 ${getContainerBg()}`}
    >
      {viewMode === 'single' ? (
        // Single Page View (Auto Fit Page & Discrete Turn)
        <div className="relative w-full h-full flex flex-col items-center justify-center" data-page-number={currentPage}>
          <PageCanvas
            pdfDoc={pdfDoc}
            pageNumber={currentPage}
            zoomScale={zoomScale}
            cropSettings={cropSettings}
            readingTheme={readingTheme}
            isVisibleInViewport={true}
            onPageRendered={handlePageRendered}
            onPageUnmounted={handlePageUnmounted}
            isCropEditMode={isCropEditMode}
            onCropChange={onCropChange}
            fitMode={true}
            fitContainerWidth={containerSize.width}
            fitContainerHeight={containerSize.height}
            renderDpr={renderDpr}
            onEffectiveZoomChange={onEffectiveZoomChange}
          />

          {/* Floating Discrete Page Prev/Next Controls */}
          {currentPage > 1 && (
            <button
              onClick={() => onPageChange(currentPage - 1)}
              className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/60 dark:bg-white/60 text-white dark:text-black hover:bg-black dark:hover:bg-white transition-all shadow-md z-30 opacity-60 hover:opacity-100 flex items-center justify-center"
              title="上一页 (PageUp / 向上滚轮)"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {currentPage < totalPages && (
            <button
              onClick={() => onPageChange(currentPage + 1)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/60 dark:bg-white/60 text-white dark:text-black hover:bg-black dark:hover:bg-white transition-all shadow-md z-30 opacity-60 hover:opacity-100 flex items-center justify-center"
              title="下一页 (PageDown / 向下滚轮)"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
      ) : viewMode === 'dual' ? (
        // Dual Page Side-by-Side Book View
        <div className="flex flex-col items-center gap-8 w-full max-w-7xl">
          {Array.from({ length: Math.ceil(totalPages / 2) }).map((_, pairIdx) => {
            const pageLeft = pairIdx * 2 + 1;
            const pageRight = pairIdx * 2 + 2;
            const isVisible = visiblePages.has(pageLeft) || (pageRight <= totalPages && visiblePages.has(pageRight));

            return (
              <div
                key={`pair_${pairIdx}`}
                className="flex flex-row items-center justify-center gap-4 flex-wrap"
                data-page-number={pageLeft}
              >
                <div data-page-number={pageLeft}>
                  <PageCanvas
                    pdfDoc={pdfDoc}
                    pageNumber={pageLeft}
                    zoomScale={zoomScale * 0.85} // slightly smaller for dual view
                    cropSettings={cropSettings}
                    readingTheme={readingTheme}
                    isVisibleInViewport={isVisible}
                    onPageRendered={handlePageRendered}
                    onPageUnmounted={handlePageUnmounted}
                    isCropEditMode={isCropEditMode && currentPage === pageLeft}
                    onCropChange={onCropChange}
                    renderDpr={renderDpr}
                    onEffectiveZoomChange={pageLeft === currentPage ? onEffectiveZoomChange : undefined}
                  />
                </div>
                {pageRight <= totalPages && (
                  <div data-page-number={pageRight}>
                    <PageCanvas
                      pdfDoc={pdfDoc}
                      pageNumber={pageRight}
                      zoomScale={zoomScale * 0.85}
                      cropSettings={cropSettings}
                      readingTheme={readingTheme}
                      isVisibleInViewport={isVisible}
                      onPageRendered={handlePageRendered}
                      onPageUnmounted={handlePageUnmounted}
                      isCropEditMode={isCropEditMode && currentPage === pageRight}
                      onCropChange={onCropChange}
                      renderDpr={renderDpr}
                      onEffectiveZoomChange={pageRight === currentPage ? onEffectiveZoomChange : undefined}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        // Continuous Virtual Scroll View
        <div className="flex flex-col items-center gap-6 w-full">
          {pagesToRender.map((pageNum) => {
            const isVisible = visiblePages.has(pageNum);
            return (
              <div
                key={pageNum}
                data-page-number={pageNum}
                className="flex justify-center w-full"
              >
                <PageCanvas
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  zoomScale={zoomScale}
                  cropSettings={cropSettings}
                  readingTheme={readingTheme}
                  isVisibleInViewport={isVisible}
                  onPageRendered={handlePageRendered}
                  onPageUnmounted={handlePageUnmounted}
                  isCropEditMode={isCropEditMode && currentPage === pageNum}
                  onCropChange={onCropChange}
                  fitMode="width"
                  fitContainerWidth={Math.max(100, containerSize.width - 32)} // px-4 padding = 32px
                  renderDpr={renderDpr}
                  onEffectiveZoomChange={pageNum === currentPage ? onEffectiveZoomChange : undefined}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
