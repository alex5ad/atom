(function () {
  'use strict';

  var RELEASE_TAG = 'v1.61.0';
  var RELEASE_PAGE =
    'https://github.com/alex5ad/atom/releases/tag/' + RELEASE_TAG;
  var ASSET_BASE =
    'https://github.com/alex5ad/atom/releases/download/' + RELEASE_TAG;

  function asset(name) {
    return ASSET_BASE + '/' + encodeURIComponent(name);
  }

  function isMobileLike() {
    var ua = navigator.userAgent || '';
    var uaData = navigator.userAgentData;
    var touchPoints = navigator.maxTouchPoints || 0;
    var platform = navigator.platform || '';

    if (/android|iphone|ipad|ipod/i.test(ua)) return true;
    if (uaData && uaData.mobile) return true;
    // iPadOS 13+ reports a desktop-class Macintosh UA; distinguish it with
    // touch points rather than serving a macOS download.
    if (
      touchPoints > 1 &&
      platform === 'MacIntel' &&
      /mac os|macintosh/i.test(ua)
    ) {
      return true;
    }
    if (/tablet/i.test(ua)) return true;
    return false;
  }

  function detectPlatform() {
    if (isMobileLike()) return 'mobile';

    var ua = navigator.userAgent || '';
    var platform = navigator.platform || '';
    var uaData = navigator.userAgentData;
    var os = (uaData && uaData.platform) || platform || ua;

    // ChromeOS is not a desktop Atom target; the release page offers the
    // platforms that are actually built.
    if (/chrome os|cros/i.test(os) || /cros/i.test(ua)) return 'other';
    if (/windows/i.test(os) || /windows/i.test(ua)) return 'windows';
    if (/mac os|macintosh|^macos/i.test(os) || /mac os|macintosh/i.test(ua)) {
      return 'macos';
    }
    if (/linux/i.test(os) || /linux/i.test(ua)) return 'linux';
    return 'other';
  }

  function setText(element, text) {
    if (element) element.textContent = text;
  }

  function addOption(container, label, href) {
    if (!container) return;
    var link = document.createElement('a');
    link.href = href;
    link.textContent = label;
    container.appendChild(link);
  }

  function render() {
    var button = document.querySelector('.js-download-button');
    if (!button) return;

    var label = button.querySelector('.js-download-label');
    var platform = document.querySelector('.js-platform');
    var meta = document.querySelector('.js-download-meta');
    var options = document.querySelector('.js-download-options');
    var kind = detectPlatform();

    if (platform) {
      platform.textContent =
        kind === 'windows'
          ? 'Windows'
          : kind === 'linux'
            ? 'Linux'
            : kind === 'macos'
              ? 'macOS'
              : kind === 'mobile'
                ? 'Mobile / tablet'
                : 'Other';
    }

    if (options) options.innerHTML = '';

    if (kind === 'windows') {
      button.href = asset('AtomSetup-x64.exe');
      button.setAttribute(
        'aria-label',
        'Download Atom 1.61.0 for Windows'
      );
      setText(label, 'Download for Windows');
      setText(meta, 'Windows · AtomSetup-x64.exe installer');
      addOption(options, 'Portable zip', asset('atom-x64-windows.zip'));
      addOption(options, '.nupkg', asset('atom-x64-1.61.0-full.nupkg'));
      addOption(options, 'All Windows downloads', RELEASE_PAGE);
    } else if (kind === 'linux') {
      button.href = asset('atom-amd64.tar.gz');
      button.setAttribute('aria-label', 'Download Atom 1.61.0 for Linux');
      setText(label, 'Download for Linux');
      setText(
        meta,
        'Linux · .tar.gz (any distribution), x86-64'
      );
      addOption(
        options,
        '.deb for Debian/Ubuntu',
        asset('atom-amd64.deb')
      );
      addOption(
        options,
        '.rpm for Fedora/openSUSE',
        asset('atom.x86_64.rpm')
      );
      addOption(options, 'All Linux downloads', RELEASE_PAGE);
    } else if (kind === 'macos') {
      button.href = RELEASE_PAGE;
      button.setAttribute(
        'aria-label',
        'Atom 1.61.0 macOS release page'
      );
      setText(label, 'macOS build pending');
      setText(
        meta,
        'macOS · No .dmg yet — check the release page for updates.'
      );
      if (options) options.innerHTML = '';
    } else if (kind === 'mobile') {
      button.href = RELEASE_PAGE;
      button.setAttribute(
        'aria-label',
        'Atom 1.61.0 release downloads'
      );
      setText(label, 'View release downloads');
      setText(
        meta,
        'Atom is a desktop app for Windows, macOS, and Linux. Mobile/tablet devices can browse the release page.'
      );
      if (options) options.innerHTML = '';
    } else {
      button.href = RELEASE_PAGE;
      button.setAttribute(
        'aria-label',
        'Atom 1.61.0 release downloads'
      );
      setText(label, 'Download 1.61.0');
      setText(meta, 'Choose your platform on the release page');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render);
  } else {
    render();
  }
  document.addEventListener('turbolinks:load', render);
  window.addEventListener('load', render);
})();