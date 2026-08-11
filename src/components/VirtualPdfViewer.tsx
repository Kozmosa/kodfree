import React, { useRef, useEffect, useLayoutEffect, useState, useCallback } from 'react';
import { PDFDocumentProxy } from 'pdfjs-dist';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { CropSettings, ReadingTheme, ViewMode, PerformanceStats, RenderQualityMode } from '../types';
import { PageCanvas } from './PageCanvas';

type RenderSlotRelease = () => void;

class PageRenderQueue {
  private active = 0;
  private limit = 2;
  private waiting: Array<{
    priority: number;
    signal: AbortSignal;
    resolve: (release: RenderSlotRelease | null) => void;
    abort: () => void;
  }> = [];

  setLimit(limit: number) {
    this.limit = Math.max(1, limit);
    this.pump();
  }

  acquire(priority: number, signal: AbortSignal): Promise<RenderSlotRelease | null> {
    if (signal.aborted) return Promise.resolve(null);
    return new Promise((resolve) => {
      const item = {
        priority,
        signal,
        resolve,
        abort: () => {
          this.waiting = this.waiting.filter((candidate) => candidate !== item);
          resolve(null);
        },
      };
      signal.addEventListener('abort', item.abort, { once: true });
      this.waiting.push(item);
      this.waiting.sort((a, b) => b.priority - a.priority);
      this.pump();
    });
  }

