// @ts-check
const { crashReporter } = require('electron') as typeof import('electron');
const os = require('os');

interface CrashReporterParams {
  uploadToServer?: boolean;
  releaseChannel?: string;
}

module.exports = function(params: CrashReporterParams): void {
  const platformRelease = os.release();
  const arch = os.arch();
  const { uploadToServer, releaseChannel } = params;

  // Only start the crash reporter when an explicit replacement URL is configured
  // to avoid noisy startup errors.
  const submitURL = process.env.ATOM_CRASH_REPORT_URL;
  if (!submitURL) return;

  crashReporter.start({
    productName: 'Atom',
    companyName: 'GitHub',
    submitURL,
    uploadToServer: Boolean(uploadToServer),
    extra: { platformRelease, arch, releaseChannel } as any
  } as any);
};
