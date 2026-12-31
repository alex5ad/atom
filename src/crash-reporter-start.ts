// @ts-check
module.exports = function(params) {
  const { crashReporter } = require('electron');
  const os = require('os');
  const platformRelease = os.release();
  const arch = os.arch();
  const { uploadToServer, releaseChannel } = params;

  // Atom's crash report endpoint was sunset. Only start the crash reporter
  // when a valid submit URL is configured via the environment; otherwise
  // skip it so Electron 29+ does not throw on a null submitURL.
  const submitURL = process.env.ATOM_CRASH_REPORT_URL;
  if (!submitURL) return;

  crashReporter.start({
    productName: 'Atom',
    companyName: 'GitHub',
    submitURL,
    uploadToServer: Boolean(uploadToServer),
    extra: { platformRelease, arch, releaseChannel }
  });
};
