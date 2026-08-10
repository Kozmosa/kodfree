import { SampleDoc } from '../types';

export const SAMPLE_DOCS: SampleDoc[] = [
  {
    id: 'sample_scanned_book',
    title: '计算机系统 - 扫描版经典教材（示例）',
    subtitle: '带有宽白边的经典扫描书籍',
    url: 'https://raw.githubusercontent.com/mozilla/pdf.js/master/web/compressed.tracemonkey-pldi-09.pdf',
    description: '适合测试学术论文和扫描文档的智能自动裁剪与白边切除功能。',
    sizeLabel: '1.2 MB (流式传输)',
    isScanned: true,
  },
  {
    id: 'sample_academic_paper',
    title: 'Mozilla PDF.js 渲染引擎技术规范论文',
    subtitle: '双栏学术论文示例',
    url: 'https://cdn.jsdelivr.net/gh/mozilla/pdf.js@master/examples/learning/helloworld.pdf',
    description: '轻量级示例文档，用于测试带页眉页脚文档的切边效果。',
    sizeLabel: '850 KB (流式传输)',
    isScanned: false,
  },
];