  private pump() {
    while (this.active < this.limit && this.waiting.length > 0) {
      const item = this.waiting.shift()!;
      item.signal.removeEventListener('abort', item.abort);
      if (item.signal.aborted) {
        item.resolve(null);
        continue;
      }
      this.active += 1;
      let released = false;
      item.resolve(() => {
        if (released) return;
        released = true;
        this.active -= 1;
        this.pump();
      });
    }
  }
}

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
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({ width: 800, height: 600 });
  const activeCanvasesCountRef = useRef(0);
  const recycledCanvasesCountRef = useRef(0);
  const renderedPagesSetRef = useRef<Set<number>>(new Set());
  const lastWheelTimeRef = useRef<number>(0);
  const canvasMemoryRef = useRef<Map<number, { memoryMb: number; dpr: number }>>(new Map());
  const renderQueueRef = useRef(new PageRenderQueue());
  const [renderDpr, setRenderDpr] = useState(2.5);
  const [committedZoomScale, setCommittedZoomScale] = useState(zoomScale);
  const [isZoomPreview, setIsZoomPreview] = useState(false);
  const [isScrolling, setIsScrolling] = useState(false);
  const scrollEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  useEffect(() => {
    if (zoomScale === committedZoomScale) {
      setIsZoomPreview(false);
      return;
    }
    setIsZoomPreview(true);
    const timer = setTimeout(() => {
      setCommittedZoomScale(zoomScale);
      setIsZoomPreview(false);
    }, 220);
    return () => clearTimeout(timer);
  }, [committedZoomScale, zoomScale]);

  useEffect(() => {
    renderQueueRef.current.setLimit(isScrolling || isZoomPreview ? 1 : 2);
  }, [isScrolling, isZoomPreview]);

  useEffect(() => () => {
    if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
  }, []);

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
  const previousViewModeRef = useRef(viewMode);
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;

  const virtualRowCount = viewMode === 'dual' ? Math.ceil(totalPages / 2) : totalPages;
  const rowVirtualizer = useVirtualizer({
    count: virtualRowCount,
    getScrollElement: () => containerRef.current,
    estimateSize: () => {
      if (viewMode === 'dual') {
        return Math.max(560, 800 * committedZoomScale * 0.85);
      }
      const availableWidth = Math.max(100, containerSize.width - 40);
      return availableWidth * (4 / 3) * (committedZoomScale / 1.15);
    },
    overscan: viewMode === 'dual' || isScrolling ? 1 : 2,
    gap: viewMode === 'dual' ? 32 : 24,
  });

  const updateCurrentPageFromVirtualRows = useCallback(() => {
    const container = containerRef.current;
    if (!container || viewMode === 'single') return;

    const scrollHeight = container.scrollHeight - container.clientHeight;
    if (scrollHeight > 0 && onScrollRatioChange) {
      onScrollRatioChange(container.scrollTop / scrollHeight);
    }

    const viewportCenter = container.scrollTop + container.clientHeight / 2;
    const virtualRows = rowVirtualizer.getVirtualItems();
    let closestRow = virtualRows[0];
    let minDistance = Infinity;

    virtualRows.forEach((row) => {
      const distance = Math.abs(row.start + row.size / 2 - viewportCenter);
      if (distance < minDistance) {
        closestRow = row;
        minDistance = distance;
      }
    });

    if (!closestRow) return;
    const closestPage = viewMode === 'dual' ? closestRow.index * 2 + 1 : closestRow.index + 1;
    if (!isProgrammaticScrollRef.current && closestPage !== currentPageRef.current) {
      isScrollUpdatingRef.current = true;
      onPageChange(closestPage);
    }
  }, [onPageChange, onScrollRatioChange, rowVirtualizer, viewMode]);

  // Scroll event listener with requestAnimationFrame throttling
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let rafId: number;
    const handleScroll = () => {
      setIsScrolling(true);
      if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
      scrollEndTimerRef.current = setTimeout(() => setIsScrolling(false), 320);
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateCurrentPageFromVirtualRows);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    updateCurrentPageFromVirtualRows();

    return () => {
      container.removeEventListener('scroll', handleScroll);
      cancelAnimationFrame(rafId);
    };
  }, [updateCurrentPageFromVirtualRows]);

  const requestRenderSlot = useCallback((pageNumber: number, signal: AbortSignal) => {
    const priority = 1000 - Math.abs(pageNumber - currentPageRef.current);
    return renderQueueRef.current.acquire(priority, signal);
  }, []);

  const previewScale = committedZoomScale > 0 ? zoomScale / committedZoomScale : 1;

  // Handle page jump explicitly
  const scrollToPage = useCallback((pageNum: number) => {
    if (viewMode === 'single') return;
    const targetIndex = viewMode === 'dual' ? Math.floor((pageNum - 1) / 2) : pageNum - 1;
    isProgrammaticScrollRef.current = true;
    rowVirtualizer.scrollToIndex(targetIndex, {
      align: pageNum === 1 ? 'start' : 'center',
      behavior: 'auto',
    });
    requestAnimationFrame(() => {
      isProgrammaticScrollRef.current = false;
    });
  }, [rowVirtualizer, viewMode]);

  // When currentPage changes externally (e.g. from thumbnail or jump input)
  useLayoutEffect(() => {
    const viewModeChanged = previousViewModeRef.current !== viewMode;
    previousViewModeRef.current = viewMode;

    if (viewMode === 'single') return;

    if (viewModeChanged) {
      isProgrammaticScrollRef.current = true;
      if (containerRef.current) containerRef.current.scrollTop = 0;
      rowVirtualizer.measure();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => scrollToPage(currentPage));
      });
      return;
    }

    if (isScrollUpdatingRef.current) {
      isScrollUpdatingRef.current = false;
    } else {
      scrollToPage(currentPage);
    }
  }, [currentPage, rowVirtualizer, scrollToPage, viewMode]);

  // Performance callbacks
  const updateRenderBudget = useCallback((entries: Map<number, { memoryMb: number; dpr: number }>) => {
    const baseMemoryMb = Array.from(entries.values()).reduce(
      (total, entry) => total + entry.memoryMb / (entry.dpr * entry.dpr),
      0
    );
    const eligibleDprs = [1.5, 2, 2.5].filter(
      (dpr) => dpr <= maxQualityDpr && baseMemoryMb * dpr * dpr <= 100
    );
    const nextDpr = eligibleDprs.at(-1) ?? 1.5;
    setRenderDpr((current) => (current === nextDpr ? current : nextDpr));
  }, [maxQualityDpr]);

  const handlePageRendered = useCallback((pageNum: number, renderTimeMs: number, memoryMb: number, dpr: number) => {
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
  }, [onStatsUpdate, updateRenderBudget, viewMode]);

  const handlePageUnmounted = useCallback((pageNum: number) => {
    if (!canvasMemoryRef.current.has(pageNum)) return;
    recycledCanvasesCountRef.current += 1;
    canvasMemoryRef.current.delete(pageNum);
    const totalMemoryMb = getTotalCanvasMemory(canvasMemoryRef.current);
    onStatsUpdate({
      recycledCanvases: recycledCanvasesCountRef.current,
      activeCanvases: canvasMemoryRef.current.size,
      estimatedVramMb: Math.round(totalMemoryMb),
    });
    updateRenderBudget(canvasMemoryRef.current);
  }, [onStatsUpdate, updateRenderBudget]);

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
        viewMode === 'single' ? 'overflow-hidden flex items-center justify-center p-0' : 'overflow-y-auto overflow-x-auto flex flex-col items-center py-6 px-4 custom-scrollbar'
      } transition-colors duration-200 ${getContainerBg()}`}
    >
      {viewMode === 'single' ? (
        // Single Page View (Auto Fit Page & Discrete Turn)
        <div className="relative w-full h-full flex flex-col items-center justify-center" data-page-number={currentPage}>
          <PageCanvas
            pdfDoc={pdfDoc}
            pageNumber={currentPage}
            zoomScale={committedZoomScale}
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
            requestRenderSlot={requestRenderSlot}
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
        <div
          className="relative w-full max-w-7xl shrink-0"
          data-virtual-count={virtualRowCount}
          data-virtual-total-size={rowVirtualizer.getTotalSize()}
          style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const pairIdx = virtualRow.index;
            const pageLeft = pairIdx * 2 + 1;
            const pageRight = pairIdx * 2 + 2;

            return (
              <div
                key={`pair_${pairIdx}`}
                ref={rowVirtualizer.measureElement}
                data-index={virtualRow.index}
                className="absolute left-0 top-0 w-full"
                style={{ transform: `translateY(${virtualRow.start}px)` }}
                data-page-number={pageLeft}
              >
                <div
                  className="flex w-full flex-row items-center justify-center gap-4 flex-wrap"
                  style={{ transform: `scale(${previewScale})`, transformOrigin: 'top center' }}
                >
                <div data-page-number={pageLeft}>
                  <PageCanvas
                    pdfDoc={pdfDoc}
                    pageNumber={pageLeft}
                    zoomScale={committedZoomScale * 0.85} // slightly smaller for dual view
                    cropSettings={cropSettings}
                    readingTheme={readingTheme}
                    isVisibleInViewport={true}
                    onPageRendered={handlePageRendered}
                    onPageUnmounted={handlePageUnmounted}
                    isCropEditMode={isCropEditMode && currentPage === pageLeft}
                    onCropChange={onCropChange}
                    renderDpr={renderDpr}
                    requestRenderSlot={requestRenderSlot}
                    onEffectiveZoomChange={pageLeft === currentPage ? onEffectiveZoomChange : undefined}
                  />
                </div>
                {pageRight <= totalPages && (
                  <div data-page-number={pageRight}>
                    <PageCanvas
                      pdfDoc={pdfDoc}
                      pageNumber={pageRight}
                      zoomScale={committedZoomScale * 0.85}
                      cropSettings={cropSettings}
                      readingTheme={readingTheme}
                      isVisibleInViewport={true}
                      onPageRendered={handlePageRendered}
                      onPageUnmounted={handlePageUnmounted}
                      isCropEditMode={isCropEditMode && currentPage === pageRight}
                      onCropChange={onCropChange}
                      renderDpr={renderDpr}
                      requestRenderSlot={requestRenderSlot}
                      onEffectiveZoomChange={pageRight === currentPage ? onEffectiveZoomChange : undefined}
                    />
                  </div>
                )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        // Continuous Virtual Scroll View
        <div
          className="relative w-full shrink-0"
          data-virtual-count={virtualRowCount}
          data-virtual-total-size={rowVirtualizer.getTotalSize()}
          style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const pageNum = virtualRow.index + 1;
            return (
              <div
                key={pageNum}
                ref={rowVirtualizer.measureElement}
                data-index={virtualRow.index}
                data-page-number={pageNum}
                className="absolute left-0 top-0 flex w-full justify-center"
                style={{ transform: `translateY(${virtualRow.start}px)` }}
              >
                <div style={{ transform: `scale(${previewScale})`, transformOrigin: 'top center' }}>
                <PageCanvas
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  zoomScale={committedZoomScale}
                  cropSettings={cropSettings}
                  readingTheme={readingTheme}
                  isVisibleInViewport={true}
                  onPageRendered={handlePageRendered}
                  onPageUnmounted={handlePageUnmounted}
                  isCropEditMode={isCropEditMode && currentPage === pageNum}
                  onCropChange={onCropChange}
                  fitMode="width"
                  fitContainerWidth={Math.max(100, containerSize.width - 32)} // px-4 padding = 32px
                  renderDpr={renderDpr}
                  requestRenderSlot={requestRenderSlot}
                  onEffectiveZoomChange={pageNum === currentPage ? onEffectiveZoomChange : undefined}
                />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
