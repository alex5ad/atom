'use strict';

// Patches oniguruma 7.2.x for modern toolchains (Electron 29 / Node 20+,
// GCC 14+, MSVC). The upstream headers declare callbacks with empty
// parameter lists (`int (*compare)();`) which modern compilers reject or
// mis-call, and a few internal callbacks still use the old `UChar*`/`long`
// signatures. This mirrors the oniguruma section of
// script/patch-native-modules.sh and is applied to every oniguruma copy
// (including the nested ones under apm/node_modules) before rebuilding.

const fs = require('fs');
const path = require('path');

function apply(file, replacements) {
  if (!fs.existsSync(file)) return false;
  const original = fs.readFileSync(file, 'utf8');
  let c = original;
  for (const [oldText, newText] of replacements) c = c.split(oldText).join(newText);
  if (c === original) return false;
  fs.writeFileSync(file, c);
  return true;
}

const ST_H = [
  ['int (*compare)();', 'int (*compare)(st_data_t, st_data_t);'],
  ['int (*hash)();', 'int (*hash)(st_data_t);'],
  [
    'int st_foreach _((st_table *, int (*)(ANYARGS), st_data_t));',
    'int st_foreach _((st_table *, int (*)(st_data_t, st_data_t, st_data_t), st_data_t));',
  ],
];

const ST_C = [
  ['    int (*func)();', '    int (*func)(st_data_t, st_data_t, st_data_t);'],
  ['static int numcmp(long, long);', 'static int numcmp(st_data_t, st_data_t);'],
  ['static int numhash(long);', 'static int numhash(st_data_t);'],
  [
    'numcmp(x, y)\n    long x, y;',
    'numcmp(x, y)\n    st_data_t x, y;',
  ],
  [
    'numhash(n)\n    long n;',
    'numhash(n)\n    st_data_t n;',
  ],
  [
    `/* extern int strcmp(const char *, const char *); */
static int strhash(const char *);
static struct st_hash_type type_strhash = {
    strcmp,
    strhash,
};`,
    `static int strhash(const char *);
static int strcomp(st_data_t a, st_data_t b) {
    return strcmp((const char *)a, (const char *)b);
}
static int strhash_wrapper(st_data_t s) {
    return strhash((const char *)s);
}
static struct st_hash_type type_strhash = {
    strcomp,
    strhash_wrapper,
};`,
  ],
];

const UNICODE_C = [
  [
    `code2_cmp(OnigCodePoint* x, OnigCodePoint* y)
{
  if (x[0] == y[0] && x[1] == y[1]) return 0;
  return 1;
}`,
    `code2_cmp(st_data_t x, st_data_t y)
{
  OnigCodePoint* a = (OnigCodePoint* )x;
  OnigCodePoint* b = (OnigCodePoint* )y;
  if (a[0] == b[0] && a[1] == b[1]) return 0;
  return 1;
}`,
  ],
  [
    `code2_hash(OnigCodePoint* x)
{
  return (int )(x[0] + x[1]);
}`,
    `code2_hash(st_data_t x)
{
  OnigCodePoint* a = (OnigCodePoint* )x;
  return (int )(a[0] + a[1]);
}`,
  ],
  [
    `code3_cmp(OnigCodePoint* x, OnigCodePoint* y)
{
  if (x[0] == y[0] && x[1] == y[1] && x[2] == y[2]) return 0;
  return 1;
}`,
    `code3_cmp(st_data_t x, st_data_t y)
{
  OnigCodePoint* a = (OnigCodePoint* )x;
  OnigCodePoint* b = (OnigCodePoint* )y;
  if (a[0] == b[0] && a[1] == b[1] && a[2] == b[2]) return 0;
  return 1;
}`,
  ],
  [
    `code3_hash(OnigCodePoint* x)
{
  return (int )(x[0] + x[1] + x[2]);
}`,
    `code3_hash(st_data_t x)
{
  OnigCodePoint* a = (OnigCodePoint* )x;
  return (int )(a[0] + a[1] + a[2]);
}`,
  ],
];

