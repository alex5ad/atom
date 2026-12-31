#!/bin/bash
# Patches third-party native addons so they compile against Electron 29 / V8 10+ / GCC 14.
# Run after `npm install --legacy-peer-deps --ignore-scripts` and before `npx electron-rebuild`.

set -e
cd "$(dirname "$0")/.."

# Cross-platform helpers (Linux/macOS/Windows Git Bash)
PYTHON=python3
command -v python3 >/dev/null 2>&1 || PYTHON=python
sedi() {
  if sed --version >/dev/null 2>&1; then
    sed -i "$@"
  else
    sed -i '' "$@"
  fi
}

echo "==> Upgrading nan to 2.30.0 (V8 10+ support)"
if [ -d node_modules/nan ]; then
  npm install nan@2.30.0 --legacy-peer-deps --ignore-scripts --no-save > /dev/null 2>&1 || true
fi
# Replace any old nested nan copies
for d in $(find node_modules -path "*/node_modules/nan/package.json" 2>/dev/null | xargs -r dirname); do
  rm -rf "$d"
  cp -r node_modules/nan "$d"
done
# Also patch script/node_modules nan if present
if [ -d script/node_modules ]; then
  for d in $(find script/node_modules -path "*/node_modules/nan/package.json" 2>/dev/null | xargs -r dirname); do
    rm -rf "$d"
    cp -r node_modules/nan "$d"
  done
  # ensure top-level script nan too
  if [ -d script/node_modules/nan ] && [ -d node_modules/nan ]; then
    rm -rf script/node_modules/nan
    cp -r node_modules/nan script/node_modules/nan
  fi
fi

echo "==> @atom/fuzzy-native: add <cstdint>"
sedi 's/#include <memory>/#include <cstdint>\n#include <memory>/' \
  node_modules/@atom/fuzzy-native/src/MatcherBase.h

echo "==> @atom/fuzzy-native: V8/Electron 29 context-aware init (hyphen-safe module name)"
$PYTHON - <<'PYEOF'
import re, os
p = 'node_modules/@atom/fuzzy-native/src/binding.cpp'
if os.path.exists(p):
    c = open(p).read()
    if 'NODE_MODULE_CONTEXT_AWARE(fuzzy_native' in c:
        print('fuzzy-native init already patched')
    else:
        m = re.search(r'NODE_MODULE_INIT\(/\*[^*]*\*/\)\s*\{\s*([A-Za-z0-9_:]+)\(exports\);\s*\}', c)
        if m:
            fn = m.group(1)
            repl = """static void InitContext(v8::Local<v8::Object> exports,
                        v8::Local<v8::Value> module,
                        v8::Local<v8::Context> context,
                        void* priv) {
  %s(exports);
}
NODE_MODULE_CONTEXT_AWARE(fuzzy_native, InitContext)""" % fn
            c = c[:m.start()] + repl + c[m.end():]
            open(p,'w').write(c)
            print('patched fuzzy-native init (%s)' % fn)
        else:
            print('fuzzy-native init pattern not found (skipped)')
PYEOF

echo "==> @atom/watcher: replace removed v8::ArrayBuffer::Contents / external-memory New()"
$PYTHON - <<'PYEOF'
p = 'node_modules/@atom/watcher/src/nan/functional_callback.cpp'
c = open(p).read()
if 'do not delete' not in c:
    c = c.replace('using Contents = v8::ArrayBuffer::Contents;\n', '')
    c = c.replace('Contents cb_contents = cb_array->GetContents();', 'auto cb_contents = cb_array->GetBackingStore();')
    c = c.replace('cb_contents.Data()', 'cb_contents->Data()')
    c = c.replace('cb_contents.ByteLength()', 'cb_contents->ByteLength()')
    c = c.replace("  Local<ArrayBuffer> fn_addr =\n    ArrayBuffer::New(Isolate::GetCurrent(), static_cast<void *>(payload), sizeof(FnCallback *));",
"  intptr_t payload_val = reinterpret_cast<intptr_t>(&fn);\n\n  Local<ArrayBuffer> fn_addr =\n    ArrayBuffer::New(Isolate::GetCurrent(), sizeof(intptr_t));\n  memcpy(fn_addr->GetBackingStore()->Data(), &payload_val, sizeof(intptr_t));")
    c = c.replace('delete payload;', '// Backing store is owned by the ArrayBuffer (V8 10+); do not delete.')
    open(p, 'w').write(c)
    print('patched watcher')
