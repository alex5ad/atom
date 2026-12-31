// @ts-check
'use strict';

const { Emitter, CompositeDisposable } = require('event-kit');
const { createPanelContainerElement } = require('./panel-container-element');

module.exports = class PanelContainer {
  // @ts-ignore legacy compat
  constructor({ location, dock, viewRegistry } = {}) {
    // @ts-ignore legacy compat
    this.location = location;
    // @ts-ignore legacy compat
    this.emitter = new Emitter();
    // @ts-ignore legacy compat
    this.subscriptions = new CompositeDisposable();
    // @ts-ignore legacy compat
    this.panels = [];
    // @ts-ignore legacy compat
    this.dock = dock;
    // @ts-ignore legacy compat
    this.viewRegistry = viewRegistry;
  }

  destroy() {
    for (let panel of this.getPanels()) {
      panel.destroy();
    }
    // @ts-ignore legacy compat
    this.subscriptions.dispose();
    // @ts-ignore legacy compat
    this.emitter.emit('did-destroy', this);
    // @ts-ignore legacy compat
    this.emitter.dispose();
  }

  getElement() {
    // @ts-ignore legacy compat
    if (!this.element) {
      // @ts-ignore legacy compat
      this.element = createPanelContainerElement().initialize(
        this,
        // @ts-ignore legacy compat
        this.viewRegistry
      );
    }
    // @ts-ignore legacy compat
    return this.element;
  }

  /*
  Section: Event Subscription
  */

  onDidAddPanel(callback) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-add-panel', callback);
  }

  onDidRemovePanel(callback) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-remove-panel', callback);
  }

  onDidDestroy(callback) {
    // @ts-ignore legacy compat
    return this.emitter.once('did-destroy', callback);
  }

  /*
  Section: Panels
  */

  getLocation() {
    // @ts-ignore legacy compat
    return this.location;
  }

  isModal() {
    // @ts-ignore legacy compat
    return this.location === 'modal';
  }

  getPanels() {
    // @ts-ignore legacy compat
    return this.panels.slice();
  }

  addPanel(panel) {
    // @ts-ignore legacy compat
    this.subscriptions.add(panel.onDidDestroy(this.panelDestroyed.bind(this)));

    const index = this.getPanelIndex(panel);
    // @ts-ignore legacy compat
    if (index === this.panels.length) {
      // @ts-ignore legacy compat
      this.panels.push(panel);
    } else {
      // @ts-ignore legacy compat
      this.panels.splice(index, 0, panel);
    }

    // @ts-ignore legacy compat
    this.emitter.emit('did-add-panel', { panel, index });
    return panel;
  }

  panelForItem(item) {
    // @ts-ignore legacy compat
    for (let panel of this.panels) {
      if (panel.getItem() === item) {
        return panel;
      }
    }
    return null;
  }

  panelDestroyed(panel) {
    // @ts-ignore legacy compat
    const index = this.panels.indexOf(panel);
    if (index > -1) {
      // @ts-ignore legacy compat
      this.panels.splice(index, 1);
      // @ts-ignore legacy compat
      this.emitter.emit('did-remove-panel', { panel, index });
    }
  }

  getPanelIndex(panel) {
    const priority = panel.getPriority();
    // @ts-ignore legacy compat
    if (['bottom', 'right'].includes(this.location)) {
      // @ts-ignore legacy compat
      for (let i = this.panels.length - 1; i >= 0; i--) {
        // @ts-ignore legacy compat
        const p = this.panels[i];
        if (priority < p.getPriority()) {
          return i + 1;
        }
      }
      return 0;
    } else {
      // @ts-ignore legacy compat
      for (let i = 0; i < this.panels.length; i++) {
        // @ts-ignore legacy compat
        const p = this.panels[i];
        if (priority < p.getPriority()) {
          return i;
        }
      }
      // @ts-ignore legacy compat
      return this.panels.length;
    }
  }
};
