// No installation needed: node --test tests/check.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const content = read('content.js');
const popup = read('popup.js');
const popupSnow = read('popup-snow.js');
const nav = read('navigation.js');
const courseLinks = read('course-links.js');
const syllabusContrast = read('syllabus-contrast.js');
const discussionEditor = read('discussion-editor.js');
const tick = () => new Promise((resolve) => setImmediate(resolve));

function harness(initial = {}, pending) {
  const attributes = {};
  const listeners = [];
  const state = { ...initial };
  const chrome = { storage: {
    local: {
      get: async (defaults) => pending ? await pending : { ...defaults, ...state },
      set: async (values) => {
        const changes = {};
        for (const [key, value] of Object.entries(values)) {
          changes[key] = { oldValue: state[key], newValue: value };
          state[key] = value;
        }
        listeners.forEach((fn) => fn(changes, 'local'));
      }
    },
    onChanged: { addListener: (fn) => listeners.push(fn) }
  } };
  const cards = ['terminal', 'charcoal', 'ayu-axiom', 'asuka'].map((theme) => ({
    dataset: { theme }, disabled: true, attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, fn) { this[name] = fn; }
  }));
  const status = { hidden: true };
  const close = { addEventListener(name, fn) { this[name] = fn; } };
  const documents = { attributes: {}, disabled: true, listenerCounts: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, fn) { this.listenerCounts[name] = (this.listenerCounts[name] || 0) + 1; this[name] = fn; } };
  let closed = false;
  const document = {
    readyState: 'complete',
    querySelector: () => ({}),
    documentElement: {
      classList: { toggle() {} },
      setAttribute: (key, value) => { attributes[key] = value; }
    },
    querySelectorAll: () => cards,
    getElementById: (id) => id === 'close' ? close : id === 'invert-documents' ? documents : status
  };
  const window = { close: () => { closed = true; } };
  return { chrome, document, attributes, state, listeners, cards, status, close, documents,
    closed: () => closed, run: (source) => vm.runInNewContext(source, { chrome, document, window }) };
}
const selected = (h) => h.cards.filter((card) => card.attributes['aria-pressed'] === 'true').map((card) => card.dataset.theme);

test('MV3 limits site access to hosted Canvas, with storage and local assets', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.permissions, ['storage']);
  const site = m.content_scripts[0].matches;
  assert.equal(site.length, 1);
  assert.match(site[0], /^https:\/\/(?:\*|[a-z0-9-]+)\.instructure\.com\/\*$/);
  assert.equal(m.content_scripts[0].run_at, 'document_start');
  assert.equal(m.content_scripts[0].all_frames, false);
  assert.deepEqual(m.content_scripts[0].css, ['palette.css', 'theme.css', 'navigation.css', 'typography.css',
    'dashboard.css', 'document-preview.css', 'course-links.css', 'page-refresh.css', 'canvas-surfaces.css',
    'inbox-controls.css', 'course-home.css', 'discussion-thread.css']);
  assert.deepEqual(m.content_scripts[0].js, ['content.js']);
  assert.deepEqual(m.content_scripts[1], { matches: site,
    js: ['navigation.js', 'course-links.js', 'syllabus-contrast.js', 'discussion-editor.js'], run_at: 'document_idle', all_frames: false });
  assert.equal(m.action.default_popup, 'popup.html');
  for (const key of ['background', 'host_permissions', 'optional_permissions', 'optional_host_permissions',
    'externally_connectable', 'update_url']) assert.equal(m[key], undefined);
  assert.match(m.content_security_policy.extension_pages, /connect-src 'none'/);
  assert.match(m.content_security_policy.extension_pages, /img-src 'self'/);
  for (const name of [...m.content_scripts.flatMap((script) => script.js || []), ...m.content_scripts[0].css, m.action.default_popup,
    'popup.css', 'popup.js', 'popup-snow.css', 'popup-snow.js', ...Object.values(m.icons)]) assert.ok(read(name).length);
  assert.match(read('popup.html'), /<title>CANVAS OPTIMIZER<\/title>/);
  assert.match(read('popup.html'), /<script src="popup-snow\.js" defer>/);
  assert.match(read('popup.html'), /<link rel="stylesheet" href="popup-snow\.css">/);
  assert.doesNotMatch(read('popup.html'), /id="enabled"|<select/);
});