else:
    print('watcher already patched')
PYEOF

echo "==> git-utils/libgit2 zlib: fix fdopen macro conflict on modern macOS"
$PYTHON - <<'PYEOF'
import os
for root,dirs,files in os.walk('node_modules'):
    for fn in files:
        if fn != 'zutil.h': continue
        path=os.path.join(root,fn)
        if 'zlib' not in path: continue
        try: c=open(path).read()
        except: continue
        if '#        define fdopen(fd,mode) NULL /* No fdopen() */' in c:
            c=c.replace("#        define fdopen(fd,mode) NULL /* No fdopen() */", "/* fdopen provided by modern SDK */")
            open(path,'w').write(c)
            print('patched', path)
PYEOF

echo "==> superstring: <cstdint> + V8 BackingStore (all copies)"
$PYTHON - <<'PYEOF'
import os
for root,dirs,files in os.walk('node_modules'):
    depth=root.replace('node_modules','').count(os.sep)
    if depth>8: continue
    for fn in files:
        if fn not in ('regex.h','text-buffer-wrapper.cc','encoding-conversion.cc'): continue
        path=os.path.join(root,fn)
        if 'superstring' not in path: continue
        try: c=open(path).read()
        except: continue
        orig=c
        if fn=='regex.h' and '<cstdint>' not in c:
            c=c.replace('#include "optional.h"', '#include <cstdint>\n#include "optional.h"',1)
            if '<cstdint>' not in c:
                c=c.replace('#include <string>', '#include <cstdint>\n#include <string>',1)
        if fn=='text-buffer-wrapper.cc':
            c=c.replace('buffer->GetContents().Data()', 'buffer->GetBackingStore()->Data()')
            c=c.replace('positions_buffer->GetContents().Data()', 'positions_buffer->GetBackingStore()->Data()')
            c=c.replace("callback->CreationContext()->Global()", "callback->GetCreationContext().ToLocalChecked()->Global()")
            c=c.replace('buffer_data->GetContents().Data()', 'buffer_data->GetBackingStore()->Data()')
            c=c.replace('length = buffer->GetContents().ByteLength()', 'length = buffer->GetBackingStore()->ByteLength()')
            c=c.replace('length = buffer_data->GetContents().ByteLength()', 'length = buffer_data->GetBackingStore()->ByteLength()')
        if fn=='encoding-conversion.cc':
            c=c.replace('if (data) iconv_close(data);', 'if (data) iconv_close(reinterpret_cast<iconv_t>(data));')
            c=c.replace('auto converter = static_cast<iconv_t *>(data);', 'auto converter = reinterpret_cast<iconv_t>(data);')
        if c!=orig:
            open(path,'w').write(c)
            print('patched', path)
PYEOF

echo "==> oniguruma: modern C function pointer prototypes"
$PYTHON - <<'PYEOF'
p = 'node_modules/oniguruma/deps/onig/st.h'
c = open(p).read()
c = c.replace('int (*compare)();', 'int (*compare)(st_data_t, st_data_t);')
c = c.replace('int (*hash)();', 'int (*hash)(st_data_t);')
c = c.replace('int st_foreach _((st_table *, int (*)(ANYARGS), st_data_t));',
              'int st_foreach _((st_table *, int (*)(st_data_t, st_data_t, st_data_t), st_data_t));')
open(p, 'w').write(c)

p = 'node_modules/oniguruma/deps/onig/st.c'
c = open(p).read()
c = c.replace('    int (*func)();', '    int (*func)(st_data_t, st_data_t, st_data_t);')
open(p, 'w').write(c)
PYEOF

echo "==> tree-sitter: fetch missing submodule + V8 BackingStore / GetCreationContext"
if [ ! -f node_modules/tree-sitter/vendor/tree-sitter/lib/src/lib.c ]; then
  git clone --depth 1 --branch 0.17.1 https://github.com/tree-sitter/tree-sitter.git \
    node_modules/tree-sitter/vendor/tree-sitter
fi
$PYTHON - <<'PYEOF'
p = 'node_modules/tree-sitter/src/conversions.cc'
c = open(p).read()
c = c.replace(
  '''  point_transfer_buffer = static_cast<uint32_t *>(malloc(2 * sizeof(uint32_t)));
  auto js_point_transfer_buffer = ArrayBuffer::New(Isolate::GetCurrent(), point_transfer_buffer, 2 * sizeof(uint32_t));''',
  '''  auto js_point_transfer_buffer = ArrayBuffer::New(Isolate::GetCurrent(), 2 * sizeof(uint32_t));
  point_transfer_buffer = static_cast<uint32_t *>(js_point_transfer_buffer->GetBackingStore()->Data());''')
