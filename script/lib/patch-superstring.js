'use strict';
const fs = require('fs');
const path = require('path');

const TARGET_FILES = new Set(['regex.h', 'text-buffer-wrapper.cc', 'encoding-conversion.cc']);

function patchText(file) {
  let c = fs.readFileSync(file, 'utf8');
  const original = c;
  const base = path.basename(file);

  if (base === 'regex.h' && c.indexOf('<cstdint>') === -1) {
    if (c.indexOf('#include "optional.h"') !== -1) {
      c = c.replace('#include "optional.h"', '#include <cstdint>\n#include "optional.h"');
    } else if (c.indexOf('#include <string>') !== -1) {
      c = c.replace('#include <string>', '#include <cstdint>\n#include <string>');
    }
  }
  if (base === 'text-buffer-wrapper.cc') {
    c = c.replace('buffer->GetContents().Data()', 'buffer->Data()');
    c = c.replace('positions_buffer->GetContents().Data()', 'positions_buffer->Data()');
    c = c.split('callback->CreationContext()->Global()').join('callback->GetCreationContext().ToLocalChecked()->Global()');
    c = c.replace('buffer_data->GetContents().Data()', 'buffer_data->Data()');
    c = c.replace('length = buffer->GetContents().ByteLength()', 'length = buffer->ByteLength()');
    c = c.replace('length = buffer_data->GetContents().ByteLength()', 'length = buffer_data->ByteLength()');
  }
  if (base === 'encoding-conversion.cc') {
    c = c.replace('if (data) iconv_close(data);', 'if (data) iconv_close(reinterpret_cast<iconv_t>(data));');
    c = c.replace('auto converter = static_cast<iconv_t *>(data);', 'auto converter = reinterpret_cast<iconv_t>(data);');
  }

  if (c !== original) {
    fs.writeFileSync(file, c);
    console.log('patched', file);
  }
}

function walk(dir, depth) {
  if (depth > 8) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch (e) { return; }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, depth + 1);
    } else if (entry.isFile() && TARGET_FILES.has(entry.name) && full.indexOf('superstring') !== -1) {
      try { patchText(full); } catch (e) { /* ignore */ }
    }
  }
}

module.exports = function patchSuperstring(root) {
  walk(path.resolve(root), 0);
};
