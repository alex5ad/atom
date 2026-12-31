// @ts-check
const { Emitter, CompositeDisposable } = require('event-kit');

// Extended: History manager for remembering which projects have been opened.
//
// An instance of this class is always available as the `atom.history` global.
//
// The project history is used to enable the 'Reopen Project' menu.
class HistoryManager {
  constructor({ project, commands, stateStore }) {
    // @ts-ignore legacy compat
    this.stateStore = stateStore;
    // @ts-ignore legacy compat
    this.emitter = new Emitter();
    // @ts-ignore legacy compat
    this.projects = [];
    // @ts-ignore legacy compat
    this.disposables = new CompositeDisposable();
    // @ts-ignore legacy compat
    this.disposables.add(
      commands.add(
        'atom-workspace',
        { 'application:clear-project-history': this.clearProjects.bind(this) },
        false
      )
    );
    // @ts-ignore legacy compat
    this.disposables.add(
      // @ts-ignore legacy compat
      project.onDidChangePaths(projectPaths => this.addProject(projectPaths))
    );
  }

  destroy() {
    // @ts-ignore legacy compat
    this.disposables.dispose();
  }

  // Public: Obtain a list of previously opened projects.
  //
  // Returns an {Array} of {HistoryProject} objects, most recent first.
  getProjects() {
    // @ts-ignore legacy compat
    return this.projects.map(p => new HistoryProject(p.paths, p.lastOpened));
  }

  // Public: Clear all projects from the history.
  //
  // Note: This is not a privacy function - other traces will still exist,
  // e.g. window state.
  //
  // Return a {Promise} that resolves when the history has been successfully
  // cleared.
  async clearProjects() {
    // @ts-ignore legacy compat
    this.projects = [];
    await this.saveState();
    this.didChangeProjects();
  }

  // Public: Invoke the given callback when the list of projects changes.
  //
  // * `callback` {Function}
  //
  // Returns a {Disposable} on which `.dispose()` can be called to unsubscribe.
  onDidChangeProjects(callback) {
    // @ts-ignore legacy compat
    return this.emitter.on('did-change-projects', callback);
  }

  didChangeProjects(args = { reloaded: false }) {
    // @ts-ignore legacy compat
    this.emitter.emit('did-change-projects', args);
  }

  async addProject(paths, lastOpened) {
    if (paths.length === 0) return;

    let project = this.getProject(paths);
    if (!project) {
      // @ts-ignore legacy compat
      project = new HistoryProject(paths);
      // @ts-ignore legacy compat
      this.projects.push(project);
    }
    project.lastOpened = lastOpened || new Date();
    // @ts-ignore legacy compat
    this.projects.sort((a, b) => b.lastOpened - a.lastOpened);

    await this.saveState();
    this.didChangeProjects();
  }

  async removeProject(paths) {
    if (paths.length === 0) return;

    let project = this.getProject(paths);
    if (!project) return;

    // @ts-ignore legacy compat
    let index = this.projects.indexOf(project);
    // @ts-ignore legacy compat
    this.projects.splice(index, 1);

    await this.saveState();
    this.didChangeProjects();
  }

  getProject(paths) {
    // @ts-ignore legacy compat
    for (let i = 0; i < this.projects.length; i++) {
      // @ts-ignore legacy compat
      if (arrayEquivalent(paths, this.projects[i].paths)) {
        // @ts-ignore legacy compat
        return this.projects[i];
      }
    }

    return null;
  }

  async loadState() {
    // @ts-ignore legacy compat
    const history = await this.stateStore.load('history-manager');
    if (history && history.projects) {
      // @ts-ignore legacy compat
      this.projects = history.projects
        .filter(p => Array.isArray(p.paths) && p.paths.length > 0)
        .map(p => new HistoryProject(p.paths, new Date(p.lastOpened)));
      this.didChangeProjects({ reloaded: true });
    } else {
      // @ts-ignore legacy compat
      this.projects = [];
    }
  }

  async saveState() {
    // @ts-ignore legacy compat
    const projects = this.projects.map(p => ({
      paths: p.paths,
      lastOpened: p.lastOpened
    }));
    // @ts-ignore legacy compat
    await this.stateStore.save('history-manager', { projects });
  }
}

function arrayEquivalent(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

class HistoryProject {
  constructor(paths, lastOpened) {
    this.paths = paths;
    this.lastOpened = lastOpened || new Date();
  }

  set paths(paths) {
    // @ts-ignore legacy compat
    this._paths = paths;
  }
  get paths() {
    // @ts-ignore legacy compat
    return this._paths;
  }

  set lastOpened(lastOpened) {
    // @ts-ignore legacy compat
    this._lastOpened = lastOpened;
  }
  get lastOpened() {
    // @ts-ignore legacy compat
    return this._lastOpened;
  }
}

module.exports = { HistoryManager, HistoryProject };
