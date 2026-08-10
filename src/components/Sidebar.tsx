import React, { useState, useEffect, useRef } from 'react';
import { PDFDocumentProxy } from 'pdfjs-dist';
import {
  CropSettings,
  ReadingProgress,
  PerformanceStats,
  SampleDoc,
  RenderQualityMode,
} from '../types';
import {
  Crop,
  Sliders,
  Sparkles,
  RotateCcw,
  BookOpen,
  Cpu,
  History,
  Bookmark,
  ChevronRight,
  Layers,
  Zap,
  Trash2,
  FileText,
  Globe,
} from 'lucide-react';
import { getAllProgressHistory, clearProgress } from '../utils/storage';
import { SAMPLE_DOCS } from '../utils/samplePdfs';

interface SidebarProps {
  isOpen: boolean;
  pdfDoc: PDFDocumentProxy | null;
  totalPages: number;
  currentPage: number;
  cropSettings: CropSettings;
  perfStats: PerformanceStats;
  renderQuality: RenderQualityMode;
  currentDocId: string;
  isAutoCropLoading: boolean;
  onPageSelect: (page: number) => void;
  onCropChange: (newCrop: Partial<CropSettings>) => void;
  onAutoCropTrigger: () => void;
  onResetCrop: () => void;
  onRenderQualityChange: (quality: RenderQualityMode) => void;
  onLoadSavedDoc?: (docId: string) => void;
  onSampleSelect?: (sample: SampleDoc) => void;
  onUrlLoad?: (url: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  pdfDoc,
  totalPages,
  currentPage,
  cropSettings,
  perfStats,
  renderQuality,
  currentDocId,
  isAutoCropLoading,
  onPageSelect,
  onCropChange,
  onAutoCropTrigger,
  onResetCrop,
  onRenderQualityChange,
  onLoadSavedDoc,
  onSampleSelect,
  onUrlLoad,
}) => {
  const [activeTab, setActiveTab] = useState<'crop' | 'samples' | 'thumbnails' | 'history' | 'perf'>('crop');
  const [historyList, setHistoryList] = useState<ReadingProgress[]>([]);
  const [inputUrl, setInputUrl] = useState('');

  useEffect(() => {
    if (activeTab === 'history') {
      getAllProgressHistory().then(setHistoryList);
    }
  }, [activeTab, currentDocId]);

  if (!isOpen) return null;

  return (
    <aside className="w-80 h-full min-h-0 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col z-20 text-gray-900 dark:text-gray-100 shrink-0">
      {/* Sidebar Navigation Tabs */}
      <div className="flex border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50 p-1 gap-1">
        <button
          onClick={() => setActiveTab('crop')}
          title="边距裁剪"
          className={`flex-1 py-2 px-1 rounded-xs font-bold flex items-center justify-center transition-colors ${
            activeTab === 'crop'
              ? 'bg-black text-white dark:bg-white dark:text-black shadow-2xs'
              : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          <Crop className="w-4 h-4" />
        </button>
        <button
          onClick={() => setActiveTab('samples')}
          title="示例文档"
          className={`flex-1 py-2 px-1 rounded-xs font-bold flex items-center justify-center transition-colors ${
            activeTab === 'samples'
              ? 'bg-black text-white dark:bg-white dark:text-black shadow-2xs'
              : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          <BookOpen className="w-4 h-4" />
        </button>
        <button
          onClick={() => setActiveTab('thumbnails')}
          title="页面缩略图"
          className={`flex-1 py-2 px-1 rounded-xs font-bold flex items-center justify-center transition-colors ${
            activeTab === 'thumbnails'
              ? 'bg-black text-white dark:bg-white dark:text-black shadow-2xs'
              : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>
        <button
          onClick={() => setActiveTab('history')}
          title="阅读历史"
          className={`flex-1 py-2 px-1 rounded-xs font-bold flex items-center justify-center transition-colors ${
            activeTab === 'history'
              ? 'bg-black text-white dark:bg-white dark:text-black shadow-2xs'
              : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          <History className="w-4 h-4" />
        </button>
        <button
          onClick={() => setActiveTab('perf')}
          title="内存监控"
          className={`flex-1 py-2 px-1 rounded-xs font-bold flex items-center justify-center transition-colors ${
            activeTab === 'perf'
              ? 'bg-black text-white dark:bg-white dark:text-black shadow-2xs'
              : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          <Cpu className="w-4 h-4" />
        </button>
      </div>

      {/* Tab Content Container */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 custom-scrollbar space-y-4">
        {activeTab === 'crop' && (
          <div className="space-y-4 text-xs">
            {/* Auto Crop Feature Block */}
            <div className="p-3.5 bg-gray-50 dark:bg-gray-800/60 rounded-sm border border-gray-200 dark:border-gray-700 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-gray-900 dark:text-gray-100 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                  智能白边识别
                </span>
                <span className="text-[10px] bg-black text-white dark:bg-white dark:text-black px-1.5 py-0.5 rounded-xs font-mono font-bold uppercase tracking-widest">
                  智能切边
                </span>
              </div>
              <p className="text-[11px] text-gray-600 dark:text-gray-400 leading-relaxed">
                扫描 Canvas 像素灰度矩阵，自动定位正文区域并快速切除四周冗余白边。
              </p>
              <button
                onClick={onAutoCropTrigger}
                disabled={isAutoCropLoading}
                className="w-full py-2 px-3 bg-black hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-200 text-white rounded-sm font-bold text-xs uppercase tracking-tight flex items-center justify-center gap-1.5 transition-colors shadow-xs"
              >
                <Sparkles className={`w-3.5 h-3.5 ${isAutoCropLoading ? 'animate-spin' : ''}`} />
                {isAutoCropLoading ? '正在分析像素...' : '一键去除冗余白边'}
              </button>
            </div>

            {/* Main Crop Toggle & Presets */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800 pb-2">
                <span className="font-bold uppercase tracking-wider text-[11px] text-gray-900 dark:text-gray-100">
                  启用视觉切边
                </span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cropSettings.enabled}
                    onChange={(e) => onCropChange({ enabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-gray-200 peer-focus:outline-hidden dark:bg-gray-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-black"></div>
                </label>
              </div>

              {/* Presets */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">
                  快捷裁剪预设
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onCropChange({ enabled: true, top: 5, bottom: 5, left: 5, right: 5 })}
                    className="p-2 border border-gray-200 dark:border-gray-700 rounded-sm hover:border-black dark:hover:border-white text-left transition-colors bg-white dark:bg-gray-800"
                  >
                    <div className="font-bold text-gray-900 dark:text-gray-100 text-xs">轻微修边</div>
                    <div className="text-[10px] text-gray-400 font-mono">四周 5%</div>
                  </button>
                  <button
                    onClick={() => onCropChange({ enabled: true, top: 12, bottom: 10, left: 8, right: 8 })}
                    className="p-2 border border-gray-200 dark:border-gray-700 rounded-sm hover:border-black dark:hover:border-white text-left transition-colors bg-white dark:bg-gray-800"
                  >
                    <div className="font-bold text-gray-900 dark:text-gray-100 text-xs">书籍扫描</div>
                    <div className="text-[10px] text-gray-400 font-mono">上下12/10% • 左右8%</div>
                  </button>
                  <button
                    onClick={() => onCropChange({ enabled: true, top: 18, bottom: 16, left: 14, right: 14 })}
                    className="p-2 border border-gray-200 dark:border-gray-700 rounded-sm hover:border-black dark:hover:border-white text-left transition-colors bg-white dark:bg-gray-800"
                  >
                    <div className="font-bold text-gray-900 dark:text-gray-100 text-xs">深度裁剪</div>
                    <div className="text-[10px] text-gray-400 font-mono">上下18/16% • 左右14%</div>
                  </button>
                  <button
                    onClick={onResetCrop}
                    className="p-2 border border-gray-200 dark:border-gray-700 rounded-sm hover:bg-gray-100 dark:hover:bg-gray-800 text-left transition-colors flex flex-col justify-center"
                  >
                    <div className="font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1 text-xs uppercase tracking-tight">
                      <RotateCcw className="w-3 h-3" /> 重置边距
                    </div>
                    <div className="text-[10px] text-gray-400 font-mono">0% 恢复原图</div>
                  </button>
                </div>
              </div>

              {/* Sliders for Top, Bottom, Left, Right */}
              <div className="space-y-3 pt-2 border-t border-gray-200 dark:border-gray-800">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">
                  微调边距数值
                </span>

                {/* Top Slider */}
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-gray-600 dark:text-gray-400 uppercase font-bold text-[10px]">上边距</span>
                    <span className="font-bold text-black dark:text-white">{cropSettings.top}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="40"
                    value={cropSettings.top}
                    onChange={(e) => onCropChange({ enabled: true, top: parseInt(e.target.value, 10) })}
                    className="w-full accent-black dark:accent-white cursor-pointer"
                  />
                </div>

                {/* Bottom Slider */}
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-gray-600 dark:text-gray-400 uppercase font-bold text-[10px]">下边距</span>
                    <span className="font-bold text-black dark:text-white">{cropSettings.bottom}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="40"
                    value={cropSettings.bottom}
                    onChange={(e) => onCropChange({ enabled: true, bottom: parseInt(e.target.value, 10) })}
                    className="w-full accent-black dark:accent-white cursor-pointer"
                  />
                </div>

                {/* Left Slider */}
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-gray-600 dark:text-gray-400 uppercase font-bold text-[10px]">左边距</span>
                    <span className="font-bold text-black dark:text-white">{cropSettings.left}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="40"
                    value={cropSettings.left}
                    onChange={(e) => onCropChange({ enabled: true, left: parseInt(e.target.value, 10) })}
                    className="w-full accent-black dark:accent-white cursor-pointer"
                  />
                </div>

                {/* Right Slider */}
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-gray-600 dark:text-gray-400 uppercase font-bold text-[10px]">右边距</span>
                    <span className="font-bold text-black dark:text-white">{cropSettings.right}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="40"
                    value={cropSettings.right}
                    onChange={(e) => onCropChange({ enabled: true, right: parseInt(e.target.value, 10) })}
                    className="w-full accent-black dark:accent-white cursor-pointer"
                  />
                </div>

                {/* Even/Odd Page Binding Asymmetry */}
                <div className="pt-3 border-t border-gray-200 dark:border-gray-800 space-y-2">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-tight">
                      书籍对称装订线裁切
                    </span>
                    <input
                      type="checkbox"
                      checked={cropSettings.asymmetricEvenOdd}
                      onChange={(e) => onCropChange({ asymmetricEvenOdd: e.target.checked })}
                      className="rounded-xs border-gray-300 text-black focus:ring-black"
                    />
                  </label>
                  {cropSettings.asymmetricEvenOdd && (
                    <div className="p-2.5 bg-gray-50 dark:bg-gray-800/60 rounded-sm space-y-2 border border-gray-200 dark:border-gray-700">
                      <p className="text-[10px] text-gray-500 leading-relaxed">
                        偶数页镜像反转左右边距，适应中缝装订排版。
                      </p>
                      <div className="space-y-1">
                        <div className="flex justify-between font-mono text-[10px]">
                          <span>偶数页左边距:</span>
                          <span className="font-bold">{cropSettings.evenLeft ?? cropSettings.left}%</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="40"
                          value={cropSettings.evenLeft ?? cropSettings.left}
                          onChange={(e) => onCropChange({ evenLeft: parseInt(e.target.value, 10) })}
                          className="w-full accent-black dark:accent-white cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Sample Documents Tab */}
        {activeTab === 'samples' && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-gray-50 dark:bg-gray-800/60 rounded-sm border border-gray-200 dark:border-gray-700 space-y-1">
              <span className="font-bold text-gray-900 dark:text-gray-100 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-emerald-500" />
                示例文档库
              </span>
              <p className="text-[11px] text-gray-600 dark:text-gray-400 leading-relaxed">
                点击快速载入经典高密度 PDF 测试文档，体验极致的视觉切边效果。
              </p>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">
                内置示例文档
              </span>
              <div className="space-y-2">
                {SAMPLE_DOCS.map((sample) => (
                  <button
                    key={sample.id}
                    onClick={() => onSampleSelect && onSampleSelect(sample)}
                    className="w-full text-left p-2.5 rounded-sm border border-gray-200 dark:border-gray-700 hover:border-black dark:hover:border-white bg-white dark:bg-gray-800/80 transition-all group shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-gray-900 dark:text-gray-100 group-hover:text-black dark:group-hover:text-white">
                        {sample.title}
                      </span>
                      <span className="text-[9px] bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-1.5 py-0.5 rounded-xs font-mono font-bold">
                        {sample.sizeLabel}
                      </span>
                    </div>
                    <div className="text-[10px] text-gray-500 dark:text-gray-400 font-mono mt-1">
                      {sample.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-gray-200 dark:border-gray-800 space-y-2">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block flex items-center gap-1">
                <Globe className="w-3 h-3 text-gray-500" /> 加载网络 PDF 链接
              </span>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (inputUrl.trim() && onUrlLoad) {
                    onUrlLoad(inputUrl.trim());
                    setInputUrl('');
                  }
                }}
                className="space-y-2"
              >
                <input
                  type="url"
                  required
                  placeholder="https://example.com/document.pdf"
                  value={inputUrl}
                  onChange={(e) => setInputUrl(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-sm text-gray-900 dark:text-gray-100 focus:outline-hidden font-mono"
                />
                <button
                  type="submit"
                  className="w-full py-1.5 px-3 bg-black hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-200 text-white font-bold text-xs rounded-sm uppercase tracking-wider transition-colors shadow-xs"
                >
                  确认加载网络 PDF
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Thumbnails Tab */}
        {activeTab === 'thumbnails' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              <span>页面列表 ({totalPages} 页)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const pageNum = idx + 1;
                const isCurrent = pageNum === currentPage;
                return (
                  <button
                    key={pageNum}
                    onClick={() => onPageSelect(pageNum)}
                    className={`flex flex-col items-center p-2 rounded-sm border text-xs transition-all relative group ${
                      isCurrent
                        ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-xs font-bold'
                        : 'border-gray-200 dark:border-gray-800 hover:border-gray-400 bg-white dark:bg-gray-800/40 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    <LazyThumbnail pdfDoc={pdfDoc} pageNumber={pageNum} isCurrent={isCurrent} />
                    <span className="mt-1 font-mono text-[10px] uppercase tracking-wider">
                      第 {pageNum} 页
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* History / Reading Progress Tab */}
        {activeTab === 'history' && (
          <div className="space-y-3 text-xs">
            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              本地阅读记录 (IndexedDB)
            </div>

            {historyList.length === 0 ? (
              <div className="text-center py-8 text-gray-400 text-xs leading-relaxed">
                暂无历史阅读记录。浏览阅读时系统会自动记录进度。
              </div>
            ) : (
              <div className="space-y-2">
                {historyList.map((item) => (
                  <div
                    key={item.docId}
                    className={`p-3 rounded-sm border transition-all ${
                      item.docId === currentDocId
                        ? 'bg-gray-50 dark:bg-gray-800 border-black dark:border-white'
                        : 'bg-white dark:bg-gray-800/40 border-gray-200 dark:border-gray-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-gray-900 dark:text-gray-100 truncate max-w-[170px] uppercase text-[11px] tracking-tight">
                        {item.docName || item.docId}
                      </div>
                      <button
                        onClick={async () => {
                          await clearProgress(item.docId);
                          setHistoryList(await getAllProgressHistory());
                        }}
                        className="text-gray-400 hover:text-rose-500 transition-colors"
                        title="删除记录"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-gray-500 dark:text-gray-400">
                      <span>第 {item.currentPage} / {item.totalPages} 页</span>
                      <span className="font-bold text-gray-900 dark:text-gray-100">
                        {Math.round(((item.currentPage || 1) / (item.totalPages || 1)) * 100)}%
                      </span>
                    </div>

                    {item.cropSettings?.enabled && (
                      <div className="mt-1 text-[10px] font-mono text-gray-600 dark:text-gray-300">
                        裁切边距: 上{item.cropSettings.top}% 下{item.cropSettings.bottom}% 左{item.cropSettings.left}% 右{item.cropSettings.right}%
                      </div>
                    )}

                    <div className="mt-2 flex items-center justify-between text-[10px] text-gray-400 border-t border-gray-100 dark:border-gray-800 pt-1.5">
                      <span>{new Date(item.lastReadAt).toLocaleDateString()}</span>
                      {onLoadSavedDoc && item.docId !== currentDocId && (
                        <button
                          onClick={() => onLoadSavedDoc(item.docId)}
                          className="text-black dark:text-white font-bold uppercase tracking-wider hover:underline flex items-center gap-0.5"
                        >
                          继续阅读 <ChevronRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Memory & Performance Tab */}
        {activeTab === 'perf' && (
          <div className="space-y-3 text-xs">
            <div className="p-3 bg-gray-50 dark:bg-gray-800/40 rounded-sm border border-gray-200 dark:border-gray-700 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-bold text-gray-900 dark:text-gray-100 block text-[10px] uppercase tracking-widest">
                    清晰度 / 性能
                  </span>
                  <p className="mt-1 text-[10px] leading-relaxed text-gray-500 dark:text-gray-400">
                    优先超采样；预计显存超过 100MB 时自动降低倍率。
                  </p>
                </div>
                <span className="shrink-0 rounded-xs bg-black px-1.5 py-0.5 font-mono text-[9px] font-bold text-white dark:bg-white dark:text-black">
                  {perfStats.dprUsed || 1.5}× DPR
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {([
                  ['auto', '自动', '最高 2.5×'],
                  ['standard', '标准', '最高 1.5×'],
                  ['clear', '清晰', '最高 2×'],
                  ['ultra', '超清', '最高 2.5×'],
                ] as const).map(([value, label, hint]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => onRenderQualityChange(value)}
                    className={`min-h-11 rounded-sm border p-2 text-left transition-colors ${
                      renderQuality === value
                        ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300'
                    }`}
                  >
                    <span className="block text-[11px] font-bold">{label}</span>
                    <span className={`block font-mono text-[9px] ${renderQuality === value ? 'opacity-70' : 'text-gray-400'}`}>
                      {hint}
                    </span>
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-gray-500 dark:text-gray-400">
                  <span>显存预算</span>
                  <span>{Math.min(100, perfStats.estimatedVramMb || 0)} / 100 MB</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                  <div
                    className={`h-full rounded-full transition-transform ${
                      perfStats.estimatedVramMb >= 90 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{
                      width: '100%',
                      transform: `scaleX(${Math.min(100, perfStats.estimatedVramMb || 0) / 100})`,
                      transformOrigin: 'left',
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="p-3 bg-black text-white rounded-sm space-y-3 font-mono shadow-md border border-gray-800">
              <div className="flex items-center justify-between border-b border-gray-800 pb-2">
                <span className="text-emerald-400 font-bold uppercase tracking-widest text-[10px] flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" /> 内存回收引擎
                </span>
                <span className="text-[9px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-1.5 py-0.5 rounded-xs font-bold">
                  运行中
                </span>
              </div>

              <div className="space-y-2 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-gray-400">活跃 DOM Canvas 节点:</span>
                  <span className="text-white font-bold">{perfStats.activeCanvases || 0} 页</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">已清理/回收 Canvas:</span>
                  <span className="text-emerald-400 font-bold">{perfStats.recycledCanvases || 0} 页</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">预估显存占用 (VRAM):</span>
                  <span className="text-amber-300 font-bold">~{perfStats.estimatedVramMb || 0} MB</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">平均渲染帧延迟:</span>
                  <span className="text-white font-bold">{perfStats.avgRenderTimeMs || 0} ms</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">当前超采样倍率:</span>
                  <span className="text-emerald-400 font-bold">{perfStats.dprUsed || 1.5}×</span>
                </div>
              </div>
            </div>

          </div>
        )}
      </div>
    </aside>
  );
};

interface LazyThumbnailProps {
  pdfDoc: PDFDocumentProxy | null;
  pageNumber: number;
  isCurrent: boolean;
}

const LazyThumbnail: React.FC<LazyThumbnailProps> = ({ pdfDoc, pageNumber, isCurrent }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isRendered, setIsRendered] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { rootMargin: '180px 0px' }
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!pdfDoc || !canvas || !isVisible) {
      if (canvas && !isVisible) {
        canvas.width = 0;
        canvas.height = 0;
        setIsRendered(false);
      }
      return;
    }

    let cancelled = false;
    let renderTask: ReturnType<Awaited<ReturnType<typeof pdfDoc.getPage>>['render']> | null = null;

    pdfDoc.getPage(pageNumber).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const baseViewport = page.getViewport({ scale: 1 });
      const cssWidth = Math.max(120, hostRef.current?.clientWidth || 140);
      const scale = cssWidth / baseViewport.width;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const viewport = page.getViewport({ scale: scale * dpr });
      const targetCanvas = canvasRef.current;
      const context = targetCanvas.getContext('2d', { alpha: false });
      if (!context) return;

      targetCanvas.width = Math.floor(viewport.width);
      targetCanvas.height = Math.floor(viewport.height);
      renderTask = page.render({ canvasContext: context, viewport });
      renderTask.promise.then(() => {
        if (!cancelled) setIsRendered(true);
      }).catch((error) => {
        if (error?.name !== 'RenderingCancelledException') {
          console.warn(`Thumbnail ${pageNumber} render failed:`, error);
        }
      });
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, isVisible]);

  return (
    <div
      ref={hostRef}
      className={`relative w-full aspect-3/4 overflow-hidden rounded-xs border bg-gray-100 dark:bg-gray-800 ${
        isCurrent ? 'border-gray-700' : 'border-gray-200 dark:border-gray-700'
      }`}
    >
      <canvas ref={canvasRef} className="block h-full w-full object-contain" />
      {!isRendered && (
        <span className={`absolute inset-0 flex items-center justify-center font-mono text-xs font-bold ${
          isCurrent ? 'text-white' : 'text-gray-400'
        }`}>
          {pageNumber}
        </span>
      )}
    </div>
  );
};
