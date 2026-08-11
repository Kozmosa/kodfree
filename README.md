<div align="center">
  <img src="docs/kodfree-banner.svg" alt="kodfree — local-first PDF workspace" width="100%" />

  <p><strong>本地优先、阅读专注、面向高密度文档的高性能 PDF 工作台。</strong></p>

  <p>
    <a href="https://github.com/Kozmosa/kodfree"><img alt="Repository" src="https://img.shields.io/badge/GitHub-kodfree-181717?logo=github" /></a>
    <img alt="React 19" src="https://img.shields.io/badge/React-19-20232A?logo=react" />
    <img alt="PDF.js" src="https://img.shields.io/badge/PDF.js-6.x-E34F26?logo=mozilla" />
    <img alt="Bun" src="https://img.shields.io/badge/Bun-recommended-141413?logo=bun" />
    <img alt="Local first" src="https://img.shields.io/badge/data-local--first-788C5D" />
  </p>
</div>

---

## kodfree 是什么？

kodfree 是一个运行在浏览器中的 PDF 阅读工作台，重点解决扫描教材、论文和大体积文档阅读时最影响体验的几件事：大片白边浪费屏幕、低倍率字体发虚、长文档占用过多显存，以及传统 Canvas 阅读器无法选择和标注文本。

它以 PDF.js 为底层，同时组合了虚拟渲染、动态超采样、文本层与本地持久化。PDF 默认在本地浏览器中解析；除非你主动加载网络链接，否则文档无需上传到服务端，也不需要任何 API Key。

<div align="center">
  <img src="docs/screenshots/kodfree-reader.png" alt="kodfree PDF 阅读界面" width="92%" />
  <br />
  <sub>连续阅读、智能切边、超采样渲染与文本高亮协同工作。</sub>
</div>

## 功能亮点

| 能力 | kodfree 的实现 |
| --- | --- |
| 智能切边 | 自动检测页面内容边界，也可拖动四边手动微调；支持书籍奇偶页非对称边距。 |
| 清晰渲染 | Canvas 超采样优先，提供自动、标准、清晰、超清四档；自动模式以约 100 MB 显存预算动态降级。 |
| 文本能力 | 集成 PDF.js TextLayer / AnnotationLayer，支持跨行选择、复制，以及持久化的简单高亮。 |
| 阅读模式 | 连续滚动、单页、双页模式；支持实际 PDF 比例显示、日间、反色与禅模式。 |
| 大文档性能 | 视口外 Canvas 主动清零回收，页面与缩略图按需渲染，避免整本 PDF 长驻显存。 |
| 阅读连续性 | 阅读页码、缩放、切边参数、主题和视图模式保存到 IndexedDB；高亮保存在 localStorage。 |
| 文档来源 | 支持本地文件、拖放上传、内置示例文档和远程 PDF URL。 |

<div align="center">
  <img src="docs/screenshots/kodfree-performance.png" alt="kodfree 清晰度与性能控制面板" width="72%" />
  <br />
  <sub>清晰度档位、实际 DPR、显存预算与 Canvas 回收状态集中展示。</sub>
</div>

## 快速开始

### 环境要求

- [Bun](https://bun.sh/) 1.1+（推荐）
- 或 Node.js 20+
- 支持 Canvas、Web Worker 与 IntersectionObserver 的现代浏览器

### 使用 Bun

```bash
git clone https://github.com/Kozmosa/kodfree.git
cd kodfree
bun install
bun run dev
```

打开 [http://localhost:3000](http://localhost:3000)。项目没有必填环境变量，也不依赖任何云端模型服务。

### 使用 npm

```bash
npm install
npm run dev
```

## 开发指南

```bash
# 启动开发服务器（0.0.0.0:3000）
bun run dev

# TypeScript 类型检查
bun run lint

# 生产构建
bun run build

# 本地预览生产产物
bun run preview
```

在资源受限或自动化环境中，可以通过 shell 环境变量关闭 HMR：

```bash
DISABLE_HMR=true bun run dev
```

PowerShell：

```powershell
$env:DISABLE_HMR='true'
bun run dev
```

## 部署到 GitHub Pages

仓库包含 [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)。每次代码推送到 `main` 后，GitHub Actions 会自动完成类型检查、生产构建并发布 `dist`。

首次使用时，在 GitHub 仓库中打开：

```text
Settings → Pages → Build and deployment → Source → GitHub Actions
```

部署完成后可通过以下地址访问：

```text
https://kozmosa.github.io/kodfree/
```

Action 会读取 GitHub Pages 实际的 `base_path`（当前仓库为 `/kodfree/`），本地开发仍保持在 `/`。

## 项目结构

```text
src/
├── components/
│   ├── Header.tsx             # 顶部阅读控制台
│   ├── PageCanvas.tsx         # Canvas、TextLayer、AnnotationLayer 与高亮
│   ├── Sidebar.tsx            # 切边、缩略图、历史与性能面板
│   ├── VirtualPdfViewer.tsx   # 视图模式、虚拟渲染与显存预算
│   └── PerformanceBar.tsx     # 阅读与渲染状态
├── utils/
│   ├── autoCrop.ts            # 页面内容边界检测
│   ├── pdfWorker.ts           # PDF.js Worker 与文档加载
│   ├── pdfTextHighlighter.ts  # PDF.js 高亮适配
│   ├── samplePdfs.ts          # 示例文档
│   └── storage.ts             # IndexedDB 阅读进度
├── App.tsx                    # 应用状态与快捷键
└── index.css                  # 全局样式与 PDF 文本层修正
```

核心渲染链路：

```text
PDF.js page
   ├─ Highlight background
   ├─ Supersampled Canvas
   ├─ TextLayer (select / copy)
   └─ AnnotationLayer
```

## 键盘快捷键

| 按键 | 操作 |
| --- | --- |
| `←` `↑` `PageUp` | 上一页 |
| `→` `↓` `PageDown` `Space` | 下一页 |
| `+` / `-` | 放大 / 缩小 |
| `0` | 恢复默认缩放 |
| `C` | 开关页面切边 |
| `S` | 开关侧边栏 |
| `D` | 切换双页与连续模式 |
| `Z` | 开关禅模式 |
| `Esc` | 退出禅模式 |

## 数据与隐私

- 本地 PDF 由浏览器直接解析，不会被 kodfree 上传。
- 主动输入远程 PDF URL 时，浏览器会直接请求该地址，是否可用取决于目标站点的 CORS 配置。
- 阅读进度保存在 IndexedDB，高亮与渲染偏好保存在 localStorage。
- 清除浏览器站点数据会同时清除这些本地记录。

## 技术栈

- React 19 + TypeScript
- Vite 6 + Tailwind CSS 4
- PDF.js 6
- Bun
- IndexedDB (`idb-keyval`)
- Lucide Icons + Motion

## 开发者与贡献

kodfree 由 [Kozmosa](https://github.com/Kozmosa) 发起并维护。

欢迎通过 [Issues](https://github.com/Kozmosa/kodfree/issues) 报告问题或讨论功能，也欢迎提交 Pull Request。贡献前建议先运行：

```bash
bun run lint
bun run build
```

值得继续探索的方向包括全文搜索、高亮管理与导出、OCR 文本层，以及更完整的 PDF 注释编辑能力。

---

<div align="center">
  <sub><strong>kodfree</strong> · No cloud ceremony. Just better pages.</sub>
</div>