open(p, 'w').write(c)

p = 'node_modules/tree-sitter/src/logger.cc'
c = open(p).read().replace('fn->CreationContext()->Global()', 'fn->GetCreationContext().ToLocalChecked()->Global()')
open(p, 'w').write(c)

p = 'node_modules/tree-sitter/src/node.cc'
c = open(p).read()
old_orig = """    if (transfer_buffer) {
      free(transfer_buffer);
    }
    transfer_buffer_length = new_length;
    transfer_buffer = static_cast<uint32_t *>(malloc(transfer_buffer_length * sizeof(uint32_t)));
    auto js_transfer_buffer = ArrayBuffer::New(Isolate::GetCurrent(), transfer_buffer, transfer_buffer_length * sizeof(uint32_t));"""
new_fixed = """    transfer_buffer_length = new_length;
    auto js_transfer_buffer = ArrayBuffer::New(Isolate::GetCurrent(), transfer_buffer_length * sizeof(uint32_t));
    transfer_buffer = static_cast<uint32_t *>(js_transfer_buffer->GetBackingStore()->Data());"""
if old_orig in c:
    c = c.replace(old_orig, new_fixed)
bad = """    if (transfer_buffer) {
      free(transfer_buffer);
    }
    transfer_buffer_length = new_length;
    auto js_transfer_buffer = ArrayBuffer::New(Isolate::GetCurrent(), transfer_buffer_length * sizeof(uint32_t));
    transfer_buffer = static_cast<uint32_t *>(js_transfer_buffer->GetBackingStore()->Data());"""
if bad in c:
    c = c.replace(bad, new_fixed)
if '#include <memory>' not in c:
    c = c.replace('#include <v8.h>', '#include <memory>\n#include <v8.h>', 1)
open(p, 'w').write(c)

p = 'node_modules/tree-sitter/src/logger.cc'
c = open(p).read().replace('fn->CreationContext()->Global()', 'fn->GetCreationContext().ToLocalChecked()->Global()')
open(p, 'w').write(c)

p = 'node_modules/tree-sitter/src/node.cc'
c = open(p).read()
old_orig = """    if (transfer_buffer) {
      free(transfer_buffer);
    }
    transfer_buffer_length = new_length;
    transfer_buffer = static_cast<uint32_t *>(malloc(transfer_buffer_length * sizeof(uint32_t)));
    auto js_transfer_buffer = ArrayBuffer::New(Isolate::GetCurrent(), transfer_buffer, transfer_buffer_length * sizeof(uint32_t));"""
new_fixed = """    transfer_buffer_length = new_length;
    std::unique_ptr<v8::BackingStore> backing = v8::ArrayBuffer::NewBackingStore(
        v8::Isolate::GetCurrent(),
        transfer_buffer_length * sizeof(uint32_t));
    transfer_buffer = static_cast<uint32_t *>(backing->Data());
    auto js_transfer_buffer = v8::ArrayBuffer::New(v8::Isolate::GetCurrent(), std::move(backing));"""
if old_orig in c:
    c = c.replace(old_orig, new_fixed)
bad = """    if (transfer_buffer) {
      free(transfer_buffer);
    }
    transfer_buffer_length = new_length;
    auto js_transfer_buffer = ArrayBuffer::New(Isolate::GetCurrent(), transfer_buffer_length * sizeof(uint32_t));
    transfer_buffer = static_cast<uint32_t *>(js_transfer_buffer->GetBackingStore()->Data());"""
if bad in c:
    c = c.replace(bad, new_fixed)
if '#include <memory>' not in c:
    c = c.replace('#include <v8.h>', '#include <memory>\n#include <v8.h>', 1)
open(p, 'w').write(c)

p = 'node_modules/tree-sitter/src/logger.cc'
c = open(p).read().replace('fn->CreationContext()->Global()', 'fn->GetCreationContext().ToLocalChecked()->Global()')
open(p, 'w').write(c)

