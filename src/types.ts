export interface CropSettings {
  enabled: boolean;
  auto: boolean;
  top: number;    // percentage 0 - 50
  bottom: number; // percentage 0 - 50
  left: number;   // percentage 0 - 50
  right: number;  // percentage 0 - 50
  asymmetricEvenOdd: boolean; // if true, even pages flip left/right margins for book binding
  evenLeft?: number;
  evenRight?: number;
}

export type ViewMode = 'continuous' | 'single' | 'dual';
export type ReadingTheme = 'light' | 'dark' | 'sepia' | 'invert'; // invert is great for scanned documents in dark room
export type RenderQualityMode = 'auto' | 'standard' | 'clear' | 'ultra';

export interface PageDimension {
  pageNumber: number;
  width: number;
  height: number;
  aspectRatio: number;
}

export interface ReadingProgress {
  docId: string;
  docName: string;
  fileSize?: number;
  totalPages: number;
  currentPage: number;
  scrollRatio: number; // 0 to 1
  cropSettings: CropSettings;
  zoomScale: number;
  fitMode: 'width' | 'height' | 'custom';
  viewMode: ViewMode;
  readingTheme: ReadingTheme;
  lastReadAt: number;
  bookmarks: number[];
}

export interface PerformanceStats {
  activeCanvases: number;
  recycledCanvases: number;
  estimatedVramMb: number;
  renderedPages: Set<number>;
  avgRenderTimeMs: number;
  dprUsed: number;
}

export interface SampleDoc {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  description: string;
  sizeLabel: string;
  isScanned: boolean;
}
