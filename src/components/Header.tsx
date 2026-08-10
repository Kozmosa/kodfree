import React, { useState, useEffect } from 'react';
import {
  FileUp,
  Crop,
  ZoomIn,
  ZoomOut,
  Maximize2,
  BookOpen,
  Eye,
  Sliders,
  PanelLeft,
  Sun,
  Moon,
  Sparkles,
  RotateCcw,
  Layers,
  Zap,
  Bookmark,
  Check,
  Compass,
} from 'lucide-react';
import { CropSettings, ReadingTheme, ViewMode, SampleDoc } from '../types';

interface HeaderProps {
  docName: string;
  currentPage: number;
  totalPages: number;
  zoomScale: number;
  cropSettings: CropSettings;
  readingTheme: ReadingTheme;
  viewMode: ViewMode;
  isCropEditMode: boolean;
  isSidebarOpen: boolean;
  isAutoCropLoading: boolean;
  isZenMode?: boolean;
  onPageJump: (page: number) => void;
  onZoomChange: (scale: number) => void;
  onCropToggle: () => void;
  onCropEditToggle: () => void;
  onAutoCropTrigger: () => void;
  onThemeChange: (theme: ReadingTheme) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onToggleSidebar: () => void;
  onFileSelect: (file: File) => void;
  onSampleSelect?: (sample: SampleDoc) => void;
  onUrlLoad?: (url: string) => void;
  onResetCrop: () => void;
  onToggleZenMode?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  docName,
  currentPage,
  totalPages,
  zoomScale,
  cropSettings,
  readingTheme,
  viewMode,
  isCropEditMode,
  isSidebarOpen,
  isAutoCropLoading,
  isZenMode = false,
  onPageJump,
  onZoomChange,
  onCropToggle,
  onCropEditToggle,
  onAutoCropTrigger,
  onThemeChange,
  onViewModeChange,
  onToggleSidebar,
  onFileSelect,
  onResetCrop,
  onToggleZenMode,
}) => {
  const [pageInput, setPageInput] = useState(currentPage.toString());

  useEffect(() => {
    setPageInput(currentPage.toString());
  }, [currentPage]);

  const handlePageInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseInt(pageInput, 10);
    if (!isNaN(p) && p >= 1 && p <= totalPages) {
      onPageJump(p);
    } else {
      setPageInput(currentPage.toString());
    }
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between px-4 py-2.5 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 text-gray-900 dark:text-gray-100 shrink-0">
      {/* Left Section: Sidebar Toggle, PaperFocus Brand & File Upload */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleSidebar}
          className={`p-2 rounded-sm transition-colors ${
            isSidebarOpen
              ? 'bg-black text-white dark:bg-white dark:text-black'
              : 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700'
          }`}
          title="切换侧边栏"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        {/* PaperFocus Brand Title */}
        <div className="hidden sm:flex flex-col max-w-[200px] md:max-w-[240px]">
          <span className="text-xs font-bold tracking-tight uppercase truncate text-gray-900 dark:text-gray-100" title={docName}>
            {docName || 'PAPERFOCUS PDF'}
          </span>
        </div>

        <div className="h-4 w-[1px] bg-gray-200 dark:bg-gray-800 mx-1 hidden sm:block" />

        {/* Memory/VRAM Pill Indicator */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1 bg-gray-50 dark:bg-gray-800/80 rounded-full border border-gray-200 dark:border-gray-700">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-[10px] font-mono text-gray-500 dark:text-gray-400 uppercase tracking-widest">
            GPU 渲染流正常
          </span>
        </div>

        {/* Open PDF Primary Black Button */}
        <label
          title="打开 PDF"
          className="p-2 rounded-sm bg-black text-white hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-200 cursor-pointer transition-colors shadow-xs flex items-center justify-center shrink-0"
        >
          <FileUp className="w-4 h-4" />
          <input
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) {
                onFileSelect(e.target.files[0]);
              }
            }}
          />
        </label>

        {/* Zen Mode Button */}
        <button
          onClick={onToggleZenMode}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm border transition-all ${
            isZenMode
              ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-xs font-bold'
              : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:bg-gray-50 text-gray-700 dark:text-gray-200'
          }`}
          title="禅模式：沉浸式全屏阅读，鼠标移至顶底边缘时自动悬浮唤出工具栏"
        >
          <Sparkles className={`w-3.5 h-3.5 ${isZenMode ? 'text-amber-400 dark:text-amber-600' : 'text-amber-500'}`} />
          <span className="hidden sm:inline uppercase text-[11px] tracking-wider font-bold">
            {isZenMode ? '退出禅模式' : '禅模式'}
          </span>
        </button>
      </div>

      {/* Middle Section: Page Navigation */}
      <div className="flex items-center gap-2">
        <form onSubmit={handlePageInputSubmit} className="flex items-center gap-1.5 font-mono text-xs">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageJump(Math.max(1, currentPage - 1))}
            className="p-1 rounded-sm hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 disabled:opacity-20"
            title="上一页"
          >
            ‹
          </button>
          <div className="flex items-center gap-1.5 bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-sm border border-gray-200 dark:border-gray-700">
            <span className="text-gray-400 text-[10px] uppercase font-bold">页码</span>
            <input
              type="text"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onFocus={(e) => e.target.select()}
              className="w-8 text-center bg-transparent font-bold text-gray-900 dark:text-gray-100 focus:outline-hidden"
            />
            <span className="text-gray-400">/ {totalPages || 1}</span>
          </div>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageJump(Math.min(totalPages, currentPage + 1))}
            className="p-1 rounded-sm hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 disabled:opacity-20"
            title="下一页"
          >
            ›
          </button>
        </form>

        <div className="h-4 w-[1px] bg-gray-200 dark:bg-gray-800 mx-1 hidden sm:block" />

        {/* View Mode Switcher */}
        <div className="flex items-center bg-gray-100 dark:bg-gray-800/80 p-0.5 rounded-sm text-xs font-medium">
          <button
            onClick={() => onViewModeChange('continuous')}
            className={`px-2.5 py-1 rounded-xs uppercase tracking-wider text-[10px] font-bold transition-colors ${
              viewMode === 'continuous'
                ? 'bg-black text-white dark:bg-white dark:text-black shadow-2xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
            }`}
          >
            连续
          </button>
          <button
            onClick={() => onViewModeChange('single')}
            className={`px-2.5 py-1 rounded-xs uppercase tracking-wider text-[10px] font-bold transition-colors ${
              viewMode === 'single'
                ? 'bg-black text-white dark:bg-white dark:text-black shadow-2xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
            }`}
          >
            单页
          </button>
          <button
            onClick={() => onViewModeChange('dual')}
            className={`px-2.5 py-1 rounded-xs uppercase tracking-wider text-[10px] font-bold transition-colors ${
              viewMode === 'dual'
                ? 'bg-black text-white dark:bg-white dark:text-black shadow-2xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
            }`}
          >
            双页
          </button>
        </div>
      </div>

      {/* Right Section: Visual Cropping Controls, Themes, Zoom */}
      <div className="flex items-center gap-2">
        {/* Auto Crop Trigger */}
        <button
          onClick={onAutoCropTrigger}
          disabled={isAutoCropLoading}
          className={`p-1.5 rounded-sm border transition-colors flex items-center justify-center ${
            cropSettings.auto
              ? 'bg-emerald-500 text-white border-emerald-600'
              : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-50'
          }`}
          title="智能切边"
        >
          <Sparkles className={`w-3.5 h-3.5 ${isAutoCropLoading ? 'animate-spin' : ''}`} />
        </button>

        {/* Visual Crop Toggle */}
        <button
          onClick={onCropToggle}
          className={`p-1.5 rounded-sm border transition-colors flex items-center justify-center ${
            cropSettings.enabled
              ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white'
              : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50'
          }`}
          title={cropSettings.enabled ? '手控切边（已开启）' : '手控切边'}
        >
          <Crop className="w-3.5 h-3.5" />
        </button>

        {/* Drag Handles Toggle */}
        {cropSettings.enabled && (
          <button
            onClick={onCropEditToggle}
            className={`p-1.5 rounded-sm border text-xs transition-colors ${
              isCropEditMode
                ? 'bg-amber-500 text-white border-amber-600'
                : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200'
            }`}
            title="开启/关闭鼠标拖拽调整切边框"
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>
        )}

        <div className="h-4 w-[1px] bg-gray-200 dark:bg-gray-800 mx-1 hidden sm:block" />

        {/* Zoom Controls */}
        <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-sm p-0.5 text-xs font-mono border border-gray-200 dark:border-gray-700">
          <button
            onClick={() => onZoomChange(Math.max(0.5, zoomScale - 0.15))}
            className="px-2 py-1 text-gray-600 dark:text-gray-300 hover:text-black font-bold"
            title="缩小"
          >
            -
          </button>
          <span className="w-11 text-center text-[11px] font-bold text-gray-900 dark:text-gray-100">
            {Math.round(zoomScale * 100)}%
          </span>
          <button
            onClick={() => onZoomChange(Math.min(3.0, zoomScale + 0.15))}
            className="px-2 py-1 text-gray-600 dark:text-gray-300 hover:text-black font-bold"
            title="放大"
          >
            +
          </button>
        </div>

        {/* Themes Switcher */}
        <div className="hidden md:flex items-center gap-1 bg-gray-100 dark:bg-gray-800 p-0.5 rounded-sm border border-gray-200 dark:border-gray-700">
          <button
            onClick={() => onThemeChange('light')}
            className={`p-1 rounded-xs transition-colors ${
              readingTheme === 'light' ? 'bg-white text-black shadow-2xs font-bold' : 'text-gray-400 hover:text-gray-700'
            }`}
            title="日间模式"
          >
            <Sun className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onThemeChange('invert')}
            className={`p-1 rounded-xs transition-colors ${
              readingTheme === 'invert' ? 'bg-black text-white shadow-2xs font-bold' : 'text-gray-400 hover:text-gray-700'
            }`}
            title="反色模式"
          >
            <Moon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