test('runtime has no network APIs, remote code/fonts, sensitive reads or polling', () => {
  assert.doesNotMatch(content + popup + popupSnow + nav + courseLinks + syllabusContrast + discussionEditor, /\b(fetch|XMLHttpRequest|WebSocket|EventSource|eval|setInterval|MutationObserver)\b|sendBeacon|document\.cookie|localStorage|storage\.sync|chrome\.(tabs|cookies|history|scripting)|innerHTML/);
  const localStyles = ['palette.css', 'theme.css', 'typography.css', 'dashboard.css',
    'page-refresh.css', 'canvas-surfaces.css', 'inbox-controls.css',
    'course-home.css', 'discussion-thread.css'].map(read).join('\n');
  assert.doesNotMatch(localStyles, /url\s*\(|@import|@font-face|(?<!backdrop-)filter\s*:|display\s*:\s*none|visibility\s*:\s*hidden/i);
  const popupCss = read('popup.css');
  for (const [, url] of popupCss.matchAll(/url\("([^"]+)"\)/g)) {
    assert.match(url, /^assets\/art\/[a-z0-9-]+\.png$/);
    assert.ok(readFileSync(new URL('../' + url, import.meta.url)).length);
  }
  // This scoped stylesheet intentionally removes the requested footer separator.
  // Keep the no-hiding guard for all other theme layers, and the no-assets/code
  // guard here; native links and their behavior are reused without any new JS.
  assert.doesNotMatch(read('course-links.css'), /url\s*\(|@import|@font-face|\bfilter\s*:|visibility\s*:\s*hidden/i);
  assert.match(read('theme.css'), /@media screen/);
  assert.match(read('theme.css'), /html:root\[data-canvas-optimizer-page\]:not\(\[data-canvas-optimizer-enabled="off"\]\)/);
});

function syllabusFixture(colors, { present = true, kind = 'syllabus', pathname = '/', delayed = false } = {}) {
  const marker = 'data-canvas-optimizer-syllabus-ink';
  const makeNode = (backgroundColor, parentElement, { image = 'none', editing = false } = {}) => ({
    style: { backgroundColor, backgroundImage: image },
    parentElement,
    ink: null,
    closest: () => editing ? {} : null,
    setAttribute(name, value) { assert.equal(name, marker); this.ink = value; },
    removeAttribute(name) { assert.equal(name, marker); this.ink = null; }
  });
  const syllabus = makeNode('rgba(0, 0, 0, 0)', null);
  const headings = colors.map(({ paint, wrapper, element = 'h2', ...options }) => ({
    ...makeNode(paint, wrapper ? makeNode(wrapper, syllabus) : syllabus, options), element
  }));
  syllabus.querySelectorAll = (selector) => headings.filter(({ element }) =>
    selector.split(',').some((part) => part.trim() === element));
  const listeners = [];
  const frames = [];
  const loadListeners = [];
  let pageRendered = !delayed;
  const wiki = { querySelector: (selector) => {
    assert.equal(selector, '.show-content.user_content');
    return pageRendered ? syllabus : null;
  } };
  const content = { querySelector: (selector) => {
    if (selector === '#course_syllabus.user_content') return kind === 'syllabus' ? syllabus : null;
    assert.equal(selector, '#wiki_page_show');
    return kind === 'wiki' ? wiki : null;
  } };
  vm.runInNewContext(syllabusContrast, {
    document: { readyState: delayed ? 'interactive' : 'complete', querySelector: () => present ? content : null },
    location: { pathname },
    window: { addEventListener: (type, fn, options) => {
      assert.equal(type, 'load');
      assert.equal(options.once, true);
      loadListeners.push(fn);
    } },
    getComputedStyle: (element) => element.style,
    chrome: { storage: { onChanged: { addListener: (fn) => listeners.push(fn) } } },
    requestAnimationFrame: (fn) => frames.push(fn)
  });
  return { headings, listeners, frames, loadListeners, renderPage: () => {
    pageRendered = true;
    for (const listener of loadListeners) listener();
  } };
}

test('syllabus scans only rendered headings and chooses foreground from the actual solid fill', () => {
  const transparent = 'rgba(0, 0, 0, 0)';
  const fixture = syllabusFixture([
    { paint: 'rgb(110, 195, 224)' },
    { paint: transparent, wrapper: 'rgb(183, 225, 170)' },
    { paint: 'rgb(24, 55, 42)' },
    { paint: transparent },
    { paint: 'rgba(220, 240, 190, 0.5)' },
    { paint: 'rgb(110, 195, 224)', image: 'linear-gradient(red, blue)' },
    { paint: 'rgb(110, 195, 224)', editing: true }
  ]);
  assert.deepEqual(fixture.headings.map(({ ink }) => ink), ['dark', 'dark', 'light', null, null, null, null]);
  assert.equal(syllabusFixture([], { present: false }).listeners.length, 0);
});

test('syllabus refreshes changed background paint after the local theme updates', () => {
  const fixture = syllabusFixture([{ paint: 'rgb(110, 195, 224)' }]);
  const [listener] = fixture.listeners;
  fixture.headings[0].style.backgroundColor = 'rgba(0, 0, 0, 0)';
  listener({ theme: { newValue: 'terminal' } }, 'sync');
  listener({ background: { newValue: null } }, 'local');
  assert.equal(fixture.frames.length, 0);
  listener({ theme: { newValue: 'terminal' } }, 'local');
  assert.equal(fixture.frames.length, 1);
  fixture.frames[0]();
  assert.equal(fixture.headings[0].ink, null);
});

test('course Pages and Home use their rendered body and keep table labels readable', () => {
  const colors = [{ paint: 'rgb(110, 195, 224)' }, { paint: 'rgb(213, 213, 213)', element: 'caption' },
    { paint: 'rgba(0, 0, 0, 0)', element: 'th' }];
  const page = syllabusFixture(colors, { kind: 'wiki', pathname: '/courses/42/pages/overview-and-policies' });
  assert.deepEqual(page.headings.map(({ ink }) => ink), ['dark', 'dark', null]);
  assert.equal(page.loadListeners.length, 0);

  const home = syllabusFixture(colors, { kind: 'wiki', pathname: '/courses/42' });
  assert.deepEqual(home.headings.map(({ ink }) => ink), ['dark', 'dark', null]);
  const pagesIndex = syllabusFixture(colors, { kind: 'wiki', pathname: '/courses/42/pages' });
  assert.equal(pagesIndex.listeners.length, 0);
});

test('a late Pages mount is scanned once after the page finishes loading', () => {
  const page = syllabusFixture([{ paint: 'rgb(110, 195, 224)' }], {
    kind: 'wiki', pathname: '/courses/42/pages/overview-and-policies', delayed: true
  });
  assert.equal(page.headings[0].ink, null);
  assert.equal(page.loadListeners.length, 1);
  page.renderPage();
  assert.equal(page.headings[0].ink, 'dark');
});

function discussionEditorFixture({ pathname = '/courses/42/discussion_topics/7', initiallyOpen = true } = {}) {
  const styleId = 'canvas-optimizer-discussion-editor-style';
  let style = null;
  const head = {
    querySelector(selector) { assert.equal(selector, '#' + styleId); return style; },
    append(node) { assert.equal(style, null); assert.equal(node.id, styleId); style = node; }
  };
  const editor = {
    head,
    get body() { throw new Error('The editable body must stay outside the style routine'); },
    createElement(tag) {
      assert.equal(tag, 'style');
      return { textContent: '', remove() { style = null; } };
    }
  };
  const frame = {
    contentDocument: editor,
    matches(selector) { return selector.includes('iframe.tox-edit-area__iframe'); }
  };
  const frames = initiallyOpen ? [frame] : [];
  const settings = {
    '--ncd-discussion-editor-style': 'on',
    '--ncd-bg': '#0d1016', '--ncd-text': '#bfbdb6', '--ncd-link': '#91a2ff'
  };
  let onLoad, onChange;
  vm.runInNewContext(discussionEditor, {
    location: { pathname },
    document: {
      documentElement: {},
      querySelectorAll: () => frames,
      addEventListener(name, fn, capture) { assert.equal(name, 'load'); assert.equal(capture, true); onLoad = fn; }
    },
    getComputedStyle: () => ({ getPropertyValue: (name) => settings[name] || '' }),
    chrome: { storage: { onChanged: { addListener: (fn) => { onChange = fn; } } } },
    requestAnimationFrame: (fn) => fn()
  });
  return { frame, frames, onLoad, onChange, settings, style: () => style };
}

test('discussion editor styles only its iframe head, updates the palette, and removes the style on theme-off', () => {
  const fixture = discussionEditorFixture();
  const originalStyle = fixture.style();
  assert.match(originalStyle.textContent, /body#tinymce\.mce-content-body[\s\S]*background-color: #0d1016/);
  Object.assign(fixture.settings, { '--ncd-bg': '#fff5ef', '--ncd-color-scheme': 'light' });
  fixture.onChange({ theme: {} }, 'local');
  assert.equal(fixture.style(), originalStyle);
  assert.match(fixture.style().textContent, /color-scheme: light; background-color: #fff5ef/);
  fixture.settings['--ncd-discussion-editor-style'] = '';
  fixture.onChange({ enabled: {} }, 'local');
  assert.equal(fixture.style(), null);
});

test('a late discussion reply frame is styled while other pages and unrecognized frames are skipped', () => {
  const fixture = discussionEditorFixture({ initiallyOpen: false });
  fixture.onLoad({ target: { matches: () => false, get contentDocument() { throw new Error('unrelated frame'); } } });
  fixture.onLoad({ target: { matches: () => true, contentDocument: null } });
  assert.equal(fixture.style(), null);
  fixture.onLoad({ target: fixture.frame });
  assert.ok(fixture.style());
  const other = discussionEditorFixture({ pathname: '/courses/42/assignments/7' });
  assert.equal(other.onLoad, undefined);
  assert.equal(other.style(), null);
});

function courseImageHarness(options = {}) {
  const opened = [], listeners = [];
  const link = {
    getAttribute: () => options.href || '/courses/42',
    closest: () => options.card === false ? null : {}
  };
  const document = {
    documentElement: { hasAttribute: () => true, getAttribute: () => options.off ? 'off' : 'on' },
    getElementById: () => ({ contains: () => options.contained !== false,
      querySelector: () => options.dashboard === false ? null : {} }),
    addEventListener(name, fn, capture) {
      assert.equal(name, 'click'); assert.equal(capture, true); listeners.push(fn);
    }
  };
  vm.runInNewContext(courseLinks, { document, location: {
    pathname: options.path || '/', origin: 'https://campus.example.test'
  }, URL, window: { open: (...args) => { opened.push(args); return null; } } });
  return { opened, listeners, click: (extra = {}) => {
    const event = { button: 0, isTrusted: true, defaultPrevented: false,
      target: { closest: () => options.target && options.target !== 'course' ? null : link },
      preventDefault() { this.defaultPrevented = true; }, ...extra };
    listeners.forEach(fn => fn(event)); return event;
  } };
}

test('ordinary course-image clicks open a new tab without exposing an opener', () => {
  const h = courseImageHarness();
  assert.equal(h.click().defaultPrevented, true);
  assert.deepEqual(h.opened, [['https://campus.example.test/courses/42', '_blank', 'noopener']]);
});

test('gradebook/controls, modified clicks, untrusted events and theme-off retain native behavior', () => {
  for (const options of [{ target: 'gradebook' }, { target: 'settings' }, { target: 'details' },
    { off: true }, { card: false }, { contained: false }, { dashboard: false }]) {
    const h = courseImageHarness(options); assert.equal(h.click().defaultPrevented, false); assert.deepEqual(h.opened, []);
  }
  for (const event of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { isTrusted: false }]) {
    const h = courseImageHarness(); assert.equal(h.click(event).defaultPrevented, false); assert.deepEqual(h.opened, []);
  }
});

test('course-image navigation rejects other origins/non-course URLs and skips other pages', () => {
  for (const href of ['https://example.test/courses/42', '/courses/42/grades', 'javascript:alert(1)', 'http://[']) {
    const h = courseImageHarness({ href }); assert.equal(h.click().defaultPrevented, false); assert.deepEqual(h.opened, []);
  }
  const other = courseImageHarness({ path: '/courses/42' }); assert.equal(other.listeners.length, 0);
});

test('delegated course-image navigation handles cards appearing or changing after startup', () => {
  const options = { dashboard: false };
  const h = courseImageHarness(options); assert.equal(h.click().defaultPrevented, false);
  options.dashboard = true; options.href = '/courses/43'; h.click();
  options.href = '/courses/44'; h.click();
  assert.deepEqual(h.opened.map(args => args[0]), [
    'https://campus.example.test/courses/43',
    'https://campus.example.test/courses/44'
  ]);
});

test('default on, saved off, and storage events across open pages', async () => {
  for (const initial of [{}, { enabled: true }, { enabled: false }]) {
    const h = harness(initial);
    h.run(content);
    await tick();
    assert.equal(h.attributes['data-canvas-optimizer-enabled'], initial.enabled === false ? 'off' : 'on');
    await h.chrome.storage.local.set({ enabled: false });
    assert.equal(h.attributes['data-canvas-optimizer-enabled'], 'off');
    await h.chrome.storage.local.set({ enabled: true });
    assert.equal(h.attributes['data-canvas-optimizer-enabled'], 'on');
    h.listeners[0]({ enabled: { newValue: false } }, 'sync');
    assert.equal(h.attributes['data-canvas-optimizer-enabled'], 'on');
    h.listeners[0]({ enabled: {} }, 'local');
    assert.equal(h.attributes['data-canvas-optimizer-enabled'], 'on');
  }
});

test('document inversion defaults off, accepts only true and stays independent of theme choices', async () => {
  for (const [value, expected] of [[undefined, 'off'], [false, 'off'], [true, 'on'], ['true', 'off']]) {
    const h = harness({ invertDocuments: value, theme: 'charcoal' });
    h.run(content); h.run(popup); await tick();
    assert.equal(h.attributes['data-canvas-optimizer-invert-documents'], expected);
    assert.equal((h.documents.attributes['aria-pressed'] === 'true'), expected === 'on');
    assert.equal(h.documents.disabled, false);
    assert.equal(h.documents.listenerCounts.click, 1);
  }
  const h = harness({ theme: 'charcoal', enabled: false });
  h.run(content); h.run(popup); await tick();
  await h.documents.click();
  assert.deepEqual(h.state, { theme: 'charcoal', enabled: false, invertDocuments: true });
  assert.equal(h.attributes['data-canvas-optimizer-enabled'], 'off');
  assert.equal(h.attributes['data-canvas-optimizer-invert-documents'], 'on');
  const reopened = harness(h.state); reopened.run(popup); await tick();
  assert.equal((reopened.documents.attributes['aria-pressed'] === 'true'), true);
  await reopened.documents.click();
  assert.equal(reopened.state.invertDocuments, false);
  assert.equal(reopened.documents.attributes['aria-pressed'], 'false');
  await h.cards[3].click();
  assert.equal(h.state.invertDocuments, true);
  assert.equal(h.attributes['data-canvas-optimizer-theme'], 'asuka');
});

test('document preference handles cross-tab changes, deletion, stale reads and failed saves', async () => {
  const h = harness(); h.run(content); h.run(popup); await tick();
  await h.chrome.storage.local.set({ invertDocuments: true });
  assert.equal((h.documents.attributes['aria-pressed'] === 'true'), true);
  for (const listener of h.listeners) listener({ invertDocuments: { newValue: false } }, 'sync');
  assert.equal((h.documents.attributes['aria-pressed'] === 'true'), true);
  for (const listener of h.listeners) listener({ invertDocuments: {} }, 'local');
  assert.equal((h.documents.attributes['aria-pressed'] === 'true'), false);
  assert.equal(h.attributes['data-canvas-optimizer-invert-documents'], 'off');
  h.chrome.storage.local.set = async () => { throw Error('Unavailable'); };
  await h.documents.click();
  assert.equal((h.documents.attributes['aria-pressed'] === 'true'), false);
  assert.equal(h.documents.disabled, false);
  assert.match(h.status.textContent, /Could not save/);

  let finish;
  const stale = harness({}, new Promise(resolve => { finish = resolve; }));
  stale.run(content); stale.run(popup);
  for (const listener of stale.listeners) listener({ invertDocuments: { newValue: true } }, 'local');
  finish({ enabled: true, theme: 'terminal', invertDocuments: false }); await tick();
  assert.equal((stale.documents.attributes['aria-pressed'] === 'true'), true);
  assert.equal(stale.attributes['data-canvas-optimizer-invert-documents'], 'on');

  const saving = harness(); saving.run(popup); await tick();
  saving.chrome.storage.local.set = () => new Promise(resolve => { finish = resolve; });
  const pending = saving.documents.click();
  for (const listener of saving.listeners) listener({ invertDocuments: { newValue: false } }, 'local');
  finish(); await pending;
  assert.equal((saving.documents.attributes['aria-pressed'] === 'true'), false);
});

test('the only inversion is opt-in PDF/DOCX iframe presentation, excluding Asuka and theme-off', () => {
  const css = read('document-preview.css');
  assert.match(css, /@media screen/);
  assert.match(css, /html:root\[data-canvas-optimizer-page\]\[data-canvas-optimizer-invert-documents="on"\]:not\(\[data-canvas-optimizer-enabled="off"\]\):not\(\[data-canvas-optimizer-theme="asuka"\]\)/);
  assert.match(css, /iframe\.ef-file-preview-frame:is\(\[aria-label\$="\.pdf" i\], \[aria-label\$="\.docx" i\]\)/);
  assert.equal([...css.matchAll(/\bfilter\s*:/g)].length, 1);
  assert.match(css, /filter: invert\(1\) hue-rotate\(180deg\) brightness\(var\(--ncd-document-brightness\)\) sepia\(var\(--ncd-document-warmth\)\) !important;/);
  assert.match(css, /mix-blend-mode: screen/);
  assert.match(css, /isolation: isolate/);
  assert.match(css, /\.ef-file-preview-header :is\(h1, button, a, span\)\s*\{\s*font-family: var\(--ncd-ui-font\) !important;/);
  assert.doesNotMatch(css, /url\s*\(|@import|@font-face|display\s*:\s*none|visibility\s*:\s*hidden/i);
  assert.match(read('popup.html'), /id="invert-documents"[^>]*disabled/);
  assert.match(read('popup.html'), /PDF Invert/);
});

test('document paper maps to each palette background and Twilight ink is warm', () => {
  const css = read('document-preview.css');
  const brightness = [...css.matchAll(/--ncd-document-brightness:\s*([\d.]+);/g)].map(([, n]) => Number(n));
  const warmth = [...css.matchAll(/--ncd-document-warmth:\s*([\d.]+);/g)].map(([, n]) => Number(n));
  assert.equal(brightness.length, 3);
  assert.deepEqual(warmth, [0, .17]);
  const paletteBlocks = [...read('palette.css').matchAll(/:root[^{}]*\{([^}]+)\}/g)].slice(0, 3);
  const rgb = hex => hex.match(/\w\w/g).map(n => parseInt(n, 16) / 255);
  const linear = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  const lum = values => values.map(linear).reduce((sum, n, i) => sum + n * [.2126, .7152, .0722][i], 0);
  paletteBlocks.forEach(([, block], i) => {
    const paper = rgb(block.match(/--ncd-bg: #([a-f0-9]{6})/)[1]);
    const targetInk = rgb(block.match(/--ncd-text: #([a-f0-9]{6})/)[1]);
    const s = i === 2 ? warmth[1] : 0;
    // W3C sepia matrix row sums for neutral input, then screen over palette bg.
    const apply = source => paper.map((bg, channel) => {
      const filtered = (1 - source) * brightness[i] * (1 + [.351, .203, -.063][channel] * s);
      return bg + (1 - bg) * filtered;
    });
    const white = apply(1), black = apply(0);
    assert.deepEqual(white, paper);
    assert.ok((lum(black) + .05) / (lum(white) + .05) >= 7);
    black.forEach((value, channel) => assert.ok(Math.abs(value - targetInk[channel]) * 255 < 7));
    if (i === 2) assert.ok(black[0] > black[1] && black[1] > black[2]);
  });
});

test('old theme IDs, Asuka, and invalid/deleted values keep predictable defaults', async () => {
  for (const [theme, expected] of [[undefined, 'terminal'], ['charcoal', 'charcoal'],
    ['terminal', 'terminal'], ['ayu-axiom', 'ayu-axiom'], ['asuka', 'asuka'], ['invalid', 'terminal']]) {
    const h = harness({ enabled: false, theme });
    h.run(content); await tick();
    assert.equal(h.attributes['data-canvas-optimizer-enabled'], 'off');
    assert.equal(h.attributes['data-canvas-optimizer-theme'], expected);
    h.listeners[0]({ theme: {} }, 'local');
    assert.equal(h.attributes['data-canvas-optimizer-theme'], 'terminal');
  }
});

test('each card atomically enables and saves its theme, updates Canvas and survives reopen', async () => {
  for (const theme of ['terminal', 'charcoal', 'ayu-axiom', 'asuka']) {
    const h = harness({ enabled: false, theme: 'charcoal' });
    h.run(content); h.run(popup); await tick();
    assert.deepEqual(selected(h), []);
    await h.cards.find((card) => card.dataset.theme === theme).click();
    assert.deepEqual(h.state, { enabled: true, theme });
    assert.equal(h.attributes['data-canvas-optimizer-enabled'], 'on');
    assert.equal(h.attributes['data-canvas-optimizer-theme'], theme);
    assert.deepEqual(selected(h), [theme]);
    const reopened = harness(h.state); reopened.run(popup); await tick();
    assert.deepEqual(selected(reopened), [theme]);
    await reopened.cards.find((card) => card.dataset.theme === theme).click();
    assert.deepEqual(selected(reopened), []);
    assert.deepEqual(reopened.state, { enabled: false, theme });
  }
});

test('Twilight is a display rename of the existing saved Ayu/Axiom theme', async () => {
  const h = harness({ theme: 'ayu-axiom' }); h.run(popup); await tick();
  assert.deepEqual(selected(h), ['ayu-axiom']);
  assert.equal(h.status.textContent, "");
  assert.equal(h.status.hidden, true);
  h.close.click(); assert.equal(h.closed(), true);
});

test('storage failures retain defaults or restore the previous selected card', async () => {
  const h = harness();
  h.chrome.storage.local.get = async () => { throw Error('Unavailable'); };
  h.run(content); h.run(popup); await tick();
  assert.deepEqual(h.attributes, { 'data-canvas-optimizer-page': '' });
  assert.ok(h.cards.every((card) => card.disabled));
  assert.match(h.status.textContent, /Could not load/);
  assert.equal(h.status.hidden, false);
  const p = harness({ theme: 'ayu-axiom' }); p.run(popup); await tick();
  p.chrome.storage.local.set = async () => { throw Error('Unavailable'); };
  await p.cards[3].click();
  assert.deepEqual(selected(p), ['ayu-axiom']);
  assert.ok(p.cards.every((card) => !card.disabled));
  assert.match(p.status.textContent, /Could not save/);
  assert.equal(p.status.hidden, false);
});

test('per-key initial-read races and a newer remote save preserve the latest preferences', async () => {
  for (const key of ['theme', 'enabled']) {
    let resolve;
    const h = harness({}, new Promise((r) => { resolve = r; }));
    h.run(content); h.run(popup);
    for (const listener of h.listeners) listener({ [key]: { newValue: key === 'theme' ? 'asuka' : false } }, 'local');
    resolve({ enabled: true, theme: 'terminal' }); await tick();
    assert.equal(h.attributes['data-canvas-optimizer-enabled'], key === 'enabled' ? 'off' : 'on');
    assert.deepEqual(selected(h), key === 'enabled' ? [] : ['asuka']);
  }
  const h = harness(); h.run(popup); await tick();
  let finish;
  h.chrome.storage.local.set = () => new Promise((r) => { finish = r; });
  const saving = h.cards[1].click();
  h.listeners[0]({ theme: { newValue: 'asuka' }, enabled: { newValue: false } }, 'local');
  finish(); await saving;
  assert.deepEqual(selected(h), []);
  h.listeners[0]({ enabled: { newValue: true } }, 'local');
  assert.deepEqual(selected(h), ['asuka']);
});

test('all four palettes meet text, focus, control and filled-status contrast requirements', () => {
  const lum = (hex) => hex.match(/\w\w/g).map((v) => parseInt(v, 16) / 255)
    .map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
  let count = 0;
  let basePalette;
  for (const [, block] of read('palette.css').matchAll(/:root[^{}]*\{([^}]+)\}/g)) {
    count++;
    const overrides = Object.fromEntries([...block.matchAll(/--ncd-([\w-]+): #([a-f0-9]{6});/g)]
      .map(([, name, value]) => [name, value]));
    // CSS theme blocks inherit unspecified tokens from :root (not the previous theme).
    if (count === 1) basePalette = overrides;
    const p = { ...basePalette, ...overrides };
    for (const bg of ['bg', 'panel', 'nav', 'hover', 'selected']) {
      for (const fg of ['text', 'muted', 'link', 'active-text']) assert.ok(ratio(p[fg], p[bg]) >= 4.5, `${count} ${fg} on ${bg}`);
      if (bg !== 'selected') assert.ok(ratio(p.line, p[bg]) >= 3, `${count} border on ${bg}`);
      assert.ok(ratio(p.link, p[bg]) >= 3, `${count} focus on ${bg}`);
      if (p.success) for (const fg of ['success-text', 'danger-text']) assert.ok(ratio(p[fg], p[bg]) >= 4.5, `${count} ${fg} on ${bg}`);
    }
    assert.ok(ratio(p['on-accent'], p.accent) >= 4.5);
    if (p.success) for (const fill of ['success', 'danger']) assert.ok(ratio(p['on-accent'], p[fill]) >= 4.5, `${count} status ink on ${fill}`);
  }
  assert.equal(count, 4);
});

test('PDF control is a labeled toggle button with a colorful tooltip and no permanent settings footer', () => {
  const html = read('popup.html'), css = read('popup.css');
  assert.match(html, /<button id="invert-documents"[^>]*aria-label="Invert document previews"[^>]*aria-describedby="pdf-tooltip"[^>]*aria-pressed="false"/);
  assert.match(html, /id="pdf-tooltip"[^>]*role="tooltip"><span>PDF Invert/);
  assert.doesNotMatch(html, /document-options|dashboard-art-status|Dark themes only/);
  assert.match(css, /\.pdf-toggle:hover:not\(:disabled\) \+ \.pdf-tooltip/);
  assert.match(css, /\.pdf-toggle:focus-visible \+ \.pdf-tooltip/);
  assert.match(css, /\.pdf-tooltip span \{ background: linear-gradient/);
});

test('navigation sprites are scoped to packaged images and preserve account/photo targets', () => {
  const names = ['dashboard', 'courses', 'calendar', 'inbox', 'history', 'studio', 'student-services', 'help'];
  const manifest = JSON.parse(read('manifest.json'));
  const resources = manifest.web_accessible_resources;
  assert.equal(resources.length, 1);
  assert.deepEqual(resources[0].matches, manifest.content_scripts[0].matches);
  const paths = [...names.map((name) => `assets/navigation/${name}.png`),
    ...names.map((name) => `assets/navigation/mecha/${name}.png`)];
  assert.deepEqual([...resources[0].resources].sort(), paths.sort());
  const css = read('navigation.css');
  const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1]);
  assert.equal(new Set(urls).size, paths.length);
  assert.doesNotMatch(css, /timelycare|pronto/i);
  for (const path of paths) {
    assert.ok(urls.includes(`chrome-extension://__MSG_@@extension_id__/${path}`));
    const bytes = readFileSync(new URL(`../${path}`, import.meta.url));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), 64); assert.equal(bytes.readUInt32BE(20), 64);
    assert.equal(bytes[25], 6);
  }
  assert.match(css, /@media screen/);
  assert.match(css, /html:root\[data-canvas-optimizer-page\]:not\(\[data-canvas-optimizer-enabled="off"\]\) #header #menu/);
  assert.doesNotMatch(css, /https?:|@import|@font-face|filter\s*:|display\s*:\s*none|visibility\s*:\s*hidden/);
  assert.doesNotMatch(css, /\.menu-item__(text|badge)|account\.png|global_nav_profile_link[^{}]*\{[^{}]*opacity/s);
  assert.match(css, /global_nav_profile_link \.ic-avatar/);
});

test('school navigation fallback replaces only Student Services and is idempotent', () => {
  const makeLink = (text, icon) => {
    const link = { textContent: text, slot: null,
      querySelector: (selector) => selector === '.menu-item__text' ? { textContent: text } : link.slot,
      querySelectorAll: () => icon ? [icon] : [] };
    if (icon) icon.parentNode = { insertBefore(slot, original) { assert.equal(original, icon); link.slot = slot; } };
    return link;
  };
  const graphic = { closest: () => null };
  const student = makeLink('  Student\nServices ', graphic);
  const timely = makeLink('TimelyCare', { closest: () => null });
  const pronto = makeLink('Pronto', { closest: () => null });
  const photo = makeLink('Account', { closest: () => null });
  const links = [student, timely, pronto, photo];
  const menu = { querySelectorAll(selector) { assert.equal(selector, 'a.ic-app-header__menu-list-link:not(#global_nav_profile_link)'); return links; } };
  const document = { documentElement: { hasAttribute: () => true },
    querySelector(selector) { assert.equal(selector, '#header #menu'); return menu; },
    createElement(tag) { assert.equal(tag, 'span'); return { attributes: {}, children: [],
      setAttribute(name, value) { this.attributes[name] = value; }, append(node) { this.children.push(node); } }; } };
  vm.runInNewContext(nav, { document });
  assert.equal(student.slot.children[0], graphic);
  assert.equal(student.slot.attributes['aria-hidden'], 'true');
  assert.equal(timely.slot, null); assert.equal(pronto.slot, null); assert.equal(photo.slot, null);
  const first = student.slot;
  vm.runInNewContext(nav, { document }); assert.equal(student.slot, first);
  vm.runInNewContext(nav, { document: { documentElement: { hasAttribute: () => true }, querySelector: () => null } });
});

test('the custom moon starts as a transparent 16×16 PNG, with matching packaged sizes', () => {
  for (const size of [16, 32, 48, 128]) {
    const bytes = readFileSync(new URL(`../assets/icons/moon-${size}.png`, import.meta.url));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), size); assert.equal(bytes.readUInt32BE(20), size);
    assert.equal(bytes[25], 6); // RGBA supports the transparent icon background.
  }
});

const ids = ['terminal', 'charcoal', 'ayu-axiom', 'asuka'];

function popupFixture(initial = {}) {
  const state = { ...initial };
  const listeners = [];
  const cards = ids.map((theme) => ({ ...control(), dataset: { theme } }));
  const status = {};
  const documents = control();
  const close = control();
  let visible = false;
  let fail = false;
  const document = {
    documentElement: { classList: { toggle(name, value) {
      assert.equal(name, 'asuka-popup');
      visible = value;
    } } },
    querySelectorAll: () => cards,
    getElementById: (id) => ({ status, 'invert-documents': documents, close })[id]
  };
  const chrome = { storage: {
    onChanged: { addListener(fn) { listeners.push(fn); } },
    local: {
      get: async (defaults) => ({ ...defaults, ...state }),
      set: async (values) => {
        if (fail) throw new Error('Simulated save failure');
        const changes = Object.fromEntries(Object.entries(values).map(([key, newValue]) => [key, { newValue }]));
        Object.assign(state, values);
        for (const fn of listeners) fn(changes, 'local');
      }
    }
  } };
  vm.runInNewContext(read('popup.js'), { document, chrome, window: { close() {} } });
  return {
    cards, documents, status, state,
    visible: () => visible,
    selected: () => cards.filter((card) => card['aria-pressed'] === 'true').map((card) => card.dataset.theme),
    fail: () => { fail = true; },
    store: (values) => chrome.storage.local.set(values)
  };
}

function control() {
  return {
    setAttribute(key, value) { this[key] = value; },
    addEventListener(type, fn) { this[type] = fn; }
  };
}

test('only enabled Miyu shows the easter egg and the saved asuka ID still selects it', async () => {
  assert.match(read('popup.html'), /data-theme="asuka"[^>]*>\s*<span[^>]*><\/span><span class="theme-name">Miyu<\/span>/);
  const popup = popupFixture();
  await tick();
  assert.deepEqual(popup.selected(), ['terminal']);
  assert.equal(popup.visible(), false);
  for (const card of popup.cards.slice(1)) {
    await card.click();
    assert.deepEqual(popup.selected(), [card.dataset.theme]);
    assert.equal(popup.visible(), card.dataset.theme === 'asuka');
  }
  const reopened = popupFixture(popup.state);
  await tick();
  assert.equal(reopened.visible(), true);
  await reopened.cards[3].click();
  assert.deepEqual(reopened.selected(), []);
  assert.equal(reopened.visible(), false);
  await reopened.store({ theme: 'asuka', enabled: true });
  assert.equal(reopened.visible(), true);
});

test('failed saves preserve the selected theme and the banner, PDF toggle is independent', async () => {
  const popup = popupFixture({ theme: 'asuka' });
  await tick();
  await popup.documents.click();
  assert.equal(popup.documents['aria-pressed'], 'true');
  assert.equal(popup.visible(), true);
  popup.fail();
  await popup.cards[2].click();
  assert.deepEqual(popup.selected(), ['asuka']);
  assert.equal(popup.visible(), true);
  assert.match(popup.status.textContent, /Could not save/);
});

test('only Canvas layout activates page styles, including at document start', async () => {
  for (const matches of [false, true]) {
    for (const readyState of ['loading', 'complete']) {
      let runWhenReady;
      let reads = 0;
      let change;
      const attrs = {};
      const document = {
        readyState,
        querySelector(selector) {
          assert.equal(selector, '#application.ic-app #content.ic-Layout-contentMain');
          return matches ? {} : null;
        },
        documentElement: { setAttribute(key, value) { attrs[key] = value; } },
        addEventListener(type, fn, options) {
          assert.equal(type, 'DOMContentLoaded');
          assert.equal(options.once, true);
          runWhenReady = fn;
        }
      };
      const chrome = { storage: {
        onChanged: { addListener(fn) { change = fn; } },
        local: { async get() { reads++; return { enabled: true, theme: 'asuka', invertDocuments: true }; } }
      } };
      vm.runInNewContext(read('content.js'), { document, chrome });
      if (runWhenReady) {
        assert.equal(reads, 0);
        runWhenReady();
      }
      await tick();
      assert.equal(reads, Number(matches));
      if (!matches) assert.deepEqual(attrs, {});
      else {
        assert.equal(attrs['data-canvas-optimizer-page'], '');
        assert.equal(attrs['data-canvas-optimizer-theme'], 'asuka');
        change({ enabled: { newValue: false } }, 'local');
        assert.equal(attrs['data-canvas-optimizer-enabled'], 'off');
      }
    }
  }
});
