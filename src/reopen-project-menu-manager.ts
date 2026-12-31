// @ts-check
const { CompositeDisposable } = require('event-kit');
const path = require('path');

module.exports = class ReopenProjectMenuManager {
  constructor({ menu, commands, history, config, open }) {
    // @ts-ignore legacy compat
    this.menuManager = menu;
    // @ts-ignore legacy compat
    this.historyManager = history;
    // @ts-ignore legacy compat
    this.config = config;
    // @ts-ignore legacy compat
    this.open = open;
    // @ts-ignore legacy compat
    this.projects = [];

    // @ts-ignore legacy compat
    this.subscriptions = new CompositeDisposable();
    // @ts-ignore legacy compat
    this.subscriptions.add(
      history.onDidChangeProjects(this.update.bind(this)),
      config.onDidChange(
        'core.reopenProjectMenuCount',
        ({ oldValue, newValue }) => {
          this.update();
        }
      ),
      commands.add('atom-workspace', {
        'application:reopen-project': this.reopenProjectCommand.bind(this)
      })
    );

    this.applyWindowsJumpListRemovals();
  }

  reopenProjectCommand(e) {
    if (e.detail != null && e.detail.index != null) {
      // @ts-ignore legacy compat
      this.open(this.projects[e.detail.index].paths);
    } else {
      this.createReopenProjectListView();
    }
  }

  createReopenProjectListView() {
    // @ts-ignore legacy compat
    if (this.reopenProjectListView == null) {
      const ReopenProjectListView = require('./reopen-project-list-view');
      // @ts-ignore legacy compat
      this.reopenProjectListView = new ReopenProjectListView(paths => {
        if (paths != null) {
          // @ts-ignore legacy compat
          this.open(paths);
        }
      });
    }
    // @ts-ignore legacy compat
    this.reopenProjectListView.toggle();
  }

  update() {
    this.disposeProjectMenu();
    // @ts-ignore legacy compat
    this.projects = this.historyManager
      .getProjects()
      // @ts-ignore legacy compat
      .slice(0, this.config.get('core.reopenProjectMenuCount'));
    // @ts-ignore legacy compat
    const newMenu = ReopenProjectMenuManager.createProjectsMenu(this.projects);
    // @ts-ignore legacy compat
    this.lastProjectMenu = this.menuManager.add([newMenu]);
    this.updateWindowsJumpList();
  }

  static taskDescription(paths) {
    return paths
      .map(path => `${ReopenProjectMenuManager.betterBaseName(path)} (${path})`)
      .join(' ');
  }

  // Windows users can right-click Atom taskbar and remove project from the jump list.
  // We have to honor that or the group stops working. As we only get a partial list
  // each time we remove them from history entirely.
  async applyWindowsJumpListRemovals() {
    if (process.platform !== 'win32') return;
    // @ts-ignore legacy compat
    if (this.app === undefined) {
      // @ts-ignore legacy compat
      this.app = null; // Windows jump list handled by main process
    }

    // @ts-ignore legacy compat
    const removed = ipcRenderer.sendSync('get-jump-list-removed-items');
    if (removed.length === 0) return;
    // @ts-ignore legacy compat
    for (let project of this.historyManager.getProjects()) {
      if (
        removed.includes(
          ReopenProjectMenuManager.taskDescription(project.paths)
        )
      ) {
        // @ts-ignore legacy compat
        await this.historyManager.removeProject(project.paths);
      }
    }
  }

  updateWindowsJumpList() {
    if (process.platform !== 'win32') return;
    // @ts-ignore legacy compat
    if (this.app === undefined) {
      // @ts-ignore legacy compat
      this.app = null; // Windows jump list handled by main process
    }

    // @ts-ignore legacy compat
    ipcRenderer.send('set-jump-list', [
      {
        type: 'custom',
        name: 'Recent Projects',
        // @ts-ignore legacy compat
        items: this.projects.map(project => ({
          type: 'task',
          title: project.paths
            .map(ReopenProjectMenuManager.betterBaseName)
            .join(', '),
          description: ReopenProjectMenuManager.taskDescription(project.paths),
          program: process.execPath,
          args: project.paths.map(path => `"${path}"`).join(' '),
          iconPath: path.join(
            path.dirname(process.execPath),
            'resources',
            'cli',
            'folder.ico'
          ),
          iconIndex: 0
        }))
      },
      { type: 'recent' },
      {
        items: [
          {
            type: 'task',
            title: 'New Window',
            program: process.execPath,
            args: '--new-window',
            description: 'Opens a new Atom window'
          }
        ]
      }
    ]);
  }

  dispose() {
    // @ts-ignore legacy compat
    this.subscriptions.dispose();
    this.disposeProjectMenu();
    // @ts-ignore legacy compat
    if (this.reopenProjectListView != null) {
      // @ts-ignore legacy compat
      this.reopenProjectListView.dispose();
    }
  }

  disposeProjectMenu() {
    // @ts-ignore legacy compat
    if (this.lastProjectMenu) {
      // @ts-ignore legacy compat
      this.lastProjectMenu.dispose();
      // @ts-ignore legacy compat
      this.lastProjectMenu = null;
    }
  }

  static createProjectsMenu(projects) {
    return {
      label: 'File',
      id: 'File',
      submenu: [
        {
          label: 'Reopen Project',
          id: 'Reopen Project',
          submenu: projects.map((project, index) => ({
            label: this.createLabel(project),
            command: 'application:reopen-project',
            commandDetail: { index: index, paths: project.paths }
          }))
        }
      ]
    };
  }

  static createLabel(project) {
    return project.paths.length === 1
      ? project.paths[0]
      : project.paths.map(this.betterBaseName).join(', ');
  }

  static betterBaseName(directory) {
    // Handles Windows roots better than path.basename which returns '' for 'd:' and 'd:\'
    const match = directory.match(/^([a-z]:)[\\]?$/i);
    return match ? match[1] + '\\' : path.basename(directory);
  }
};
