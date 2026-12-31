// @ts-check
const { Emitter } = require('event-kit');

let idCounter = 0;
const nextId = () => idCounter++;

const normalizeDecorationProperties = function(decoration, decorationParams) {
  decorationParams.id = decoration.id;

  if (
    decorationParams.type === 'line-number' &&
    decorationParams.gutterName == null
  ) {
    decorationParams.gutterName = 'line-number';
  }

  if (decorationParams.order == null) {
    decorationParams.order = Infinity;
  }

  return decorationParams;
};

// Essential: Represents a decoration that follows a {DisplayMarker}. A decoration is
// basically a visual representation of a marker. It allows you to add CSS
// classes to line numbers in the gutter, lines, and add selection-line regions
// around marked ranges of text.
//
// {Decoration} objects are not meant to be created directly, but created with
// {TextEditor::decorateMarker}. eg.
//
// ```coffee
// range = editor.getSelectedBufferRange() # any range you like
// marker = editor.markBufferRange(range)
// decoration = editor.decorateMarker(marker, {type: 'line', class: 'my-line-class'})
// ```
//
// Best practice for destroying the decoration is by destroying the {DisplayMarker}.
//
// ```coffee
// marker.destroy()
// ```
//
// You should only use {Decoration::destroy} when you still need or do not own
// the marker.
module.exports = class Decoration {
  // Private: Check if the `decorationProperties.type` matches `type`
  //
  // * `decorationProperties` {Object} eg. `{type: 'line-number', class: 'my-new-class'}`
  // * `type` {String} type like `'line-number'`, `'line'`, etc. `type` can also
  //   be an {Array} of {String}s, where it will return true if the decoration's
  //   type matches any in the array.
  //
  // Returns {Boolean}
  // Note: 'line-number' is a special subtype of the 'gutter' type. I.e., a
  // 'line-number' is a 'gutter', but a 'gutter' is not a 'line-number'.
  static isType(decorationProperties, type) {
    // 'line-number' is a special case of 'gutter'.
    if (Array.isArray(decorationProperties.type)) {
      if (decorationProperties.type.includes(type)) {
        return true;
      }

      if (
        type === 'gutter' &&
        decorationProperties.type.includes('line-number')
      ) {
        return true;
      }

      return false;
    } else {
      if (type === 'gutter') {
        return ['gutter', 'line-number'].includes(decorationProperties.type);
      } else {
        return type === decorationProperties.type;
      }
    }
  }

  /*
  Section: Construction and Destruction
  */

  constructor(marker, decorationManager, properties) {
    // @ts-ignore legacy compat
    this.marker = marker;
    // @ts-ignore legacy compat
    this.decorationManager = decorationManager;
    // @ts-ignore legacy compat
    this.emitter = new Emitter();
    // @ts-ignore legacy compat
    this.id = nextId();
    this.setProperties(properties);
    // @ts-ignore legacy compat
    this.destroyed = false;
    // @ts-ignore legacy compat
    this.markerDestroyDisposable = this.marker.onDidDestroy(() =>
      this.destroy()
    );
  }

  // Essential: Destroy this marker decoration.
  //
  // You can also destroy the marker if you own it, which will destroy this
  // decoration.
  destroy() {
    // @ts-ignore legacy compat
    if (this.destroyed) {
      return;
    }
    // @ts-ignore legacy compat
    this.markerDestroyDisposable.dispose();
    // @ts-ignore legacy compat
    this.markerDestroyDisposable = null;
    // @ts-ignore legacy compat
    this.destroyed = true;
    // @ts-ignore legacy compat
    this.decorationManager.didDestroyMarkerDecoration(this);
    // @ts-ignore legacy compat
    this.emitter.emit('did-destroy');
    // @ts-ignore legacy compat
    return this.emitter.dispose();
  }

  isDestroyed() {
    // @ts-ignore legacy compat
    return this.destroyed;
  }

  /*
  Section: Event Subscription
  */

  // Essential: When the {Decoration} is updated via {Decoration::update}.
  //
  // * `callback` {Function}
  //   * `event` {Object}
  //     * `oldProperties` {Object} the old parameters the decoration used to have
  //     * `newProperties` {Object} the new parameters the decoration now has
  //
  // Returns a {Disposable} on which `.dispose()` can be called to unsubscribe.
  onDidChangeProperties(callback) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-change-properties', callback);
  }

  // Essential: Invoke the given callback when the {Decoration} is destroyed
  //
  // * `callback` {Function}
  //
  // Returns a {Disposable} on which `.dispose()` can be called to unsubscribe.
  onDidDestroy(callback) {
    // @ts-ignore legacy compat
    return this.emitter.once('did-destroy', callback);
  }

  /*
  Section: Decoration Details
  */

  // Essential: An id unique across all {Decoration} objects
  getId() {
    // @ts-ignore legacy compat
    return this.id;
  }

  // Essential: Returns the marker associated with this {Decoration}
  getMarker() {
    // @ts-ignore legacy compat
    return this.marker;
  }

  // Public: Check if this decoration is of type `type`
  //
  // * `type` {String} type like `'line-number'`, `'line'`, etc. `type` can also
  //   be an {Array} of {String}s, where it will return true if the decoration's
  //   type matches any in the array.
  //
  // Returns {Boolean}
  isType(type) {
    // @ts-ignore legacy compat
    return Decoration.isType(this.properties, type);
  }

  /*
  Section: Properties
  */

  // Essential: Returns the {Decoration}'s properties.
  getProperties() {
    // @ts-ignore legacy compat
    return this.properties;
  }

  // Essential: Update the marker with new Properties. Allows you to change the decoration's class.
  //
  // ## Examples
  //
  // ```coffee
  // decoration.setProperties({type: 'line-number', class: 'my-new-class'})
  // ```
  //
  // * `newProperties` {Object} eg. `{type: 'line-number', class: 'my-new-class'}`
  setProperties(newProperties) {
    // @ts-ignore legacy compat
    if (this.destroyed) {
      return;
    }
    // @ts-ignore legacy compat
    const oldProperties = this.properties;
    // @ts-ignore legacy compat
    this.properties = normalizeDecorationProperties(this, newProperties);
    if (newProperties.type != null) {
      // @ts-ignore legacy compat
      this.decorationManager.decorationDidChangeType(this);
    }
    // @ts-ignore legacy compat
    this.decorationManager.emitDidUpdateDecorations();
    // @ts-ignore legacy compat
    return this.emitter.emit('did-change-properties', {
      oldProperties,
      newProperties
    });
  }

  /*
  Section: Utility
  */

  inspect() {
    // @ts-ignore legacy compat
    return `<Decoration ${this.id}>`;
  }

  /*
  Section: Private methods
  */

  matchesPattern(decorationPattern) {
    if (decorationPattern == null) {
      return false;
    }
    for (let key in decorationPattern) {
      const value = decorationPattern[key];
      // @ts-ignore legacy compat
      if (this.properties[key] !== value) {
        return false;
      }
    }
    return true;
  }

  flash(klass, duration) {
    if (duration == null) {
      duration = 500;
    }
    // @ts-ignore legacy compat
    this.properties.flashRequested = true;
    // @ts-ignore legacy compat
    this.properties.flashClass = klass;
    // @ts-ignore legacy compat
    this.properties.flashDuration = duration;
    // @ts-ignore legacy compat
    this.decorationManager.emitDidUpdateDecorations();
    // @ts-ignore legacy compat
    return this.emitter.emit('did-flash');
  }
};
