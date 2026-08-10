import type { EventBus, PDFFindController } from 'pdfjs-dist/web/pdf_viewer.mjs';

/**
 * PDF.js-compatible text highlighter used by TextLayerBuilder.
 * PDF.js does not export its internal TextHighlighter class, so this adapter
 * implements the same lifecycle against the public find-controller state.
 */
export class PdfTextHighlighter {
  private textDivs: HTMLElement[] = [];
  private textItems: string[] = [];
  private enabled = false;
  private abortController: AbortController | null = null;

  constructor(
    private readonly findController: PDFFindController,
    private readonly eventBus: EventBus,
    private readonly pageIndex: number
  ) {}

  setTextMapping(divs: Node[], texts: string[]) {
    this.textDivs = divs.filter((node): node is HTMLElement => node instanceof HTMLElement);
    this.textItems = texts;
  }

  enable() {
    if (this.enabled) return;
    this.enabled = true;
    this.abortController = new AbortController();
    this.eventBus.on('updatetextlayermatches', (event: { pageIndex: number }) => {
      if (event.pageIndex === this.pageIndex || event.pageIndex === -1) this.update();
    }, { signal: this.abortController.signal });
    this.update();
  }

  disable() {
    this.enabled = false;
    this.abortController?.abort();
    this.abortController = null;
    this.clear();
  }

  private clear() {
    this.textDivs.forEach((div) => div.classList.remove('pdf-search-highlight', 'pdf-search-highlight-current'));
  }

  private update() {
    this.clear();
    if (!this.enabled || !this.findController.highlightMatches) return;

    const matches = this.findController.pageMatches?.[this.pageIndex] ?? [];
    const lengths = this.findController.pageMatchesLength?.[this.pageIndex] ?? [];
    const selected = this.findController.selected;
    let itemStart = 0;

    this.textItems.forEach((text, itemIndex) => {
      const itemEnd = itemStart + text.length;
      matches.forEach((matchStart: number, matchIndex: number) => {
        const matchEnd = matchStart + (lengths[matchIndex] ?? 0);
        if (matchStart < itemEnd && matchEnd > itemStart) {
          const div = this.textDivs[itemIndex];
          div?.classList.add('pdf-search-highlight');
          if (selected?.pageIdx === this.pageIndex && selected.matchIdx === matchIndex) {
            div?.classList.add('pdf-search-highlight-current');
          }
        }
      });
      itemStart = itemEnd;
    });
  }
}
