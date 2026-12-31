export {};

declare global {
  interface WindowLoadSettings {
    appVersion?: string;
    atomHome?: string;
    devMode?: boolean;
    safeMode?: boolean;
    resourcePath?: string;
    windowInitializationScript?: string;
    [key: string]: any;
  }

  interface AtomIpcMessage {
    channel: string;
    [key: string]: any;
  }

  interface AtomGlobal {
    inSpecMode?: () => boolean;
    inDevMode?: () => boolean;
    getVersion?: () => string;
    notifications?: any;
    packages?: any;
    config?: any;
    workspace?: any;
    commands?: any;
    keymaps?: any;
    themes?: any;
    styles?: any;
    menus?: any;
    contextMenu?: any;
    clipboard?: any;
    grammars?: any;
    project?: any;
    history?: any;
    tooltips?: any;
    views?: any;
    deserializers?: any;
    applicationDelegate?: any;
  }

  var atom: AtomGlobal | undefined;
}
