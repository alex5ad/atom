// @ts-check
const { find } = require('underscore-plus');
const { Emitter, CompositeDisposable } = require('event-kit');
const Pane = require('./pane');
const ItemRegistry = require('./item-registry');
const { createPaneContainerElement } = require('./pane-container-element');

const SERIALIZATION_VERSION = 1;
const STOPPED_CHANGING_ACTIVE_PANE_ITEM_DELAY = 100;

module.exports = class PaneContainer {
  constructor(params) {
    let applicationDelegate, deserializerManager, notificationManager;
    ({
      // @ts-ignore legacy compat
      config: this.config,
      applicationDelegate,
      notificationManager,
      deserializerManager,
      // @ts-ignore legacy compat
      viewRegistry: this.viewRegistry,
      // @ts-ignore legacy compat
      location: this.location
    } = params);
    // @ts-ignore legacy compat
    this.emitter = new Emitter();
    // @ts-ignore legacy compat
    this.subscriptions = new CompositeDisposable();
    // @ts-ignore legacy compat
    this.itemRegistry = new ItemRegistry();
    // @ts-ignore legacy compat
    this.alive = true;
    // @ts-ignore legacy compat
    this.stoppedChangingActivePaneItemTimeout = null;

    this.setRoot(
      new Pane({
        container: this,
        // @ts-ignore legacy compat
        config: this.config,
        applicationDelegate,
        notificationManager,
        deserializerManager,
        // @ts-ignore legacy compat
        viewRegistry: this.viewRegistry
      })
    );
    this.didActivatePane(this.getRoot());
  }

  getLocation() {
    // @ts-ignore legacy compat
    return this.location;
  }

  getElement() {
    // @ts-ignore legacy compat
    return this.element != null
      // @ts-ignore legacy compat
      ? this.element
      // @ts-ignore legacy compat
      : (this.element = createPaneContainerElement().initialize(this, {
          // @ts-ignore legacy compat
          views: this.viewRegistry
        }));
  }

  destroy() {
    // @ts-ignore legacy compat
    this.alive = false;
    for (let pane of this.getRoot().getPanes()) {
      pane.destroy();
    }
    this.cancelStoppedChangingActivePaneItemTimeout();
    // @ts-ignore legacy compat
    this.subscriptions.dispose();
    // @ts-ignore legacy compat
    this.emitter.dispose();
  }

  isAlive() {
    // @ts-ignore legacy compat
    return this.alive;
  }

  isDestroyed() {
    return !this.isAlive();
  }

  serialize(params) {
    return {
      deserializer: 'PaneContainer',
      version: SERIALIZATION_VERSION,
      // @ts-ignore legacy compat
      root: this.root ? this.root.serialize() : null,
      // @ts-ignore legacy compat
      activePaneId: this.activePane.id
    };
  }

  deserialize(state, deserializerManager) {
    if (state.version !== SERIALIZATION_VERSION) return;
    // @ts-ignore legacy compat
    this.itemRegistry = new ItemRegistry();
    this.setRoot(deserializerManager.deserialize(state.root));
    // @ts-ignore legacy compat
    this.activePane =
      find(this.getRoot().getPanes(), pane => pane.id === state.activePaneId) ||
      this.getPanes()[0];
    // @ts-ignore legacy compat
    if (this.config.get('core.destroyEmptyPanes')) this.destroyEmptyPanes();
  }

  onDidChangeRoot(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-change-root', fn);
  }

  observeRoot(fn) {
    fn(this.getRoot());
    return this.onDidChangeRoot(fn);
  }

  onDidAddPane(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-add-pane', fn);
  }

  observePanes(fn) {
    for (let pane of this.getPanes()) {
      fn(pane);
    }
    return this.onDidAddPane(({ pane }) => fn(pane));
  }

  onDidDestroyPane(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-destroy-pane', fn);
  }

  onWillDestroyPane(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('will-destroy-pane', fn);
  }

  onDidChangeActivePane(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-change-active-pane', fn);
  }

  onDidActivatePane(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-activate-pane', fn);
  }

  observeActivePane(fn) {
    fn(this.getActivePane());
    return this.onDidChangeActivePane(fn);
  }

  onDidAddPaneItem(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-add-pane-item', fn);
  }

  observePaneItems(fn) {
    for (let item of this.getPaneItems()) {
      fn(item);
    }
    return this.onDidAddPaneItem(({ item }) => fn(item));
  }

  onDidChangeActivePaneItem(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-change-active-pane-item', fn);
  }

  onDidStopChangingActivePaneItem(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-stop-changing-active-pane-item', fn);
  }

  observeActivePaneItem(fn) {
    fn(this.getActivePaneItem());
    return this.onDidChangeActivePaneItem(fn);
  }

  onWillDestroyPaneItem(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('will-destroy-pane-item', fn);
  }

  onDidDestroyPaneItem(fn) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-destroy-pane-item', fn);
  }

  getRoot() {
    // @ts-ignore legacy compat
    return this.root;
  }

  setRoot(root) {
    // @ts-ignore legacy compat
    this.root = root;
    // @ts-ignore legacy compat
    this.root.setParent(this);
    // @ts-ignore legacy compat
    this.root.setContainer(this);
    // @ts-ignore legacy compat
    this.emitter.emit('did-change-root', this.root);
    // @ts-ignore legacy compat
    if (this.getActivePane() == null && this.root instanceof Pane) {
      // @ts-ignore legacy compat
      this.didActivatePane(this.root);
    }
  }

  replaceChild(oldChild, newChild) {
    // @ts-ignore legacy compat
    if (oldChild !== this.root) {
      throw new Error('Replacing non-existent child');
    }
    this.setRoot(newChild);
  }

  getPanes() {
    // @ts-ignore legacy compat
    if (this.alive) {
      return this.getRoot().getPanes();
    } else {
      return [];
    }
  }

  getPaneItems() {
    return this.getRoot().getItems();
  }

  getActivePane() {
    // @ts-ignore legacy compat
    return this.activePane;
  }

  getActivePaneItem() {
    return this.getActivePane().getActiveItem();
  }

  paneForURI(uri) {
    return find(this.getPanes(), pane => pane.itemForURI(uri) != null);
  }

  paneForItem(item) {
    return find(this.getPanes(), pane => pane.getItems().includes(item));
  }

  saveAll() {
    for (let pane of this.getPanes()) {
      pane.saveItems();
    }
  }

  confirmClose(options) {
    const promises = [];
    for (const pane of this.getPanes()) {
      for (const item of pane.getItems()) {
        promises.push(pane.promptToSaveItem(item, options));
      }
    }
    return Promise.all(promises).then(results => !results.includes(false));
  }

  activateNextPane() {
    const panes = this.getPanes();
    if (panes.length > 1) {
      // @ts-ignore legacy compat
      const currentIndex = panes.indexOf(this.activePane);
      const nextIndex = (currentIndex + 1) % panes.length;
      panes[nextIndex].activate();
      return true;
    } else {
      return false;
    }
  }

  activatePreviousPane() {
    const panes = this.getPanes();
    if (panes.length > 1) {
      // @ts-ignore legacy compat
      const currentIndex = panes.indexOf(this.activePane);
      let previousIndex = currentIndex - 1;
      if (previousIndex < 0) {
        previousIndex = panes.length - 1;
      }
      panes[previousIndex].activate();
      return true;
    } else {
      return false;
    }
  }

  moveActiveItemToPane(destPane) {
    // @ts-ignore legacy compat
    const item = this.activePane.getActiveItem();

    if (!destPane.isItemAllowed(item)) {
      return;
    }

    // @ts-ignore legacy compat
    this.activePane.moveItemToPane(item, destPane);
    destPane.setActiveItem(item);
  }

  copyActiveItemToPane(destPane) {
    // @ts-ignore legacy compat
    const item = this.activePane.copyActiveItem();

    if (item && destPane.isItemAllowed(item)) {
      destPane.activateItem(item);
    }
  }

  destroyEmptyPanes() {
    for (let pane of this.getPanes()) {
      if (pane.items.length === 0) {
        pane.destroy();
      }
    }
  }

  didAddPane(event) {
    // @ts-ignore legacy compat
    this.emitter.emit('did-add-pane', event);
    const items = event.pane.getItems();
    for (let i = 0, length = items.length; i < length; i++) {
      const item = items[i];
      this.didAddPaneItem(item, event.pane, i);
    }
  }

  willDestroyPane(event) {
    // @ts-ignore legacy compat
    this.emitter.emit('will-destroy-pane', event);
  }

  didDestroyPane(event) {
    // @ts-ignore legacy compat
    this.emitter.emit('did-destroy-pane', event);
  }

  didActivatePane(activePane) {
    // @ts-ignore legacy compat
    if (activePane !== this.activePane) {
      if (!this.getPanes().includes(activePane)) {
        throw new Error(
          'Setting active pane that is not present in pane container'
        );
      }

      // @ts-ignore legacy compat
      this.activePane = activePane;
      // @ts-ignore legacy compat
      this.emitter.emit('did-change-active-pane', this.activePane);
      this.didChangeActiveItemOnPane(
        // @ts-ignore legacy compat
        this.activePane,
        // @ts-ignore legacy compat
        this.activePane.getActiveItem()
      );
    }
    // @ts-ignore legacy compat
    this.emitter.emit('did-activate-pane', this.activePane);
    // @ts-ignore legacy compat
    return this.activePane;
  }

  didAddPaneItem(item, pane, index) {
    // @ts-ignore legacy compat
    this.itemRegistry.addItem(item);
    // @ts-ignore legacy compat
    this.emitter.emit('did-add-pane-item', { item, pane, index });
  }

  willDestroyPaneItem(event) {
    // @ts-ignore legacy compat
    return this.emitter.emitAsync('will-destroy-pane-item', event);
  }

  didDestroyPaneItem(event) {
    // @ts-ignore legacy compat
    this.itemRegistry.removeItem(event.item);
    // @ts-ignore legacy compat
    this.emitter.emit('did-destroy-pane-item', event);
  }

  didChangeActiveItemOnPane(pane, activeItem) {
    if (pane === this.getActivePane()) {
      // @ts-ignore legacy compat
      this.emitter.emit('did-change-active-pane-item', activeItem);

      this.cancelStoppedChangingActivePaneItemTimeout();
      // `setTimeout()` isn't available during the snapshotting phase, but that's okay.
      if (!global.isGeneratingSnapshot) {
        // @ts-ignore legacy compat
        this.stoppedChangingActivePaneItemTimeout = setTimeout(() => {
          // @ts-ignore legacy compat
          this.stoppedChangingActivePaneItemTimeout = null;
          // @ts-ignore legacy compat
          this.emitter.emit('did-stop-changing-active-pane-item', activeItem);
        }, STOPPED_CHANGING_ACTIVE_PANE_ITEM_DELAY);
      }
    }
  }

  cancelStoppedChangingActivePaneItemTimeout() {
    // @ts-ignore legacy compat
    if (this.stoppedChangingActivePaneItemTimeout != null) {
      // @ts-ignore legacy compat
      clearTimeout(this.stoppedChangingActivePaneItemTimeout);
    }
  }
};
