import React, { useState, useEffect, useCallback, useRef } from 'react';
import { PDFDocumentProxy } from 'pdfjs-dist';
import {
  CropSettings,
  ReadingProgress,
  ReadingTheme,
  ViewMode,
  PerformanceStats,
  SampleDoc,
  RenderQualityMode,
} from './types';
import { loadPdfDocument } from './utils/pdfWorker';
import {
  saveReadingProgress,
  getReadingProgress,
  defaultCropSettings,
  generateDocId,
} from './utils/storage';
import { detectPageAutoCrop } from './utils/autoCrop';
import { SAMPLE_DOCS } from './utils/samplePdfs';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { VirtualPdfViewer } from './components/VirtualPdfViewer';
import { PerformanceBar } from './components/PerformanceBar';
import { FileUp, Sparkles, AlertCircle, BookOpen, Layers, ShieldCheck } from 'lucide-react';

export default function App() {
  // Document State
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [docName, setDocName] = useState<string>('');
  const [docId, setDocId] = useState<string>('');
  const [totalPages, setTotalPages] = useState<number>(1);
  const [fileSize, setFileSize] = useState<number | undefined>(undefined);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Reading Preferences
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoomScale, setZoomScale] = useState<number>(1.15);
  const [effectiveZoomScale, setEffectiveZoomScale] = useState<number>(1.15);
  const [cropSettings, setCropSettings] = useState<CropSettings>(defaultCropSettings);
  const [readingTheme, setReadingTheme] = useState<ReadingTheme>('light');
  const [viewMode, setViewMode] = useState<ViewMode>('continuous');
  const [isCropEditMode, setIsCropEditMode] = useState<boolean>(false);
  // Sidebar is closed by default so the reading viewport gets maximum width
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isAutoCropLoading, setIsAutoCropLoading] = useState<boolean>(false);
  const [renderQuality, setRenderQuality] = useState<RenderQualityMode>(() => {
    const saved =
      localStorage.getItem('kodfree-render-quality') ??
      localStorage.getItem('paperfocus-render-quality');
    return saved === 'standard' || saved === 'clear' || saved === 'ultra' ? saved : 'auto';
  });

  useEffect(() => {
    localStorage.setItem('kodfree-render-quality', renderQuality);
    localStorage.removeItem('paperfocus-render-quality');
  }, [renderQuality]);

  // Zen Mode State
  const [isZenMode, setIsZenMode] = useState<boolean>(false);
  const [isTopHovered, setIsTopHovered] = useState<boolean>(false);
  const [isBottomHovered, setIsBottomHovered] = useState<boolean>(false);

  // Mouse hover detection in Zen Mode
  useEffect(() => {
    if (!isZenMode) return;
    const handleMouseMove = (e: MouseEvent) => {
      setIsTopHovered(e.clientY <= 60);
      setIsBottomHovered(e.clientY >= window.innerHeight - 50);
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [isZenMode]);

  // Performance Monitoring
  const [perfStats, setPerfStats] = useState<PerformanceStats>({
    activeCanvases: 1,
    recycledCanvases: 0,
    estimatedVramMb: 12,
    renderedPages: new Set(),
    avgRenderTimeMs: 40,
    dprUsed: 1.5,
  });

  // Drag & drop state
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);

  // Load PDF Document Handler
  const handleLoadPdf = useCallback(
    async (
      source: ArrayBuffer | Uint8Array | string,
      name: string,
      size?: number
    ) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const id = generateDocId(name, size);
        setDocName(name);
        setDocId(id);
        setFileSize(size);

        const loadedDoc = await loadPdfDocument(source);
        setPdfDoc(loadedDoc);
        setTotalPages(loadedDoc.numPages);

        // Attempt to restore saved reading progress & crop settings from IndexedDB
        const savedProgress = await getReadingProgress(id);
        if (savedProgress) {
          setCurrentPage(savedProgress.currentPage || 1);
          setCropSettings(savedProgress.cropSettings || defaultCropSettings);
          setZoomScale(savedProgress.zoomScale || 1.15);
          setViewMode(savedProgress.viewMode || 'continuous');
          setReadingTheme(savedProgress.readingTheme || 'light');
        } else {
          setCurrentPage(1);
          setCropSettings(defaultCropSettings);
        }

        setIsLoading(false);
      } catch (err: any) {
        console.error('Failed to load PDF document:', err);
        setLoadError(err?.message || 'Failed to parse or render PDF document.');
        setIsLoading(false);
      }
    },
    []
  );

  // Load default initial sample document on mount
  useEffect(() => {
    const defaultSample = SAMPLE_DOCS[0];
    handleLoadPdf(defaultSample.url, defaultSample.title);
  }, [handleLoadPdf]);

  // Save Progress Debounced whenever state changes
  useEffect(() => {
    if (!docId || !pdfDoc) return;

    const timeout = setTimeout(() => {
      saveReadingProgress({
        docId,
        docName,
        fileSize,
        totalPages,
        currentPage,
        scrollRatio: currentPage / totalPages,
        cropSettings,
        zoomScale,
        fitMode: 'custom',
        viewMode,
        readingTheme,
        lastReadAt: Date.now(),
        bookmarks: [],
      });
    }, 600);

    return () => clearTimeout(timeout);
  }, [
    docId,
    docName,
    fileSize,
    totalPages,
    currentPage,
    cropSettings,
    zoomScale,
    viewMode,
    readingTheme,
    pdfDoc,
  ]);

  // Handle Local File Upload
  const handleFileSelect = (file: File) => {
    const reader = new FileReader();
    setIsLoading(true);
    reader.onload = (e) => {
      if (e.target?.result) {
        handleLoadPdf(e.target.result as ArrayBuffer, file.name, file.size);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Handle Sample Document Select
  const handleSampleSelect = (sample: SampleDoc) => {
    handleLoadPdf(sample.url, sample.title);
  };

  // Handle URL Stream Load
  const handleUrlLoad = (url: string) => {
    const name = url.split('/').pop() || 'Remote PDF Document';
    handleLoadPdf(url, name);
  };

  // Trigger Automatic Margin Detection
  const handleAutoCropTrigger = async () => {
    if (!pdfDoc) return;
    setIsAutoCropLoading(true);
    try {
      const pageProxy = await pdfDoc.getPage(currentPage);
      const margins = await detectPageAutoCrop(pageProxy);
      setCropSettings((prev) => ({
        ...prev,
        enabled: true,
        auto: true,
        top: margins.top,
        bottom: margins.bottom,
        left: margins.left,
        right: margins.right,
      }));
    } catch (err) {
      console.warn('Auto crop error:', err);
    } finally {
      setIsAutoCropLoading(false);
    }
  };

  // Reset Crop Settings
  const handleResetCrop = () => {
    setCropSettings(defaultCropSettings);
    setIsCropEditMode(false);
  };

  // Crop Settings Partial Update
  const handleCropChange = (newCrop: Partial<CropSettings>) => {
    setCropSettings((prev) => ({
      ...prev,
      ...newCrop,
    }));
  };

  // Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore key events when typing inside inputs
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        setCurrentPage((prev) => Math.min(totalPages, prev + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        setCurrentPage((prev) => Math.max(1, prev - 1));
      } else if (e.key === 'c' || e.key === 'C') {
        setCropSettings((prev) => ({ ...prev, enabled: !prev.enabled }));
      } else if (e.key === '+' || e.key === '=') {
        setZoomScale((prev) => Math.min(3.0, prev + 0.15));
      } else if (e.key === '-') {
        setZoomScale((prev) => Math.max(0.5, prev - 0.15));
      } else if (e.key === '0') {
        setZoomScale(1.15);
      } else if (e.key === 's' || e.key === 'S') {
        setIsSidebarOpen((prev) => !prev);
      } else if (e.key === 'd' || e.key === 'D') {
        setViewMode((prev) => (prev === 'dual' ? 'continuous' : 'dual'));
      } else if (e.key === 'z' || e.key === 'Z') {
        setIsZenMode((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsZenMode(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [totalPages]);

  // Drag and Drop Events
  const handleDragOver = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    setIsDraggingOver(true);
  };

  const handleDragLeave = () => {
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex flex-col h-screen w-screen overflow-hidden ${
        readingTheme === 'dark' || readingTheme === 'invert' ? 'dark bg-slate-950' : 'bg-slate-100'
      }`}
    >
      {/* Top Navigation Header */}
      <div
        className={
          isZenMode
            ? `fixed top-0 left-0 right-0 z-50 transition-all duration-300 transform shadow-xl ${
                isTopHovered ? 'translate-y-0 opacity-100 pointer-events-auto' : '-translate-y-full opacity-0 pointer-events-none'
              }`
            : 'relative z-30'
        }
      >
        <Header
          docName={docName}
          currentPage={currentPage}
          totalPages={totalPages}
          zoomScale={zoomScale}
          effectiveZoomScale={effectiveZoomScale}
          cropSettings={cropSettings}
          readingTheme={readingTheme}
          viewMode={viewMode}
          isCropEditMode={isCropEditMode}
          isSidebarOpen={isSidebarOpen}
          isAutoCropLoading={isAutoCropLoading}
          isZenMode={isZenMode}
          onPageJump={setCurrentPage}
          onZoomChange={setZoomScale}
          onCropToggle={() => setCropSettings((prev) => ({ ...prev, enabled: !prev.enabled }))}
          onCropEditToggle={() => setIsCropEditMode(!isCropEditMode)}
          onAutoCropTrigger={handleAutoCropTrigger}
          onThemeChange={setReadingTheme}
          onViewModeChange={setViewMode}
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          onFileSelect={handleFileSelect}
          onSampleSelect={handleSampleSelect}
          onUrlLoad={handleUrlLoad}
          onResetCrop={handleResetCrop}
          onToggleZenMode={() => setIsZenMode(!isZenMode)}
        />
      </div>

      {/* Main Workspace with Sidebar & Canvas Area */}
      <div className="flex flex-1 overflow-hidden relative h-full w-full">
        <Sidebar
          isOpen={isSidebarOpen}
          pdfDoc={pdfDoc}
          totalPages={totalPages}
          currentPage={currentPage}
          cropSettings={cropSettings}
          perfStats={perfStats}
          renderQuality={renderQuality}
          currentDocId={docId}
          isAutoCropLoading={isAutoCropLoading}
          onPageSelect={setCurrentPage}
          onCropChange={handleCropChange}
          onAutoCropTrigger={handleAutoCropTrigger}
          onResetCrop={handleResetCrop}
          onRenderQualityChange={setRenderQuality}
          onSampleSelect={handleSampleSelect}
          onUrlLoad={handleUrlLoad}
        />

        {/* Viewport Render Area */}
        <main className="flex-1 flex flex-col relative h-full overflow-hidden">
          {isLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-gray-100 dark:bg-gray-950">
              <div className="w-10 h-10 border-2 border-black dark:border-white border-t-transparent rounded-full animate-spin mb-4" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-gray-900 dark:text-gray-100">
                正在流式解析文档...
              </h3>
              <p className="text-xs text-gray-400 mt-1 max-w-xs font-mono">
                基于 PDF.js 引擎按需解析与加载页面
              </p>
            </div>
          ) : loadError ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-gray-100 dark:bg-gray-950">
              <AlertCircle className="w-10 h-10 text-rose-500 mb-3" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-gray-900 dark:text-gray-100">
                无法载入 PDF 文档
              </h3>
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-2 max-w-md font-mono bg-rose-50 dark:bg-rose-950/50 p-3 rounded-sm border border-rose-200 dark:border-rose-900">
                {loadError}
              </p>
              <button
                onClick={() => handleSampleSelect(SAMPLE_DOCS[0])}
                className="mt-4 px-4 py-2 bg-black dark:bg-white dark:text-black text-white rounded-sm text-xs font-bold uppercase tracking-wider"
              >
                加载默认示例文档
              </button>
            </div>
          ) : pdfDoc ? (
            <VirtualPdfViewer
              pdfDoc={pdfDoc}
              totalPages={totalPages}
              currentPage={currentPage}
              zoomScale={zoomScale}
              cropSettings={cropSettings}
              readingTheme={readingTheme}
              viewMode={viewMode}
              isCropEditMode={isCropEditMode}
              renderQuality={renderQuality}
              onPageChange={setCurrentPage}
              onCropChange={handleCropChange}
              onStatsUpdate={(newStats) => setPerfStats((prev) => ({ ...prev, ...newStats }))}
              onEffectiveZoomChange={setEffectiveZoomScale}
            />
          ) : null}

          {/* Drag & Drop Overlay */}
          {isDraggingOver && (
            <div className="absolute inset-0 bg-black/90 backdrop-blur-2xs flex flex-col items-center justify-center text-white z-50">
              <FileUp className="w-12 h-12 mb-2 animate-bounce" />
              <h2 className="text-sm font-bold uppercase tracking-widest">释放鼠标上传 PDF 文档</h2>
              <p className="text-xs text-gray-400 mt-1 font-mono">
                自动去除白边，支持大文档流式快速预览
              </p>
            </div>
          )}
        </main>
      </div>

      {/* Footer Performance Status Bar */}
      <div
        className={
          isZenMode
            ? `fixed bottom-0 left-0 right-0 z-50 transition-all duration-300 transform shadow-xl ${
                isBottomHovered ? 'translate-y-0 opacity-100 pointer-events-auto' : 'translate-y-full opacity-0 pointer-events-none'
              }`
            : 'relative z-20'
        }
      >
        <PerformanceBar
          currentPage={currentPage}
          totalPages={totalPages}
          zoomScale={zoomScale}
          cropSettings={cropSettings}
          viewMode={viewMode}
          perfStats={perfStats}
        />
      </div>
    </div>
  );
}
