// @ts-check
const SelectListView = require('atom-select-list');

module.exports = class ReopenProjectListView {
  constructor(callback) {
    // @ts-ignore legacy compat
    this.callback = callback;
    // @ts-ignore legacy compat
    this.selectListView = new SelectListView({
      emptyMessage: 'No projects in history.',
      itemsClassList: ['mark-active'],
      items: [],
      filterKeyForItem: project => project.name,
      elementForItem: project => {
        let element = document.createElement('li');
        // @ts-ignore legacy compat
        if (project.name === this.currentProjectName) {
          element.classList.add('active');
        }
        element.textContent = project.name;
        return element;
      },
      didConfirmSelection: project => {
        this.cancel();
        // @ts-ignore legacy compat
        this.callback(project.value);
      },
      didCancelSelection: () => {
        this.cancel();
      }
    });
    // @ts-ignore legacy compat
    this.selectListView.element.classList.add('reopen-project');
  }

  get element() {
    // @ts-ignore legacy compat
    return this.selectListView.element;
  }

  dispose() {
    this.cancel();
    // @ts-ignore legacy compat
    return this.selectListView.destroy();
  }

  cancel() {
    // @ts-ignore legacy compat
    if (this.panel != null) {
      // @ts-ignore legacy compat
      this.panel.destroy();
    }
    // @ts-ignore legacy compat
    this.panel = null;
    // @ts-ignore legacy compat
    this.currentProjectName = null;
    // @ts-ignore legacy compat
    if (this.previouslyFocusedElement) {
      // @ts-ignore legacy compat
      this.previouslyFocusedElement.focus();
      // @ts-ignore legacy compat
      this.previouslyFocusedElement = null;
    }
  }

  attach() {
    // @ts-ignore legacy compat
    this.previouslyFocusedElement = document.activeElement;
    // @ts-ignore legacy compat
    if (this.panel == null) {
      // @ts-ignore legacy compat
      this.panel = atom.workspace.addModalPanel({ item: this });
    }
    // @ts-ignore legacy compat
    this.selectListView.focus();
    // @ts-ignore legacy compat
    this.selectListView.reset();
  }

  async toggle() {
    // @ts-ignore legacy compat
    if (this.panel != null) {
      this.cancel();
    } else {
      // @ts-ignore legacy compat
      this.currentProjectName =
        atom.project != null ? this.makeName(atom.project.getPaths()) : null;
      const projects = atom.history
        .getProjects()
        .map(p => ({ name: this.makeName(p.paths), value: p.paths }));
      // @ts-ignore legacy compat
      await this.selectListView.update({ items: projects });
      this.attach();
    }
  }

  makeName(paths) {
    return paths.join(', ');
  }
};
