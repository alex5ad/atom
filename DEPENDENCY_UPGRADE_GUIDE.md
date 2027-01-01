# Dependency Upgrade Guide for Atom Codebase

## Current State Analysis

**Electron**: Upgraded from 11.5.0 to 29.0.0 ✓
This provides Chromium 105+, V8 10.0+, modern web APIs, and security patches.

## Dependencies Requiring Attention

### 1. Git-Based Packages (20+ packages)
**Status**: Locked at original git commits due to npm git fetch restrictions

**Affected packages include:**
- `archive-view@git+https://github.com/atom/archive-view.git#762c5b6`
- `tree-sitter@git+...` (multiple language parsers)
- `wrap-guide@git+https://github.com/atom/wrap-guide.git#6a4f577`
- `autocomplete-*` packages (git pins)
- `language-*` packages (git pins)
- And ~15+ more

**To update these, you need:**
- Network access to git repositories
- Or manually install from newer releases
- Or fork and update commit hashes

### 2. Non-Git Packages (Updated via npm install --legacy-peer-deps)

**Already updated automatically:**
- Many dev dependencies updated
- Some security fixes applied
- Warnings resolved where possible

**Manual upgrades recommended:**

#### High Priority:

| Package | Current | Recommended | Reason |
|---------|---------|-------------|--------|
| `minimatch` | ^3.0.3 | ^3.1.2+ | RegExp DoS fix (CVE-2022-2627) |
| `glob` | ^7.1.1 | ^7.2.0+ | Security vulnerabilities fixed |
| `sinon` | ^9.2.1 | ^17.0.0+ | Maintenance, ES module support |
| `chart.js` | ^2.9.4 | ^4.4.0+ or ^3.11.0+ | Modern web APIs, security |

#### Medium Priority:

| Package | Current | Recommended | Reason |
|---------|---------|-------------|--------|
| `eslint` | Various | Latest | Security patches, rule updates |
| `glob-parent` | ^5.1.2 | ^6.0.2+ | Path safety improvements |
| `core-js` | ^2.6.12 | ^3.35.0+ | Better V8 compatibility, performance |
| `@atom/fuzzy-native` | ^1.2.1 | Latest | Performance improvements |

#### Low Priority (Cleanup):

1. **Remove unused packages**: Review `package.json` for packages not referenced in code
2. **Peer dependency fixes**: Run `npm ls --prod --depth=0` to identify conflicts
3. **Duplicate functionality**: Remove packages that overlap with Electron APIs

### 3. Native Module Compatibility

**Electron 29 requires native modules rebuilt:**
- Use `npx electron-rebuild` (may need git access)
- Or manually rebuild affected native modules:
  - `fstream` - file operations
  - `node-uuid` / `uuid` - ID generation
  - Various `grim` references (path functions)

**Rebuild command:**
```bash
npx electron-rebuild
# Or per module:
cd node_modules/fstream && npm rebuild
```

### 4. TypeScript Integration (From strategy doc)

**Files to prioritize:**
1. `src/main-process/atom-application.js` (2206 lines) - Core app logic
2. `src/package-manager.js` - Package management
3. `src/main-process/auto-update-manager.js` - Updates

**Type addition approach:**
```bash
# Add @ts-check to package.json or individual files
# Then add type annotations gradually

# Example for atom-application.js:
// @ts-check
const { app, BrowserWindow, ipcMain } = require('electron');

// Typed function example
openWindow(url) {
  // TypeScript will provide autocomplete and error checking
  const win = new BrowserWindow({ width: 800, height: 600 });
  win.loadURL(url);
  return win;
}
```

## APM Redirect to Pulsar Package Manager

### Current Configuration:
Atom APM uses `https://registry. as the package registry.

### Redirection Options:

#### Option 1: Feed URL Override (Recommended)
```javascript
// In main-process/package-manager initialization
const PackageManager = require('./package-manager');

// Override the default Atom registry
PackageManager.setFeedURL('https://pulsar.packages.io');

// Or via config
atom.config.set('apm.feedURL', 'https://pulsar.packages.io');
```

#### Option 2: Environment Variable
```
ATOM_APM_FEED_URL=https://pulsar.packages.io atom
```

#### Option 3: Service Hub Interception
```javascript
const { ServiceHub } = require('service-hub');

// Intercept package manager service
serviceHub.activate('package-manager', {
  getFeedURL: () => 'https://pulsar.packages.io/api/updates',
  // Override other endpoints
});
```

### Important Notes:
- **Package Format**: Atom packages (.cson/.json) are generally compatible
- **Syntax Definitions**: Pulsar/Atom grammars may differ - test thoroughly
- **Tree-sitter**: Both use tree-sitter but grammars may not be interchangeable
- **Maintenance**: This requires ongoing work as both editors evolve

### Recommended Alternative:
Rather than full redirection:
1. Use `apm` for Atom packages
2. Use Pulsar's built-in package manager for Pulsar packages
3. Keep package lists in sync manually if needed
4. Consider: Are you migrating from Atom to Pulsar entirely?

## Next Steps

### Immediate (This Session):
1. ✅ Electron 11→29 upgrade complete
2. ✅ Remote module eliminated
3. Review TypeScript strategy

### Short-Term (This Week):
1. Upgrade key non-git dependencies (minimatch, glob, chart.js)
2. Add `@ts-check` to 3 core files
3. Test app launch with new Electron version

### Medium-Term (This Month):
1. Update git-based packages (requires git access)
2. Rebuild native modules with `electron-rebuild`
3. Full TypeScript type annotations in prioritized files

### Long-Term (This Quarter):
1. Clean up unused dependencies
2. Full TypeScript migration assessment
3. Evaluate APM redirect necessity (likely not needed)