p = 'node_modules/tree-sitter/src/node.cc'
c = open(p).read()
old2 = '''    if (transfer_buffer) {
      free(transfer_buffer);
    }
    transfer_buffer_length = new_length;
    transfer_buffer = static_cast<uint32_t *>(malloc(transfer_buffer_length * sizeof(uint32_t)));
    auto js_transfer_buffer = ArrayBuffer::New(Isolate::GetCurrent(), transfer_buffer, transfer_buffer_length * sizeof(uint32_t));'''
new2 = '''    transfer_buffer_length = new_length;
    transfer_buffer = static_cast<uint32_t *>(malloc(transfer_buffer_length * sizeof(uint32_t)));
    auto backing = v8::ArrayBuffer::NewBackingStore(
        transfer_buffer,
        transfer_buffer_length * sizeof(uint32_t),
        [](void* data, size_t, void*) { free(data); },
        nullptr);
    auto js_transfer_buffer = v8::ArrayBuffer::New(Isolate::GetCurrent(), std::move(backing));'''
if old2 in c:
    c = c.replace(old2, new2)
else:
    c = c.replace(
  '''    transfer_buffer = static_cast<uint32_t *>(malloc(transfer_buffer_length * sizeof(uint32_t)));
    auto js_transfer_buffer = ArrayBuffer::New(Isolate::GetCurrent(), transfer_buffer, transfer_buffer_length * sizeof(uint32_t));''',
  '''    auto js_transfer_buffer = ArrayBuffer::New(Isolate::GetCurrent(), transfer_buffer_length * sizeof(uint32_t));
    transfer_buffer = static_cast<uint32_t *>(js_transfer_buffer->GetBackingStore()->Data());''')
open(p, 'w').write(c)

p = 'node_modules/tree-sitter/src/parser.cc'
c = open(p).read().replace('->CreationContext()->Global()', '->GetCreationContext().ToLocalChecked()->Global()')
open(p, 'w').write(c)
PYEOF

echo "==> pathwatcher: replace with context-aware NAPI version (@pulsar-edit/pathwatcher@9.1.2)"
if [ -d node_modules/pathwatcher ] && ! grep -q "node-addon-api" node_modules/pathwatcher/binding.gyp 2>/dev/null; then
  TMPPW=$(mktemp -d)
  npm pack @pulsar-edit/pathwatcher@9.1.2 --pack-destination "$TMPPW" >/dev/null 2>&1
  rm -rf node_modules/pathwatcher
  mkdir -p node_modules/pathwatcher
  tar -xzf "$TMPPW"/pulsar-edit-pathwatcher-9.1.2.tgz -C node_modules/pathwatcher --strip-components=1
  rm -rf "$TMPPW"
fi

echo "==> Make native modules context-aware for Electron renderer"
$PYTHON - <<'PYEOF'
import os, re

