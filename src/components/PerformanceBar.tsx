import React from 'react';
import { CropSettings, PerformanceStats, ReadingTheme, ViewMode } from '../types';
import { Cpu, Zap, Crop, BookOpen, Command } from 'lucide-react';

interface PerformanceBarProps {
  currentPage: number;
  totalPages: number;
  zoomScale: number;
  cropSettings: CropSettings;
  viewMode: ViewMode;
  perfStats: PerformanceStats;
}

export const PerformanceBar: React.FC<PerformanceBarProps> = ({
  currentPage,
  totalPages,
  zoomScale,
  cropSettings,
  viewMode,
  perfStats,
}) => {
  return (
    <footer className="h-7 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 px-4 flex items-center justify-between text-[10px] font-mono text-gray-500 dark:text-gray-400 select-none z-20 uppercase tracking-wider shrink-0">
      {/* Left: Reading Stats */}
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1.5 font-bold text-gray-900 dark:text-gray-100">
          <BookOpen className="w-3 h-3 text-black dark:text-white" />
          第 {currentPage} / {totalPages} 页 ({Math.round(((currentPage || 1) / (totalPages || 1)) * 100)}%)
        </span>

        <span className="hidden sm:inline text-gray-300 dark:text-gray-700">|</span>

        {/* View Mode Badge */}
        <span className="hidden sm:inline font-semibold">
          模式: {viewMode === 'continuous' ? '连续滚动' : viewMode === 'single' ? '单页' : '双页'}
        </span>
      </div>

      {/* Center: Crop Status */}
      <div className="hidden md:flex items-center gap-1.5">
        <Crop className="w-3 h-3 text-black dark:text-white" />
        {cropSettings.enabled ? (
          <span className="text-black dark:text-white font-bold">
            已切边 [上:{cropSettings.top}% 下:{cropSettings.bottom}% 左:{cropSettings.left}% 右:{cropSettings.right}%]
          </span>
        ) : (
          <span className="text-gray-400">原始未切边</span>
        )}
      </div>

      {/* Right: Memory & GPU Stats */}
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1 text-gray-700 dark:text-gray-300 font-semibold">
          <Zap className="w-3 h-3 text-emerald-500" />
          显存: ~{perfStats.estimatedVramMb || 0}MB
        </span>
        <span className="text-gray-300 dark:text-gray-700">|</span>
        <span className="flex items-center gap-1 font-semibold">
          <Cpu className="w-3 h-3 text-gray-500" />
          活跃 DOM: {perfStats.activeCanvases || 1} • 已回收: {perfStats.recycledCanvases || 0}
        </span>
      </div>
    </footer>
  );
};
