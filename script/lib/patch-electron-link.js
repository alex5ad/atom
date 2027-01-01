'use strict';

// electron-link 0.6.0 asserts when it encounters a destructuring ASSIGNMENT
// from require(), e.g. `({ a, b } = require('m'))` or `([a, b] = require('m'))`
// (file-require-transform.js: replaceAssignmentOrDeclarationWithLazyFunction
// asserts that the assignment target is an Identifier). Such assignments occur
// in Atom source (src/text-mate-language-mode.js, src/main-process/auto-update-manager.ts)
// and in dependencies (plist, xmlbuilder).
//
// This module patches the installed electron-link copy at build time to:
//   1. rewrite those assignments into a temporary declaration plus plain
//      assignments, so the existing lazy-require machinery can handle them;
//   2. guard the lazy-getter conversion so a reference that is only the object
//      of a property access (`target = temp.prop`) does not incorrectly create
//      a getter for `target`.
//
// The patch is idempotent (marked) and is applied before electron-link is
// loaded by script/lib/generate-startup-snapshot.js.

const fs = require('fs');
const path = require('path');

const MARKER = '// ATOM: support destructuring assignments from require() (electron-link 0.6.0 assert workaround)';

const METHOD_ANCHOR = '  replaceDeferredRequiresWithLazyFunctions () {';
const CALL_ANCHOR = "    this.lazyRequireFunctionsByVariableName = new Map()\n    this.replaceDeferredRequiresWithLazyFunctions()";

const OLD_BLOCK = `          if (isTopLevelASTPath(astPath) && self.isReferenceToLazyRequire(astPath)) {
            astPath.replace(b.callExpression(b.identifier(self.lazyRequireFunctionsByVariableName.get(astPath.node.name)), []))
            self.replaceAssignmentOrDeclarationWithLazyFunction(astPath)
            foundReferenceToLazyRequire = true
            this.abort()
          } else {`;

const GUARD_BLOCK = `          if (isTopLevelASTPath(astPath) && self.isReferenceToLazyRequire(astPath)) {
            const originalNode = astPath.node
            const parentNode = astPath.parent.node
            const isDirectLazyUse =
              (parentNode.type === 'AssignmentExpression' && parentNode.right === originalNode) ||
              (parentNode.type === 'VariableDeclarator' && parentNode.init === originalNode)
            astPath.replace(b.callExpression(b.identifier(self.lazyRequireFunctionsByVariableName.get(astPath.node.name)), []))
            if (isDirectLazyUse) self.replaceAssignmentOrDeclarationWithLazyFunction(astPath)
            foundReferenceToLazyRequire = true
            this.abort()
          } else {`;

const METHOD_BODY = `  replaceDestructuringAssignmentsWithTemporaries () {
    // Rewrite \`({ a, b } = require('m'))\` / \`([a, b] = require('m'))\` into a
    // temporary declaration plus plain assignments so the existing lazy-require
    // machinery handles them (electron-link 0.6.0 asserts on the assignment
    // form in replaceAssignmentOrDeclarationWithLazyFunction).
    const self = this
    let counter = 0
    const usedNames = new Set()
    recast.types.visit(this.ast, {
      visitIdentifier (path) { usedNames.add(path.node.name); return false }
    })
    recast.types.visit(this.ast, {
      visitAssignmentExpression (path) {
        const node = path.node
        if (node.operator !== '=') { this.traverse(path); return }
        const left = node.left
        if (left.type !== 'ObjectPattern' && left.type !== 'ArrayPattern') { this.traverse(path); return }
        const right = node.right
        if (right.type !== 'CallExpression' || right.callee.name !== 'require' ||
            right.arguments.length !== 1 || right.arguments[0].type !== 'Literal') { this.traverse(path); return }
        if (path.parent.node.type !== 'ExpressionStatement') { this.traverse(path); return }
        let tempName
        do { tempName = '__atomLazy' + counter++ } while (usedNames.has(tempName))
        usedNames.add(tempName)
        const statements = [b.variableDeclaration('const', [b.variableDeclarator(b.identifier(tempName), right)])]
        if (left.type === 'ObjectPattern') {
          for (const property of left.properties) {
            if ((property.type !== 'Property' && property.type !== 'ObjectProperty') || property.computed ||
                property.key.type !== 'Identifier' || property.value.type !== 'Identifier') {
              throw new Error('Unsupported destructuring assignment in ' + self.options.filePath)
            }
            statements.push(b.expressionStatement(b.assignmentExpression('=', b.identifier(property.key.name), b.memberExpression(b.identifier(tempName), b.identifier(property.key.name)))))
          }
        } else {
          let index = 0
          for (const element of left.elements) {
            if (!element || element.type !== 'Identifier') throw new Error('Unsupported array destructuring assignment in ' + self.options.filePath)
            statements.push(b.expressionStatement(b.assignmentExpression('=', b.identifier(element.name), b.memberExpression(b.identifier(tempName), b.literal(index)))))
            index++
          }
        }
        const statementPath = path.parent
        statementPath.insertBefore(...statements)
        statementPath.replace()
        return false
      }
    })
  }

  replaceDeferredRequiresWithLazyFunctions () {`;