for root, dirs, files in os.walk('node_modules'):
    depth = root.replace('node_modules','').count(os.sep)
    if depth > 6:
        continue
    for fn in files:
        if not fn.endswith(('.cc','.cpp','.c')): continue
        path = os.path.join(root, fn)
        try:
            c = open(path).read()
        except:
            continue
        orig = c
        c = re.sub(r'\n\s*#if NODE_MAJOR_VERSION >= 10\s*\n\s*#else\s*\n\s*NODE_MODULE_CONTEXT_AWARE\([^)]+\)\s*\n\s*#endif\s*', '', c)
        c = re.sub(r'\n\s*NAN_MODULE_WORKER_ENABLED\([^)]+\)[ \t]*', '', c)
        # Clean empty if/else NODE_MODULE block left after removing NAN_MODULE_WORKER_ENABLED
        c = re.sub(r'\n\s*#if\s+NODE_MAJOR_VERSION\s*>=\s*10\s*\n+\s*#else\s*\n(\s*NODE_MODULE\([^)]+\)\s*\n)\s*#endif[ \t]*', r'\n\1', c)
        # Upgrade any existing 3-arg _context_aware_init to 4-arg (Electron 29 / Node 20)
        c = c.replace(
            '''static void _context_aware_init(v8::Local<v8::Object> exports,
                                v8::Local<v8::Value> module,
                                v8::Local<v8::Context> context) {''',
            '''static void _context_aware_init(v8::Local<v8::Object> exports,
                                v8::Local<v8::Value> module,
                                v8::Local<v8::Context> context,
                                void* priv) {''')
        c = c.replace(
            '''static void InitContext(v8::Local<v8::Object> exports,
                        v8::Local<v8::Value> module,
                        v8::Local<v8::Context> context) {''',
            '''static void InitContext(v8::Local<v8::Object> exports,
                        v8::Local<v8::Value> module,
                        v8::Local<v8::Context> context,
                        void* priv) {''')
        if '_context_aware_init' in c:
            c = re.sub(r'\n\s*NODE_MODULE_CONTEXT_AWARE\((\w+),\s*(?!_context_aware_init)(\w+)\)[ \t]*', '', c)
        m = re.search(r'NAN_MODULE_INIT\((\w+)\)', c)
        if m and '_context_aware_init' not in c:
            initfn = m.group(1)
            m2 = re.search(r'NODE_MODULE_CONTEXT_AWARE\((\w+),\s*(\w+)\)', c)
            if m2 and m2.group(2) == initfn:
                modname = m2.group(1)
                c = re.sub(r'\n\s*NODE_MODULE_CONTEXT_AWARE\(' + re.escape(modname) + r',\s*' + re.escape(initfn) + r'\)\s*', '', c)
                c = c.rstrip() + "\n\nstatic void _context_aware_init(v8::Local<v8::Object> exports,\n                                v8::Local<v8::Value> module,\n                                v8::Local<v8::Context> context,\n                                void* priv) {\n  " + initfn + "(exports);\n}\n\nNODE_MODULE_CONTEXT_AWARE(" + modname + ", _context_aware_init)\n"
        # NAN_MODULE_INIT exists but only old NODE_MODULE remains (no CONTEXT_AWARE) -> make context-aware
        m = re.search(r'NAN_MODULE_INIT\((\w+)\)', c)
        if m and '_context_aware_init' not in c and 'NODE_MODULE_CONTEXT_AWARE(' not in c:
            initfn = m.group(1)
            m3 = re.search(r'^NODE_MODULE\((\w+),\s*(\w+)\)\s*$', c, re.M)
            if m3 and m3.group(2) == initfn:
                modname = m3.group(1)
                ns = ''
                mns = re.search(r'namespace\s+(\w+)\s*\{[\s\S]*?' + re.escape(initfn), c)
                if mns:
                    ns = mns.group(1) + '::'
                c = c.replace(m3.group(0), '')
                sigms = list(re.finditer(r'(?:static\s+)?void\s+' + re.escape(initfn) + r'\s*\(([^)]*)\)', c))
                sigm = None
                for cand in sigms:
                    a = [x.strip() for x in cand.group(1).split(',') if x.strip()]
                    if len(a) >= 2:
                        sigm = cand; argc = len(a); break
                if sigm is None and sigms:
                    sigm = sigms[-1]
                    argc = len([x.strip() for x in sigm.group(1).split(',') if x.strip()])
                elif sigm is None:
                    argc = 1
                call = ns + initfn + "(exports, module.As<v8::Object>())" if argc >= 2 else ns + initfn + "(exports)"
                c = c.rstrip() + "\n\nstatic void _context_aware_init(v8::Local<v8::Object> exports,\n                                v8::Local<v8::Value> module,\n                                v8::Local<v8::Context> context,\n                                void* priv) {\n  " + call + ";\n}\n\nNODE_MODULE_CONTEXT_AWARE(" + modname + ", _context_aware_init)\n"
        if 'NAN_MODULE_INIT' not in c and 'NODE_MODULE_INIT(' not in c:
            m = re.search(r'^NODE_MODULE\((\w+),\s*(\w+)\)\s*$', c, re.M)
            if m:
                modname, initfn = m.group(1), m.group(2)
                ns = ''
                mns = re.search(r'namespace\s+(\w+)\s*\{[\s\S]*?' + re.escape(initfn), c)
                if mns:
                    ns = mns.group(1) + '::'
                sigms = list(re.finditer(r'(?:static\s+)?void\s+' + re.escape(initfn) + r'\s*\(([^)]*)\)', c))
                sigm = None
                for cand in sigms:
                    a = [x.strip() for x in cand.group(1).split(',') if x.strip()]
                    if len(a) >= 2:
                        sigm = cand; argc = len(a); break
                if sigm is None and sigms:
                    sigm = sigms[-1]
                    argc = len([x.strip() for x in sigm.group(1).split(',') if x.strip()])
                elif sigm is None:
                    argc = 1
                call = ns + initfn + "(exports, module.As<v8::Object>())" if argc >= 2 else ns + initfn + "(exports)"
                c = c.replace(m.group(0), '')
                c = c.rstrip() + "\n\nNODE_MODULE_INIT(/* exports, module, context */) {\n  " + call + ";\n}\n"
        if c != orig:
            open(path,'w').write(c)
            print('patched', path)
