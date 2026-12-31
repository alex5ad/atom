// @ts-check
module.exports = class TitleBar {
  constructor({ workspace, themes, applicationDelegate }) {
    this.dblclickHandler = this.dblclickHandler.bind(this);
    // @ts-ignore legacy compat
    this.workspace = workspace;
    // @ts-ignore legacy compat
    this.themes = themes;
    // @ts-ignore legacy compat
    this.applicationDelegate = applicationDelegate;
    // @ts-ignore legacy compat
    this.element = document.createElement('div');
    // @ts-ignore legacy compat
    this.element.classList.add('title-bar');

    // @ts-ignore legacy compat
    this.titleElement = document.createElement('div');
    // @ts-ignore legacy compat
    this.titleElement.classList.add('title');
    // @ts-ignore legacy compat
    this.element.appendChild(this.titleElement);

    // @ts-ignore legacy compat
    this.element.addEventListener('dblclick', this.dblclickHandler);

    // @ts-ignore legacy compat
    this.workspace.onDidChangeWindowTitle(() => this.updateTitle());
    // @ts-ignore legacy compat
    this.themes.onDidChangeActiveThemes(() => this.updateWindowSheetOffset());

    this.updateTitle();
    this.updateWindowSheetOffset();
  }

  dblclickHandler() {
    // User preference deciding which action to take on a title bar double-click
    switch (
      // @ts-ignore legacy compat
      this.applicationDelegate.getUserDefault(
        'AppleActionOnDoubleClick',
        'string'
      )
    ) {
      case 'Minimize':
        // @ts-ignore legacy compat
        this.applicationDelegate.minimizeWindow();
        break;
      case 'Maximize':
        // @ts-ignore legacy compat
        if (this.applicationDelegate.isWindowMaximized()) {
          // @ts-ignore legacy compat
          this.applicationDelegate.unmaximizeWindow();
        } else {
          // @ts-ignore legacy compat
          this.applicationDelegate.maximizeWindow();
        }
        break;
    }
  }

  updateTitle() {
    // @ts-ignore legacy compat
    this.titleElement.textContent = document.title;
  }

  updateWindowSheetOffset() {
    // macOS-only; no-op when getCurrentWindow() is unavailable
    // @ts-ignore legacy compat
    if (this.applicationDelegate.getCurrentWindow) {
      // @ts-ignore legacy compat
      const win = this.applicationDelegate.getCurrentWindow();
      if (win && typeof win.setSheetOffset === 'function') {
        // @ts-ignore legacy compat
        win.setSheetOffset(this.element.offsetHeight);
      }
    }
  }
};