const REG_PARSE_C = [
  [
    `str_end_cmp(st_str_end_key* x, st_str_end_key* y)
{
  UChar *p, *q;
  int c;

  if ((x->end - x->s) != (y->end - y->s))
    return 1;

  p = x->s;
  q = y->s;
  while (p < x->end) {`,
    `str_end_cmp(st_data_t x, st_data_t y)
{
  st_str_end_key* a = (st_str_end_key* )x;
  st_str_end_key* b = (st_str_end_key* )y;
  UChar *p, *q;
  int c;

  if ((a->end - a->s) != (b->end - b->s))
    return 1;

  p = a->s;
  q = b->s;
  while (p < a->end) {`,
  ],
  [
    `str_end_hash(st_str_end_key* x)
{
  UChar *p;
  int val = 0;

  p = x->s;
  while (p < x->end) {`,
    `str_end_hash(st_data_t x)
{
  st_str_end_key* key = (st_str_end_key* )x;
  UChar *p;
  int val = 0;

  p = key->s;
  while (p < key->end) {`,
  ],
  [
    `i_free_name_entry(UChar* key, NameEntry* e, void* arg ARG_UNUSED)
{
  xfree(e->name);
  if (IS_NOT_NULL(e->back_refs)) xfree(e->back_refs);
  xfree(key);
  xfree(e);`,
    `i_free_name_entry(st_data_t key, st_data_t e, st_data_t arg ARG_UNUSED)
{
  NameEntry* ne = (NameEntry* )e;
  xfree(ne->name);
  if (IS_NOT_NULL(ne->back_refs)) xfree(ne->back_refs);
  xfree((void* )key);
  xfree(ne);`,
  ],
  [
    `i_names(UChar* key ARG_UNUSED, NameEntry* e, INamesArg* arg)
{
  int r = (*(arg->func))(e->name,
                         e->name + e->name_len,
                         e->back_num,
			 (e->back_num > 1 ? e->back_refs : &(e->back_ref1)),
			 arg->reg, arg->arg);
  if (r != 0) {
    arg->ret = r;`,
    `i_names(st_data_t key ARG_UNUSED, st_data_t e, st_data_t arg)
{
  NameEntry* ne = (NameEntry* )e;
  INamesArg* a = (INamesArg* )arg;
  int r = (*(a->func))(ne->name,
                         ne->name + ne->name_len,
                         ne->back_num,
			 (ne->back_num > 1 ? ne->back_refs : &(ne->back_ref1)),
			 a->reg, a->arg);
  if (r != 0) {
    a->ret = r;`,
  ],
  [
    `i_renumber_name(UChar* key ARG_UNUSED, NameEntry* e, GroupNumRemap* map)
{
  int i;

  if (e->back_num > 1) {
    for (i = 0; i < e->back_num; i++) {
      e->back_refs[i] = map[e->back_refs[i]].new_val;
    }
  }
  else if (e->back_num == 1) {
    e->back_ref1 = map[e->back_ref1].new_val;
  }`,
    `i_renumber_name(st_data_t key ARG_UNUSED, st_data_t e, st_data_t map)
{
  NameEntry* ne = (NameEntry* )e;
  GroupNumRemap* m = (GroupNumRemap* )map;
  int i;

  if (ne->back_num > 1) {
    for (i = 0; i < ne->back_num; i++) {
      ne->back_refs[i] = m[ne->back_refs[i]].new_val;
    }
  }
  else if (ne->back_num == 1) {
    ne->back_ref1 = m[ne->back_ref1].new_val;
  }`,
  ],
  [
    `type_cclass_cmp(type_cclass_key* x, type_cclass_key* y)
{
  if (x->type != y->type) return 1;
  if (x->enc  != y->enc)  return 1;
  if (x->not  != y->not)  return 1;
  return 0;
}`,
    `type_cclass_cmp(st_data_t x, st_data_t y)
{
  type_cclass_key* a=(type_cclass_key*)x;
  type_cclass_key* b=(type_cclass_key*)y;
  if (a->type != b->type) return 1;
  if (a->enc  != b->enc)  return 1;
  if (a->not  != b->not)  return 1;
  return 0;
}`,
  ],
  [
    `type_cclass_hash(type_cclass_key* key)
{`,
    `type_cclass_hash(st_data_t key)
{
  type_cclass_key* k=(type_cclass_key*)key;`,
  ],
  [
    `  p = (UChar* )&(key->enc);
  for (i = 0; i < (int )sizeof(key->enc); i++) {
    val = val * 997 + (int )*p++;
  }

  p = (UChar* )(&key->type);
  for (i = 0; i < (int )sizeof(key->type); i++) {
    val = val * 997 + (int )*p++;
  }

  val += key->not;`,
    `  p = (UChar* )&(k->enc);
  for (i = 0; i < (int )sizeof(k->enc); i++) {
    val = val * 997 + (int )*p++;
  }

  p = (UChar* )(&k->type);
  for (i = 0; i < (int )sizeof(k->type); i++) {
    val = val * 997 + (int )*p++;
  }

  val += k->not;`,
  ],
  [
    `i_free_shared_class(type_cclass_key* key, Node* node, void* arg ARG_UNUSED)
{
  if (IS_NOT_NULL(node)) {
    CClassNode* cc = NCCLASS(node);
    if (IS_NOT_NULL(cc->mbuf)) xfree(cc->mbuf);
    xfree(node);
  }

  if (IS_NOT_NULL(key)) xfree(key);`,
    `i_free_shared_class(st_data_t key, st_data_t node, st_data_t arg ARG_UNUSED)
{
  type_cclass_key* k = (type_cclass_key* )key;
  Node* n = (Node* )node;
  (void)n; (void)arg;
  if (IS_NOT_NULL(n)) {
    CClassNode* cc = NCCLASS(n);
    if (IS_NOT_NULL(cc->mbuf)) xfree(cc->mbuf);
    xfree(n);
  }

  if (IS_NOT_NULL(k)) xfree(k);`,
  ],
];

