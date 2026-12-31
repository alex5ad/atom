// @ts-check
const { Emitter } = require('event-kit');

// Extended: A container representing a panel on the edges of the editor window.
// You should not create a `Panel` directly, instead use {Workspace::addTopPanel}
// and friends to add panels.
//
// Examples: [status-bar](https://github.com/atom/status-bar)
// and [find-and-replace](https://github.com/atom/find-and-replace) both use
// panels.
module.exports = class Panel {
  /*
  Section: Construction and Destruction
  */

  constructor({ item, autoFocus, visible, priority, className }, viewRegistry) {
    // @ts-ignore legacy compat
    this.destroyed = false;
    // @ts-ignore legacy compat
    this.item = item;
    // @ts-ignore legacy compat
    this.autoFocus = autoFocus == null ? false : autoFocus;
    // @ts-ignore legacy compat
    this.visible = visible == null ? true : visible;
    // @ts-ignore legacy compat
    this.priority = priority == null ? 100 : priority;
    // @ts-ignore legacy compat
    this.className = className;
    // @ts-ignore legacy compat
    this.viewRegistry = viewRegistry;
    // @ts-ignore legacy compat
    this.emitter = new Emitter();
  }

  // Public: Destroy and remove this panel from the UI.
  destroy() {
    // @ts-ignore legacy compat
    if (this.destroyed) return;
    // @ts-ignore legacy compat
    this.destroyed = true;
    this.hide();
    // @ts-ignore legacy compat
    if (this.element) this.element.remove();
    // @ts-ignore legacy compat
    this.emitter.emit('did-destroy', this);
    // @ts-ignore legacy compat
    return this.emitter.dispose();
  }

  getElement() {
    // @ts-ignore legacy compat
    if (!this.element) {
      // @ts-ignore legacy compat
      this.element = document.createElement('atom-panel');
      // @ts-ignore legacy compat
      if (!this.visible) this.element.style.display = 'none';
      // @ts-ignore legacy compat
      if (this.className)
        // @ts-ignore legacy compat
        this.element.classList.add(...this.className.split(' '));
      // @ts-ignore legacy compat
      this.element.appendChild(this.viewRegistry.getView(this.item));
    }
    // @ts-ignore legacy compat
    return this.element;
  }

  /*
  Section: Event Subscription
  */

  // Public: Invoke the given callback when the pane hidden or shown.
  //
  // * `callback` {Function} to be called when the pane is destroyed.
  //   * `visible` {Boolean} true when the panel has been shown
  //
  // Returns a {Disposable} on which `.dispose()` can be called to unsubscribe.
  onDidChangeVisible(callback) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-change-visible', callback);
  }

  // Public: Invoke the given callback when the pane is destroyed.
  //
  // * `callback` {Function} to be called when the pane is destroyed.
  //   * `panel` {Panel} this panel
  //
  // Returns a {Disposable} on which `.dispose()` can be called to unsubscribe.
  onDidDestroy(callback) {
    // @ts-ignore legacy compat
    return this.emitter.once('did-destroy', callback);
  }

  /*
  Section: Panel Details
  */

  // Public: Returns the panel's item.
  getItem() {
    // @ts-ignore legacy compat
    return this.item;
  }

  // Public: Returns a {Number} indicating this panel's priority.
  getPriority() {
    // @ts-ignore legacy compat
    return this.priority;
  }

  getClassName() {
    // @ts-ignore legacy compat
    return this.className;
  }

  // Public: Returns a {Boolean} true when the panel is visible.
  isVisible() {
    // @ts-ignore legacy compat
    return this.visible;
  }

  // Public: Hide this panel
  hide() {
    // @ts-ignore legacy compat
    let wasVisible = this.visible;
    // @ts-ignore legacy compat
    this.visible = false;
    // @ts-ignore legacy compat
    if (this.element) this.element.style.display = 'none';
    // @ts-ignore legacy compat
    if (wasVisible) this.emitter.emit('did-change-visible', this.visible);
  }

  // Public: Show this panel
  show() {
    // @ts-ignore legacy compat
    let wasVisible = this.visible;
    // @ts-ignore legacy compat
    this.visible = true;
    // @ts-ignore legacy compat
    if (this.element) this.element.style.display = null;
    // @ts-ignore legacy compat
    if (!wasVisible) this.emitter.emit('did-change-visible', this.visible);
  }
};
