'use strict';

/**
 * Renderer smoke test.
 *
 * Boots the real kyrolll main process with a fixture catalog, then inspects the
 * rendered window: update badge + version delta + remove control, the app
 * update banner, and platform-aware footer. Exits non-zero on any mismatch.
 *
 * Usage: npm run smoke:ui
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const root = path.join(os.tmpdir(), 'kyrolll-ui-smoke');
const stateDir = path.join(root, 'state');
const auDir = path.join(root, 'au');
const vstDir = path.join(root, 'vst3');
const catalogPath = path.join(root, 'catalog.json');

fs.rmSync(root, { recursive: true, force: true });
for (const dir of [stateDir, auDir, vstDir]) fs.mkdirSync(dir, { recursive: true });

function plist(name, identifier, version) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>${identifier}</string>
<key>CFBundleName</key><string>${name}</string>
<key>CFBundleShortVersionString</key><string>${version}</string>
</dict></plist>`;
}

function makeBundle(dir, name, extension, version) {
  const bundle = path.join(dir, `${name}.${extension}`);
  fs.mkdirSync(path.join(bundle, 'Contents'), { recursive: true });
  fs.writeFileSync(path.join(bundle, 'Contents', 'Info.plist'), plist(name, `store.kyrolll.soul.${extension}`, version), 'utf8');
  return bundle;
}

const auBundle = makeBundle(auDir, 'kyrolll SOUL', 'component', '1.3.0');
const vstBundle = makeBundle(vstDir, 'kyrolll SOUL', 'vst3', '1.3.0');

fs.writeFileSync(
  path.join(stateDir, 'installed.json'),
  JSON.stringify(
    {
      schemaVersion: 1,
      plugins: {
        'kyrolll-soul': {
          version: '1.3.0',
          installedAt: new Date().toISOString(),
          sourceUrl: 'demo://kyrolll-soul',
          bundles: [
            { format: 'AU', name: 'kyrolll SOUL.component', path: auBundle },
            { format: 'VST3', name: 'kyrolll SOUL.vst3', path: vstBundle },
          ],
        },
      },
    },
    null,
    2
  ),
  'utf8'
);

fs.writeFileSync(
  catalogPath,
  JSON.stringify(
    {
      schemaVersion: 2,
      channel: 'stable',
      app: {
        latestVersion: '999.0.0',
        updateNumber: 3,
        releasedAt: '2026-11-24',
        releaseNotes: ['UI smoke app note'],
        // A non-HTTP fixture keeps the smoke offline; the installer is still
        // recognised by its extension, so the button renders normally.
        downloads: {
          mac: { url: 'demo://kyrolll-999.dmg' },
          win: { url: 'demo://kyrolll-999.exe' },
        },
        downloadPage: 'https://kyrolll.store',
      },
      plugins: [
        {
          id: 'kyrolll-soul',
          name: 'kyrolll SOUL',
          version: '1.4.0',
          tagline: 'Analog soul, tape-worn and alive.',
          description: 'UI smoke entry.',
          identifier: 'store.kyrolll.soul',
          formats: ['AU', 'VST3'],
          downloads: {
            mac: { url: 'demo://kyrolll-soul' },
            win: { url: 'demo://kyrolll-soul' },
          },
          releaseNotes: ['UI smoke changelog line'],
          order: 1,
        },
        {
          id: 'kyrolll-haze',
          name: 'kyrolll HAZE',
          version: '1.0.0',
          tagline: 'A second catalog entry for filtering.',
          description: 'UI smoke search and format fixture.',
          identifier: 'store.kyrolll.haze',
          formats: ['VST3'],
          downloads: {
            mac: { url: 'demo://kyrolll-haze' },
            win: { url: 'demo://kyrolll-haze' },
          },
          releaseNotes: ['HAZE UI smoke changelog line'],
          order: 2,
        },
      ],
    },
    null,
    2
  ),
  'utf8'
);

process.env.KYROLLL_STATE_DIR = stateDir;
process.env.KYROLLL_COMPONENTS_DIR = auDir;
process.env.KYROLLL_VST3_DIR = vstDir;
process.env.KYROLLL_CATALOG_URL = `file://${catalogPath}`;
// Keep the smoke run fully offline: the real app defaults to the live GitHub
// release feed, which must not override this fixture.
process.env.KYROLLL_RELEASE_FEED_URL = 'off';
// This fixture checks the manual Update button, so keep automatic sync off.
process.env.KYROLLL_AUTO_PLUGIN_SYNC = 'off';

const { app } = require('electron');

// Keep the smoke run independent from a real installed kyrolll instance.
app.setPath('userData', stateDir);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// Requiring main boots the real app (window, IPC, menus).
require('../src/main/main');

app.on('browser-window-created', (_event, win) => {
  win.webContents.once('did-finish-load', async () => {
    try {
      const readState = () =>
        win.webContents.executeJavaScript(`(() => {
          const text = (sel) => document.querySelector(sel)?.textContent?.trim() || '';
          const cardNames = () => [...document.querySelectorAll('.plugin-card .plugin-name')].map((name) => name.textContent.trim());
          return {
            cards: document.querySelectorAll('.plugin-card').length,
            cardNames: cardNames(),
            updateCards: document.querySelectorAll('.plugin-card.update-card').length,
            updateBadges: document.querySelectorAll('.update-badge').length,
            delta: text('.update-chip'),
            removeButtons: document.querySelectorAll('[data-action="uninstall"]').length,
            appUpdateVisible: !document.querySelector('#app-update').hidden,
            appUpdateTitle: text('#app-update-title'),
            appUpdateVersions: text('#app-update-version-line'),
            appUpdateInline: Boolean(document.querySelector('main #app-update')),
            appUpdateModal: Boolean(document.querySelector('#app-update.overlay .app-update-sheet[role="dialog"]')),
            appUpdateSteps: [...document.querySelectorAll('#app-update-steps .step-label')].map((step) => step.textContent.trim()),
            appUpdateFlowerAnimation: getComputedStyle(document.querySelector('#app-update .app-update-flower')).animationName,
            appUpdateOpen: document.body.classList.contains('app-update-open'),
            heroFlower: (() => {
              const style = getComputedStyle(document.querySelector('.hero-flower'));
              return {
                name: style.animationName,
                duration: style.animationDuration,
                timing: style.animationTimingFunction,
                playState: style.animationPlayState,
              };
            })(),
            modalFlower: (() => {
              const style = getComputedStyle(document.querySelector('#app-update .app-update-flower'));
              return {
                name: style.animationName,
                duration: style.animationDuration,
                timing: style.animationTimingFunction,
                playState: style.animationPlayState,
              };
            })(),
            progressShimmer: (() => {
              const sheet = document.querySelector('#app-update .app-update-sheet');
              const track = sheet.querySelector('.progress-track');
              const idle = getComputedStyle(track, '::after').animationName;
              sheet.classList.add('running');
              const running = getComputedStyle(track, '::after');
              const result = {
                idle,
                running: running.animationName,
                duration: running.animationDuration,
                timing: running.animationTimingFunction,
              };
              sheet.classList.remove('running');
              return result;
            })(),
            appUpdateSecondary: text('#app-update-secondary'),
            appUpdatePercent: text('#app-update-progress-percent'),
            downloadAction: document.querySelector('#app-update-download')?.textContent?.trim() || '',
            heroStats: [...document.querySelectorAll('.stat')].map((stat) => stat.textContent.replace(/\\s+/g, ' ').trim()),
            updateStatus: text('.status.update'),
            platform: document.body.dataset.platform || '',
            footer: text('#platform-label'),
            footerVersion: text('#app-version .footer-version'),
            footerFlower: (() => {
              const img = document.querySelector('#app-version .footer-flower');
              if (!img) return null;
              const rect = img.getBoundingClientRect();
              return {
                src: img.getAttribute('src') || '',
                width: Math.round(rect.width),
                height: Math.round(rect.height),
                loaded: img.complete && img.naturalWidth > 0,
              };
            })(),
            footerWordmark: Boolean(
              document.querySelector(
                '#app-version .brand-wordmark-img--footer, #app-version img[src*="kyrolll-wordmark"]'
              )
            ),
            footerText: text('.footer'),
            footerLegacyLockup: Boolean(document.querySelector('#app-version .brand-logo-img--footer')),
            titlebarBrand: Boolean(document.querySelector('.brand-wordmark-img--header')),
            cardIndexBadges: document.querySelectorAll('.plugin-card .card-index').length,
            viewTabs: [...document.querySelectorAll('.view-tab')].map((tab) => ({
              view: tab.dataset.view,
              active: tab.classList.contains('is-active'),
              selected: tab.getAttribute('aria-selected'),
              count: tab.querySelector('.view-tab-count')?.textContent?.trim() || '',
            })),
            activeView: document.querySelector('.view-tab.is-active')?.dataset.view || '',
            catalogTitle: text('#catalog-title'),
            catalogSummary: text('#catalog-summary'),
            catalogCount: text('#catalog-count'),
            installedCount: text('#installed-count'),
            searchPresent: Boolean(document.querySelector('#catalog-search')),
            filterPresent: Boolean(document.querySelector('#format-filter')),
            tiltSurfaces: document.querySelectorAll('.plugin-card .card-preview[data-tilt]').length,
            tiltGlare: document.querySelectorAll('.plugin-card .card-preview .tilt-glare').length,
            tiltSheen: document.querySelectorAll('.plugin-card .card-preview .tilt-sheen').length,
          };
        })()`);

      let state = null;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        state = await readState();
        if (state.cards > 0 && state.appUpdateVisible) break;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      console.log('ui state', JSON.stringify(state));
      assert(state.cards === 2, `Expected 2 plugin cards, got ${state.cards}`);
      assert(state.updateCards === 1, 'Expected the plugin card to show update state');
      assert(state.updateBadges >= 1, 'Expected an update badge');
      assert(state.delta.includes('1.3.0') && state.delta.includes('1.4.0'), `Unexpected delta: ${state.delta}`);
      assert(state.removeButtons >= 1, 'Expected a remove control for the installed plugin');
      assert(state.appUpdateVisible, 'App update modal should be visible');
      assert(state.appUpdateModal, 'App update should render as a dialog modal');
      assert(!state.appUpdateInline, 'App update must not render as an inline banner');
      assert(state.appUpdateVersions.includes('999.0.0'), 'App update version line missing latest version');
      assert(state.appUpdateVersions.includes('UPDATE 3'), 'App update version line missing the update number');
      assert(
        state.appUpdateSteps.map((step) => step.toLowerCase()).join('|') ===
          'preparing download|downloading archive|verifying sha-256 checksum|installing|finished',
        `Unexpected app update checklist: ${JSON.stringify(state.appUpdateSteps)}`
      );
      assert(state.appUpdateFlowerAnimation.includes('flowerSpin'), `Flower mark should spin: ${state.appUpdateFlowerAnimation}`);
      assert(state.appUpdateOpen, 'Open app update modal should mark the body as app-update-open');
      assert(state.heroFlower.name.includes('flowerSpin'), `Hero flower should spin: ${state.heroFlower.name}`);
      assert(
        state.heroFlower.duration === state.modalFlower.duration &&
          state.heroFlower.timing === state.modalFlower.timing &&
          state.heroFlower.duration === '18s' &&
          state.heroFlower.timing === 'linear',
        `Modal flower should match the hero flower spin: ${JSON.stringify({ hero: state.heroFlower, modal: state.modalFlower })}`
      );
      assert(state.heroFlower.playState === 'paused', `Hero flower should pause while modal is open: ${state.heroFlower.playState}`);
      assert(state.modalFlower.playState === 'running', `Modal flower should keep spinning: ${state.modalFlower.playState}`);
      assert(state.progressShimmer.idle === 'none', `Progress shimmer should wait until downloading: ${state.progressShimmer.idle}`);
      assert(
        state.progressShimmer.running.includes('progressShimmer') && state.progressShimmer.timing === 'linear',
        `Progress shimmer should loop smoothly while running: ${JSON.stringify(state.progressShimmer)}`
      );
      assert(state.appUpdateSecondary === 'Later', `Expected Later action, got ${state.appUpdateSecondary}`);
      assert(state.appUpdatePercent === '0%', `Expected 0% initial progress, got ${state.appUpdatePercent}`);
      assert(state.downloadAction === 'Download Update (DMG)', 'App update download action missing');

      const dismissedAppUpdate = await win.webContents.executeJavaScript(`(async () => {
        document.querySelector('#app-update-secondary').click();
        await new Promise((resolve) => setTimeout(resolve, 80));
        return {
          hidden: document.querySelector('#app-update').hidden,
          overflow: document.body.style.overflow,
          appUpdateOpen: document.body.classList.contains('app-update-open'),
          heroPlayState: getComputedStyle(document.querySelector('.hero-flower')).animationPlayState,
        };
      })()`);
      assert(dismissedAppUpdate.hidden, 'Later should dismiss the app update modal');
      assert(dismissedAppUpdate.overflow === '', `Body scroll should restore after dismissing: ${dismissedAppUpdate.overflow}`);
      assert(!dismissedAppUpdate.appUpdateOpen, 'Dismissing the modal should clear the app-update-open body state');
      assert(dismissedAppUpdate.heroPlayState === 'running', `Hero flower should resume after dismissing: ${dismissedAppUpdate.heroPlayState}`);

      // The menu's Check for Updates action must reopen the same modal even
      // after Later dismissed this release.
      win.webContents.send('hub:open-app-update');
      let menuOpen = null;
      for (let attempt = 0; attempt < 50; attempt += 1) {
        menuOpen = await win.webContents.executeJavaScript(`(() => {
          const text = (sel) => document.querySelector(sel)?.textContent?.trim() || '';
          return {
            visible: !document.querySelector('#app-update').hidden,
            dialog: Boolean(document.querySelector('#app-update.overlay .app-update-sheet[role="dialog"]')),
            inline: Boolean(document.querySelector('main .app-update, main #app-update')),
            action: text('#app-update-download'),
            appUpdateOpen: document.body.classList.contains('app-update-open'),
            heroPlayState: getComputedStyle(document.querySelector('.hero-flower')).animationPlayState,
          };
        })()`);
        if (menuOpen.visible && menuOpen.dialog) break;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      console.log('menu reopen state', JSON.stringify(menuOpen));
      assert(menuOpen.visible && menuOpen.dialog, 'Check for Updates should reopen the app update modal');
      assert(!menuOpen.inline, 'Reopened app update must not use an inline banner');
      assert(menuOpen.appUpdateOpen, 'Menu reopen should restore the app-update-open body state');
      assert(menuOpen.heroPlayState === 'paused', `Hero flower should pause again after menu reopen: ${menuOpen.heroPlayState}`);
      assert(menuOpen.action === 'Download Update (DMG)', `Menu reopen action wrong: ${menuOpen.action}`);

      await win.webContents.executeJavaScript(`(async () => {
        document.querySelector('#app-update-secondary').click();
        await new Promise((resolve) => setTimeout(resolve, 80));
      })()`);

      // Auto-open/download triggers must also force the modal instead of
      // starting a hidden or inline download.
      win.webContents.send('hub:trigger-app-download');
      let autoOpened = null;
      for (let attempt = 0; attempt < 80; attempt += 1) {
        autoOpened = await win.webContents.executeJavaScript(`(() => {
          const text = (sel) => document.querySelector(sel)?.textContent?.trim() || '';
          return {
            visible: !document.querySelector('#app-update').hidden,
            dialog: Boolean(document.querySelector('#app-update.overlay .app-update-sheet[role="dialog"]')),
            inline: Boolean(document.querySelector('main .app-update, main #app-update')),
            action: text('#app-update-download'),
            progress: text('#app-update-progress'),
            secondary: text('#app-update-secondary'),
          };
        })()`);
        if (autoOpened.visible && autoOpened.dialog && autoOpened.action === 'Check Again') break;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      console.log('auto-open state', JSON.stringify(autoOpened));
      assert(autoOpened.visible && autoOpened.dialog, 'Auto-open download should show the app update modal');
      assert(!autoOpened.inline, 'Auto-open download must not create an inline banner');
      assert(autoOpened.secondary === 'Later', `Auto-open modal should keep Later available, got ${autoOpened.secondary}`);
      assert(/published yet/i.test(autoOpened.progress), `Unexpected auto-open status: ${autoOpened.progress}`);

      await win.webContents.executeJavaScript(`(async () => {
        document.querySelector('#app-update-secondary').click();
        await new Promise((resolve) => setTimeout(resolve, 80));
      })()`);

      assert(
        !state.heroStats.some((stat) => /UPDATE/i.test(stat)),
        `Update count must not be shown in the hero, got ${JSON.stringify(state.heroStats)}`
      );
      assert(state.heroStats.length === 2, `Expected 2 hero stats, got ${JSON.stringify(state.heroStats)}`);
      assert(/02 In catalog/i.test(state.heroStats[0]), `Unexpected catalog count: ${state.heroStats[0]}`);
      assert(/01 Installed/i.test(state.heroStats[1]), `Unexpected installed count: ${state.heroStats[1]}`);
      assert(state.updateStatus === 'UPDATE AVAILABLE', `Unexpected plugin status: ${state.updateStatus}`);
      assert(state.platform === 'mac', `Unexpected platform: ${state.platform}`);
      assert(/^Built for Apple Silicon Mac \(M-series\)$/.test(state.footer), `Unexpected footer: ${state.footer}`);
      assert(/^\d+\.\d+\.\d+$/.test(state.footerVersion), `Footer version missing: ${state.footerVersion}`);
      assert(state.footerFlower, 'Footer should render the kyrolll flower mark');
      assert(state.footerFlower.src.includes('kyrolll-flower.png'), `Unexpected footer flower: ${state.footerFlower.src}`);
      assert(state.footerFlower.width >= 24 && state.footerFlower.width === state.footerFlower.height, `Footer flower should be a clear square mark, got ${state.footerFlower.width}x${state.footerFlower.height}`);
      assert(state.footerFlower.loaded, 'Footer flower mark failed to load');
      assert(!state.footerWordmark, 'Footer should show only the flower mark, not a kyrolll wordmark lockup');
      assert(!state.footerLegacyLockup, 'Footer should not use the old tiny lockup icon');
      assert(!/kyrolll/i.test(state.footerText), `Footer should not include kyrolll text: ${state.footerText}`);
      assert(
        state.footerText.includes(state.footerVersion) && state.footerText.includes(state.footer),
        `Footer should read version + platform label: ${state.footerText}`
      );
      assert(state.titlebarBrand, 'kyrolll wordmark missing from the title bar');
      assert(state.cardIndexBadges === 0, `Plugin card must not show an index badge, found ${state.cardIndexBadges}`);

      // Catalog hierarchy: crisp tabs, live counters, search and format filter.
      assert(state.viewTabs.length === 2, `Expected 2 view tabs, got ${state.viewTabs.length}`);
      assert(state.activeView === 'catalog', `Expected the catalog tab to be active, got ${state.activeView}`);
      assert(state.viewTabs[0].count === '02', `Catalog tab count wrong: ${state.viewTabs[0].count}`);
      assert(state.viewTabs[1].count === '01', `Installed tab count wrong: ${state.viewTabs[1].count}`);
      assert(state.catalogCount === '02', `Catalog counter wrong: ${state.catalogCount}`);
      assert(state.installedCount === '01', `Installed counter wrong: ${state.installedCount}`);
      assert(state.catalogTitle === 'Catalog', `Catalog title wrong: ${state.catalogTitle}`);
      assert(/02 in catalog/i.test(state.catalogSummary), `Catalog summary wrong: ${state.catalogSummary}`);
      assert(state.searchPresent && state.filterPresent, 'Search and format filter should be present');

      // 3D showcase: cards carry layered lighting and respond to the pointer.
      assert(state.tiltSurfaces === 2, `Expected 2 tilt surfaces, got ${state.tiltSurfaces}`);
      assert(state.tiltGlare === 2 && state.tiltSheen === 2, 'Expected glare and sheen layers on every card');
      const tilt = await win.webContents.executeJavaScript(`(async () => {
        const surface = document.querySelector('.plugin-card .card-preview[data-tilt]');
        const rect = surface.getBoundingClientRect();
        const fire = (type, extra) =>
          surface.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', ...extra }));
        fire('pointermove', { clientX: rect.left + rect.width * 0.8, clientY: rect.top + rect.height * 0.2 });
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const engaged = {
          tilting: surface.classList.contains('is-tilting'),
          rx: surface.style.getPropertyValue('--rx'),
          ry: surface.style.getPropertyValue('--ry'),
          glow: surface.style.getPropertyValue('--glow'),
        };
        fire('pointerout', { relatedTarget: null });
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const settled = {
          tilting: surface.classList.contains('is-tilting'),
          rx: surface.style.getPropertyValue('--rx'),
          ry: surface.style.getPropertyValue('--ry'),
          glow: surface.style.getPropertyValue('--glow'),
        };
        return { engaged, settled };
      })()`);
      console.log('tilt state', JSON.stringify(tilt));
      assert(tilt.engaged.tilting, 'Pointer move should engage the 3D tilt');
      assert(tilt.engaged.rx !== '0deg' && tilt.engaged.ry !== '0deg', `Tilt rotation missing: ${JSON.stringify(tilt.engaged)}`);
      assert(tilt.engaged.glow === '1', `Sheen should light up on hover: ${JSON.stringify(tilt.engaged)}`);
      assert(!tilt.settled.tilting, 'Leaving should clear the tilt class');
      assert(
        tilt.settled.rx === '0deg' && tilt.settled.ry === '0deg' && tilt.settled.glow === '0',
        `Leaving should reset the tilt: ${JSON.stringify(tilt.settled)}`
      );

      // Search and format filtering operate on the catalog without a reload.
      const search = await win.webContents.executeJavaScript(`(async () => {
        const input = document.querySelector('#catalog-search');
        const wait = () => new Promise((resolve) => setTimeout(resolve, 120));
        input.value = 'haze';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await wait();
        const matched = {
          cards: document.querySelectorAll('.plugin-card').length,
          names: [...document.querySelectorAll('.plugin-card .plugin-name')].map((name) => name.textContent.trim()),
          summary: document.querySelector('#catalog-summary')?.textContent?.trim() || '',
          clearHidden: document.querySelector('#search-clear')?.hidden ?? true,
        };
        input.value = 'zzzz';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await wait();
        const empty = {
          cards: document.querySelectorAll('.plugin-card').length,
          title: document.querySelector('.catalog-empty h3')?.textContent?.trim() || '',
        };
        document.querySelector('[data-action="clear-search"]').click();
        await wait();
        const cleared = {
          cards: document.querySelectorAll('.plugin-card').length,
          value: input.value,
          summary: document.querySelector('#catalog-summary')?.textContent?.trim() || '',
        };
        return { matched, empty, cleared };
      })()`);
      console.log('search state', JSON.stringify(search));
      assert(search.matched.cards === 1 && search.matched.names[0].includes('HAZE'), `Search did not isolate HAZE: ${JSON.stringify(search.matched)}`);
      assert(!search.matched.clearHidden, 'Search clear control should appear while filtering');
      assert(search.empty.cards === 0 && /No plugins match/i.test(search.empty.title), `Empty search state missing: ${JSON.stringify(search.empty)}`);
      assert(search.cleared.cards === 2 && search.cleared.value === '', `Clearing search did not restore the catalog: ${JSON.stringify(search.cleared)}`);

      const filtered = await win.webContents.executeJavaScript(`(async () => {
        const select = document.querySelector('#format-filter');
        const wait = () => new Promise((resolve) => setTimeout(resolve, 120));
        select.value = 'AU';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        await wait();
        const au = [...document.querySelectorAll('.plugin-card .plugin-name')].map((name) => name.textContent.trim());
        select.value = 'VST3';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        await wait();
        const vst3 = [...document.querySelectorAll('.plugin-card .plugin-name')].map((name) => name.textContent.trim());
        select.value = 'all';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        await wait();
        return { au, vst3 };
      })()`);
      console.log('format filter', JSON.stringify(filtered));
      assert(filtered.au.length === 1 && filtered.au[0].includes('SOUL'), `AU filter wrong: ${JSON.stringify(filtered.au)}`);
      assert(filtered.vst3.length === 2, `VST3 filter wrong: ${JSON.stringify(filtered.vst3)}`);

      // Installed is a real view, not a showcase banner.
      const installedView = await win.webContents.executeJavaScript(`(async () => {
        document.querySelector('[data-action="set-view"][data-view="installed"]').click();
        await new Promise((resolve) => setTimeout(resolve, 120));
        return {
          activeView: document.querySelector('.view-tab.is-active')?.dataset.view || '',
          cards: document.querySelectorAll('.plugin-card').length,
          names: [...document.querySelectorAll('.plugin-card .plugin-name')].map((name) => name.textContent.trim()),
          title: document.querySelector('#catalog-title')?.textContent?.trim() || '',
          summary: document.querySelector('#catalog-summary')?.textContent?.trim() || '',
        };
      })()`);
      console.log('installed view', JSON.stringify(installedView));
      assert(installedView.activeView === 'installed', `Installed tab did not activate: ${installedView.activeView}`);
      assert(installedView.cards === 1 && installedView.names[0].includes('SOUL'), `Installed view should only list SOUL: ${JSON.stringify(installedView)}`);
      assert(installedView.title === 'Installed', `Installed title wrong: ${installedView.title}`);
      assert(/01 installed/i.test(installedView.summary), `Installed summary wrong: ${installedView.summary}`);

      await win.webContents.executeJavaScript(
        "document.querySelector('[data-action=\"set-view\"][data-view=\"catalog\"]').click()"
      );
      await new Promise((resolve) => setTimeout(resolve, 120));

      // Detail view surfaces overview, release notes, specs and uninstall.
      const detail = await win.webContents.executeJavaScript(`(async () => {
        document.querySelector('.plugin-card[data-plugin-id="kyrolll-soul"]').click();
        await new Promise((resolve) => setTimeout(resolve, 150));
        const text = (sel) => document.querySelector(sel)?.textContent?.trim() || '';
        return {
          visible: !document.querySelector('#plugin-detail').hidden,
          catalogHidden: document.querySelector('#catalog-section').hidden,
          name: text('.detail-name'),
          overview: text('.detail-description'),
          notes: document.querySelectorAll('.detail-notes li').length,
          specs: [...document.querySelectorAll('.spec-list .detail-label')].map((label) => label.textContent.trim()),
          uninstall: document.querySelectorAll('#plugin-detail [data-action="uninstall"]').length,
          installLabel: text('#plugin-detail [data-action="install"]'),
          showcase: Boolean(document.querySelector('#plugin-detail .detail-showcase[data-tilt]')),
          showcaseGlare: Boolean(document.querySelector('#plugin-detail .detail-showcase .tilt-glare')),
          back: Boolean(document.querySelector('#plugin-detail [data-action="back-to-catalog"]')),
        };
      })()`);
      console.log('detail state', JSON.stringify(detail));
      assert(detail.visible && detail.catalogHidden, 'Detail view did not replace the catalog');
      assert(detail.name.includes('SOUL'), `Detail name wrong: ${detail.name}`);
      assert(/UI smoke entry/i.test(detail.overview), `Detail overview missing: ${detail.overview}`);
      assert(detail.notes >= 1, 'Detail view should list release notes');
      assert(detail.specs.length >= 7, `Expected technical specs, got ${JSON.stringify(detail.specs)}`);
      assert(detail.specs.includes('Identifier') && detail.specs.includes('Channel'), `Specs missing identifier/channel: ${JSON.stringify(detail.specs)}`);
      assert(detail.uninstall === 1, 'Detail view should expose a single uninstall control');
      assert(detail.installLabel === 'Update', `Detail action should say Update, got ${detail.installLabel}`);
      assert(detail.showcase && detail.showcaseGlare, 'Detail showcase should be a layered 3D surface');
      assert(detail.back, 'Detail view should offer a back-to-catalog control');

      const back = await win.webContents.executeJavaScript(`(async () => {
        document.querySelector('#plugin-detail [data-action="back-to-catalog"]').click();
        await new Promise((resolve) => setTimeout(resolve, 120));
        return {
          catalogVisible: !document.querySelector('#catalog-section').hidden,
          detailHidden: document.querySelector('#plugin-detail').hidden,
          cards: document.querySelectorAll('.plugin-card').length,
          activeView: document.querySelector('.view-tab.is-active')?.dataset.view || '',
        };
      })()`);
      console.log('back state', JSON.stringify(back));
      assert(back.catalogVisible && back.detailHidden, 'Back should restore the catalog');
      assert(back.cards === 2 && back.activeView === 'catalog', `Catalog did not restore: ${JSON.stringify(back)}`);

      console.log('SMOKE UI OK');
    } catch (err) {
      console.error('SMOKE UI FAIL:', err.stack || err.message);
      process.exitCode = 1;
    } finally {
      app.quit();
    }
  });
});