const ONIG_SCANNER_C = [
  // V8 removed Context::GetIsolate(); use the current isolate instead.
  [
    'v8::Isolate* isolate = context->GetIsolate();',
    'v8::Isolate* isolate = v8::Isolate::GetCurrent();',
  ],
];

// Node 20 headers require C++17 (std::optional, std::remove_cv_t,
// std::enable_if_t, ...). AppleClang/MSVC default to C++14, and oniguruma's
// binding is compiled as C++, so add the standard explicitly per platform.
const BINDING_GYP_MARKER = "      'direct_dependent_settings': {";
const BINDING_GYP_CXX17 = [
  '\n        [\'OS!="win"\', { \'cflags_cc\': [\'-std=c++17\'] }],',
  '\n        [\'OS=="win"\', { \'cflags_cc\': [\'/std:c++17\'] }],',
];

function patchBindingGyp(file) {
  if (!fs.existsSync(file)) return false;
  const original = fs.readFileSync(file, 'utf8');
  if (original.includes('-std=c++17') || original.includes('/std:c++17')) return false;
  const markerIdx = original.indexOf(BINDING_GYP_MARKER);
  if (markerIdx === -1) return false;
  const conditionsIdx = original.lastIndexOf("'conditions': [", markerIdx);
  if (conditionsIdx === -1) return false;
  const closeIdx = original.indexOf('\n      ],', conditionsIdx);
  if (closeIdx === -1) return false;
  const patched = original.slice(0, closeIdx) + BINDING_GYP_CXX17.join('') + original.slice(closeIdx);
  fs.writeFileSync(file, patched);
  return true;
}

function patchOnigurumaTree(base) {
  const nm = path.join(base, 'node_modules');
  if (!fs.existsSync(nm)) return 0;

  const dirs = [];
  (function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      return;
    }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const p = path.join(dir, ent.name);
      if (ent.name === 'oniguruma' && fs.existsSync(path.join(p, 'deps', 'onig', 'st.h'))) {
        dirs.push(p);
      } else if (ent.name !== '.bin') {
        walk(p);
      }
    }
  })(nm);

  let count = 0;
  for (const dir of dirs) {
    const deps = path.join(dir, 'deps', 'onig');
    if (apply(path.join(deps, 'st.h'), ST_H)) count++;
    if (apply(path.join(deps, 'st.c'), ST_C)) count++;
    if (apply(path.join(deps, 'enc', 'unicode.c'), UNICODE_C)) count++;
    if (apply(path.join(deps, 'regparse.c'), REG_PARSE_C)) count++;
    if (apply(path.join(dir, 'src', 'onig-scanner.cc'), ONIG_SCANNER_C)) count++;
    if (patchBindingGyp(path.join(dir, 'binding.gyp'))) count++;
  }
  console.log(`oniguruma patches: ${count} file(s) across ${dirs.length} copy/copies in ${base}`);
  return count;
}

module.exports = { patchOnigurumaTree };

if (require.main === module) {
  patchOnigurumaTree(process.argv[2] || process.cwd());
}