function patchSource(source) {
  if (source.includes(MARKER)) return source;
  if (!source.includes(METHOD_ANCHOR) || !source.includes(CALL_ANCHOR)) {
    throw new Error('patch-electron-link: unsupported electron-link version (anchors not found; expected 0.6.0)');
  }
  let out = source.replace(METHOD_ANCHOR, MARKER + '\n' + METHOD_BODY);
  out = out.replace(
    CALL_ANCHOR,
    "    this.lazyRequireFunctionsByVariableName = new Map()\n    this.replaceDestructuringAssignmentsWithTemporaries()\n    this.replaceDeferredRequiresWithLazyFunctions()"
  );
  if (out.includes(GUARD_BLOCK)) return out;
  if (!source.includes(OLD_BLOCK)) {
    throw new Error('patch-electron-link: unsupported electron-link version (while-loop anchor not found; expected 0.6.0)');
  }
  out = out.replace(OLD_BLOCK, GUARD_BLOCK);
  return out;
}

function patchFile(file) {
  const source = fs.readFileSync(file, 'utf8');
  if (source.includes(MARKER)) return false;
  const patched = patchSource(source);
  fs.writeFileSync(file, patched);
  console.log('patched electron-link destructuring-assignment support:', file);
  return true;
}

function patchElectronLink() {
  const candidates = new Set();
  const add = file => {
    try { candidates.add(fs.realpathSync(file)); } catch (e) { candidates.add(file); }
  };
  try {
    add(path.join(path.dirname(require.resolve('electron-link')), 'lib', 'file-require-transform.js'));
  } catch (e) { /* not installed; build will fail later if needed */ }
  add(path.join(__dirname, '..', 'node_modules', 'electron-link', 'lib', 'file-require-transform.js'));
  add(path.join(__dirname, '..', '..', 'node_modules', 'electron-link', 'lib', 'file-require-transform.js'));

  let patched = 0;
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    try {
      if (patchFile(file)) patched++;
    } catch (e) {
      throw new Error('patch-electron-link: failed to patch ' + file + ': ' + e.message);
    }
  }
  if (patched === 0) {
    console.log('patch-electron-link: electron-link not found, skipping');
  }
  return patched;
}

// electron-link 0.6.0 transforms modules with acorn 8.x at ecmaVersion 2020
// (see file-require-transform.js), and the resulting startup script is minified
// by terser 3.x, whose parser only accepts syntax through ES2019: it rejects
// optional chaining (?.), nullish coalescing (??), BigInt, numeric separators,
// ES2021 logical assignment, and ES2022 class fields/static blocks. Any module
// that fails the common denominator (ES2019) would therefore either abort the
// transform or break snapshot minification, so detect those up front with
// acorn 8.x at ecmaVersion 2019 and exclude them from the snapshot (they are
// required at runtime instead). This is a pure pre-check: any file it includes
// also passes both the transform's parse and terser's parse, so it cannot
// introduce new failures. (ast-types/recast failures on otherwise-parseable
// files were verified to be confined to dev/test tooling not in the app bundle.)
let cachedAcorn = null;
let acornLookupTried = false;
const syntaxCheckCache = new Map();

function getAcorn() {
  if (acornLookupTried) return cachedAcorn;
  acornLookupTried = true;
  const bases = [];
  const addBase = base => { if (base) bases.push(base); };
  try {
    const electronLinkDir = path.dirname(require.resolve('electron-link'));
    // Resolve acorn the same way electron-link's recast parser does, so the
    // syntax check uses the identical parser/version as the transform.
    const recastParser = require.resolve('recast/parsers/acorn', {
      paths: [path.join(electronLinkDir, 'lib')]
    });
    addBase(path.dirname(recastParser));
    addBase(path.join(electronLinkDir, 'lib'));
    addBase(electronLinkDir);
  } catch (e) { /* electron-link not installed */ }
  addBase(path.join(__dirname, '..', 'node_modules'));
  addBase(path.join(__dirname, '..', '..', 'node_modules'));
  for (const base of bases) {
    try {
      cachedAcorn = require(require.resolve('acorn', { paths: [base] }));
      break;
    } catch (e) { /* try next base */ }
  }
  return cachedAcorn;
}

function hasUnsupportedSyntax(filePath) {
  // Only .js is parsed by the transform; .json is wrapped into a module
  // assignment (valid JS) before parsing, so it is not checked here.
  if (path.extname(filePath) !== '.js') return false;
  if (syntaxCheckCache.has(filePath)) return syntaxCheckCache.get(filePath);
  let result = false;
  const acorn = getAcorn();
  if (acorn) {
    let source;
    try {
      source = fs.readFileSync(filePath, 'utf8');
    } catch (e) {
      source = undefined; // can't read; let the transform surface the error
    }
    if (source !== undefined) {
      try {
        acorn.parse(source, { ecmaVersion: 2019, sourceType: 'script' });
        result = false;
      } catch (e) {
        result = true;
      }
    }
  }
  syntaxCheckCache.set(filePath, result);
  return result;
}

module.exports = patchElectronLink;
module.exports.patchElectronLink = patchElectronLink;
module.exports.hasUnsupportedSyntax = hasUnsupportedSyntax;
module.exports.getAcorn = getAcorn;

// Exposed for tests.
module.exports.patchSource = patchSource;