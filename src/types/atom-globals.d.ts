export {};

declare global {
  interface WindowLoadSettings {
    [key: string]: any;
  }

  interface AtomGlobal {
    inSpecMode?: () => boolean;
    notifications?: any;
    packages?: any;
    config?: any;
    workspace?: any;
  }

  var atom: AtomGlobal | undefined;
}
