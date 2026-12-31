// @ts-check
const { Emitter } = require('event-kit');
const _ = require('underscore-plus');

// Public: A notification to the user containing a message and type.
module.exports = class Notification {
  constructor(type, message, options = {}) {
    // @ts-ignore legacy compat
    this.type = type;
    // @ts-ignore legacy compat
    this.message = message;
    // @ts-ignore legacy compat
    this.options = options;
    // @ts-ignore legacy compat
    this.emitter = new Emitter();
    // @ts-ignore legacy compat
    this.timestamp = new Date();
    // @ts-ignore legacy compat
    this.dismissed = true;
    // @ts-ignore legacy compat
    if (this.isDismissable()) this.dismissed = false;
    // @ts-ignore legacy compat
    this.displayed = false;
    this.validate();
  }

  validate() {
    // @ts-ignore legacy compat
    if (typeof this.message !== 'string') {
      throw new Error(
        // @ts-ignore legacy compat
        `Notification must be created with string message: ${this.message}`
      );
    }

    // @ts-ignore legacy compat
    if (!_.isObject(this.options) || Array.isArray(this.options)) {
      throw new Error(
        // @ts-ignore legacy compat
        `Notification must be created with an options object: ${this.options}`
      );
    }
  }

  /*
  Section: Event Subscription
  */

  // Public: Invoke the given callback when the notification is dismissed.
  //
  // * `callback` {Function} to be called when the notification is dismissed.
  //
  // Returns a {Disposable} on which `.dispose()` can be called to unsubscribe.
  onDidDismiss(callback) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-dismiss', callback);
  }

  // Public: Invoke the given callback when the notification is displayed.
  //
  // * `callback` {Function} to be called when the notification is displayed.
  //
  // Returns a {Disposable} on which `.dispose()` can be called to unsubscribe.
  onDidDisplay(callback) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-display', callback);
  }

  getOptions() {
    // @ts-ignore legacy compat
    return this.options;
  }

  /*
  Section: Methods
  */

  // Public: Returns the {String} type.
  getType() {
    // @ts-ignore legacy compat
    return this.type;
  }

  // Public: Returns the {String} message.
  getMessage() {
    // @ts-ignore legacy compat
    return this.message;
  }

  getTimestamp() {
    // @ts-ignore legacy compat
    return this.timestamp;
  }

  getDetail() {
    // @ts-ignore legacy compat
    return this.options.detail;
  }

  isEqual(other) {
    return (
      this.getMessage() === other.getMessage() &&
      this.getType() === other.getType() &&
      this.getDetail() === other.getDetail()
    );
  }

  // Extended: Dismisses the notification, removing it from the UI. Calling this
  // programmatically will call all callbacks added via `onDidDismiss`.
  dismiss() {
    if (!this.isDismissable() || this.isDismissed()) return;
    // @ts-ignore legacy compat
    this.dismissed = true;
    // @ts-ignore legacy compat
    this.emitter.emit('did-dismiss', this);
  }

  isDismissed() {
    // @ts-ignore legacy compat
    return this.dismissed;
  }

  isDismissable() {
    // @ts-ignore legacy compat
    return !!this.options.dismissable;
  }

  wasDisplayed() {
    // @ts-ignore legacy compat
    return this.displayed;
  }

  setDisplayed(displayed) {
    // @ts-ignore legacy compat
    this.displayed = displayed;
    // @ts-ignore legacy compat
    this.emitter.emit('did-display', this);
  }

  getIcon() {
    // @ts-ignore legacy compat
    if (this.options.icon != null) return this.options.icon;
    // @ts-ignore legacy compat
    switch (this.type) {
      case 'fatal':
        return 'bug';
      case 'error':
        return 'flame';
      case 'warning':
        return 'alert';
      case 'info':
        return 'info';
      case 'success':
        return 'check';
    }
  }
};