PYEOF

echo "==> @atom/fuzzy-native: V8/Electron 29 context-aware init (post-generic patch)"
$PYTHON - <<'PYEOF'
import re, os
p = 'node_modules/@atom/fuzzy-native/src/binding.cpp'
if os.path.exists(p):
    c = open(p).read()
    if 'NODE_MODULE_CONTEXT_AWARE(fuzzy_native' in c:
        print('fuzzy-native init already patched')
    else:
        m = re.search(r'NODE_MODULE_INIT\(/\*[^*]*\*/\)\s*\{\s*([A-Za-z0-9_:]+)\(exports\);\s*\}', c)
        if m:
            fn = m.group(1)
            repl = """static void InitContext(v8::Local<v8::Object> exports,
                        v8::Local<v8::Value> module,
                        v8::Local<v8::Context> context,
                        void* priv) {
  %s(exports);
}
NODE_MODULE_CONTEXT_AWARE(fuzzy_native, InitContext)""" % fn
            c = c[:m.start()] + repl + c[m.end():]
            open(p,'w').write(c)
            print('patched fuzzy-native init (%s)' % fn)
        else:
            print('fuzzy-native init pattern not found (skipped)')
PYEOF

echo "==> Fix NODE_MODULE_INIT module-arg type (V8 Local<Value> -> Local<Object>)"
$PYTHON - <<'PYEOF'
import os, re
for root,dirs,files in os.walk('node_modules'):
    depth=root.replace('node_modules','').count(os.sep)
    if depth>6: continue
    for fn in files:
        if not fn.endswith(('.cc','.cpp','.c')): continue
        path=os.path.join(root,fn)
        try: c=open(path).read()
        except: continue
        m=re.search(r'NODE_MODULE_INIT\(/[^)]*\)\s*\{\s*(\w+)\(exports,\s*module\);\s*\}', c)
        if not m: continue
        fn_name=m.group(1)
        sig=re.search(r'(?:static\s+)?void\s+'+re.escape(fn_name)+r'\s*\(([^)]*)\)', c)
        if not sig: continue
        args=[a.strip() for a in sig.group(1).split(',') if a.strip()]
        if len(args)==2 and ('Local<Object>' in args[1] or 'Local<v8::Object>' in args[1]):
            new=c[:m.start()] + "NODE_MODULE_INIT(/* exports, module, context */) {\n  " + fn_name + "(exports, module.As<v8::Object>());\n}" + c[m.end():]
            open(path,'w').write(new)
            print('fixed', path)
PYEOF

echo "==> Patch settings-view to use Pulsar package registry (sunset atom.io)"
$PYTHON - <<'PYEOF'
import os
def rep(path, old, new):
    if not os.path.exists(path): return
    s=open(path).read()
    if old in s:
        open(path,'w').write(s.replace(old,new))
        print('patched', path)
p='node_modules/settings-view/lib/atom-io-client.coffee'
rep(p, "https://atom.io/api/", "https://api.pulsar-edit.dev/api/")
p='node_modules/settings-view/lib/package-manager.coffee'
for a,b in [("http://atom.io","http://api.pulsar-edit.dev"),("https://atom.io","https://api.pulsar-edit.dev")]:
    rep(p,a,b)
p='node_modules/settings-view/lib/install-panel.js'
for a,b in [("https://atom.io/packages","https://web.pulsar-edit.dev/packages"),("https://atom.io/themes","https://web.pulsar-edit.dev/themes"),(">atom.io<",">web.pulsar-edit.dev<")]:
    rep(p,a,b)
p='node_modules/settings-view/lib/package-card.js'
for a,b in [("https://atom.io/users/${owner}","https://web.pulsar-edit.dev/users/${owner}"),("https://atom.io/${packageType}/${this.pack.name}","https://web.pulsar-edit.dev/packages/${this.pack.name}")]:
    rep(p,a,b)
p='node_modules/settings-view/lib/package-detail-view.js'
rep(p, "https://atom.io/packages/${this.pack.name}", "https://web.pulsar-edit.dev/packages/${this.pack.name}")
PYEOF

echo "==> Rebuilding native modules for Electron 29"
CFLAGS="-Wno-incompatible-pointer-types" CXXFLAGS="-Wno-incompatible-pointer-types" \
  node node_modules/electron-rebuild/lib/src/cli.js

echo "==> Done"

