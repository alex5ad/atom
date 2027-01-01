// @ts-check

class PaneResizeHandleElement extends HTMLElement {
  overlay: HTMLElement | undefined;
  isHorizontal: boolean;
  prevModel: any;
  nextModel: any;

  constructor() {
    super();
    this.resizePane = this.resizePane.bind(this);
    this.resizeStopped = this.resizeStopped.bind(this);
    this.subscribeToDOMEvents();
  }

  subscribeToDOMEvents() {
    this.addEventListener('dblclick', this.resizeToFitContent.bind(this));
    this.addEventListener('mousedown', this.resizeStarted.bind(this));
  }

  connectedCallback() {
    // For some reason Chromium 58 is firing the attached callback after the
    // element has been detached, so we ignore the callback when a parent element
    // can't be found.
    if (this.parentElement) {
      this.isHorizontal = this.parentElement.classList.contains('horizontal');
      this.classList.add(this.isHorizontal ? 'horizontal' : 'vertical');
    }
  }

  disconnectedCallback() {
    this.resizeStopped();
  }

  resizeToFitContent(): any {
    // clear flex-grow css style of both pane
    const previousSibling = this.previousSibling as any;
    const nextSibling = this.nextSibling as any;
    if (previousSibling != null) {
      previousSibling.model.setFlexScale(1);
    }
    return nextSibling != null
      ? nextSibling.model.setFlexScale(1)
      : undefined;
  }

  resizeStarted(e: MouseEvent): void {
    e.stopPropagation();
    if (!this.overlay) {
      this.overlay = document.createElement('div');
      this.overlay.classList.add('atom-pane-cursor-overlay');
      this.overlay.classList.add(this.isHorizontal ? 'horizontal' : 'vertical');
      this.appendChild(this.overlay);
    }
    document.addEventListener('mousemove', this.resizePane);
    document.addEventListener('mouseup', this.resizeStopped);
  }

  resizeStopped(): void {
    document.removeEventListener('mousemove', this.resizePane);
    document.removeEventListener('mouseup', this.resizeStopped);
    if (this.overlay) {
      this.removeChild(this.overlay);
      this.overlay = undefined;
    }
  }

  calcRatio(
    ratio1: number,
    ratio2: number,
    total: number
  ): [number, number] {
    const allRatio = ratio1 + ratio2;
    return [(total * ratio1) / allRatio, (total * ratio2) / allRatio];
  }

  setFlexGrow(prevSize: number, nextSize: number): void {
    this.prevModel = (this.previousSibling as any).model;
    this.nextModel = (this.nextSibling as any).model;
    const totalScale =
      this.prevModel.getFlexScale() + this.nextModel.getFlexScale();
    const flexGrows = this.calcRatio(prevSize, nextSize, totalScale);
    this.prevModel.setFlexScale(flexGrows[0]);
    this.nextModel.setFlexScale(flexGrows[1]);
  }

  fixInRange(val: number, minValue: number, maxValue: number): number {
    return Math.min(Math.max(val, minValue), maxValue);
  }

  resizePane({ clientX, clientY, which }: MouseEvent): void {
    if (which !== 1) {
      return this.resizeStopped();
    }
    const previousSibling = this.previousSibling as any;
    const nextSibling = this.nextSibling as any;
    if (previousSibling == null || nextSibling == null) {
      return this.resizeStopped();
    }

    if (this.isHorizontal) {
      const totalWidth =
        previousSibling.clientWidth + nextSibling.clientWidth;
      // get the left and right width after move the resize view
      let leftWidth =
        clientX - previousSibling.getBoundingClientRect().left;
      leftWidth = this.fixInRange(leftWidth, 0, totalWidth);
      const rightWidth = totalWidth - leftWidth;
      // set the flex grow by the ratio of left width and right width
      // to change pane width
      this.setFlexGrow(leftWidth, rightWidth);
    } else {
      const totalHeight =
        previousSibling.clientHeight + nextSibling.clientHeight;
      let topHeight =
        clientY - previousSibling.getBoundingClientRect().top;
      topHeight = this.fixInRange(topHeight, 0, totalHeight);
      const bottomHeight = totalHeight - topHeight;
      this.setFlexGrow(topHeight, bottomHeight);
    }
  }
}

window.customElements.define(
  'atom-pane-resize-handle',
  PaneResizeHandleElement
);

function createPaneResizeHandleElement() {
  return document.createElement('atom-pane-resize-handle');
}

module.exports = {
  createPaneResizeHandleElement
};
