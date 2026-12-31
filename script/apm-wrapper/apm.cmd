#!/usr/bin/env node
// apm wrapper that redirects to Pulsar's package manager API
// Sets the feed URL to Pulsar's registry before invoking atom-package-manager

// Set the feed URL config via environment variable for atom-package-manager
process.env.ATOM_APM_REGISTRY = process.env.ATOM_APM_REGISTRY || 'https://pulsar.packages.io';

// If running as a CLI, invoke the atom-package-manager CLI
const { spawn } = require('child_process');
const path = require('path');

// Find atom-package-manager CLI
const candidates = [
  'node_modules/atom-package-manager/bin/apm',
  'node_modules/atom-package-manager/apm',
  'node_modules/atom-package-manager/lib/cli.js'
];

// Resolve the candidate path relative to this script's location
const scriptDir = __dirname;
for (const candidate of candidates) {
  const candidatePath = path.join(scriptDir, '..', 'node_modules', candidate);
  try {
    require.resolve(candidatePath);
    // Execute the CLI with the same arguments
    const args = process.argv.slice(2);
    const result = spawn('node', [candidatePath, ...args], {
      stdio: 'inherit',
      env: process.env
    });
    result.on('close', code => process.exit(code));
    break;
  } catch (e) {}
}

// If no candidate found, try to require atom-package-manager directly
try {
  const apmModule = require('atom-package-manager');
  if (typeof apmModule.default === 'function') {
    apmModule.default(process.argv.slice(2));
  } else if (typeof apmModule === 'function') {
    apmModule(process.argv.slice(2));
  }
} catch (e) {
  console.error('apm wrapper: atom-package-manager not found');
  process.exit(1);
}
