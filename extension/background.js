'use strict';
const FILES = ['terrain.js', 'scent.js', 'climate.js', 'body.js', 'mind.js', 'reflex.js', 'ink.js', 'skin.js', 'draw.js', 'main.js'];

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    const add = (id, title, parentId) => chrome.contextMenus.create({ id, title, parentId, contexts: ['action'] });
    add('show', 'Show its senses');
    for (const [id, title] of [['smell', 'Smell'], ['light', 'Light and dark'], ['damp', 'Damp and dry'], ['memory', 'What it remembers here'], ['hide', 'Hide']]) add(id, title, 'show');
    add('new', 'Start a new centipede'); add('forget', 'Yes, forget this one forever', 'new');
  });
});

chrome.action.onClicked.addListener(tab => act(tab, 'click'));
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab) return;
  if (info.menuItemId === 'forget') act(tab, 'forget'); else act(tab, 'senses', info.menuItemId === 'hide' ? null : info.menuItemId);
});

// It follows you from page to page of the same site. On another site Chrome asks for your click first.
chrome.tabs.onUpdated.addListener(async (id, change) => {
  if (change.status !== 'complete') return;
  const { home } = await chrome.storage.session.get('home');
  if (home === id) act({ id }, 'arrive', true);
});

async function act(tab, what, arg = null) {
  const target = { tabId: tab.id };
  const label = async (text, title, tabId = tab.id) => {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#6b2320' });
    await chrome.action.setBadgeText({ tabId, text });
    await chrome.action.setTitle({ tabId, title });
  };
  const { home } = await chrome.storage.session.get('home');
  try {
    const [{ result: ready }] = await chrome.scripting.executeScript({ target, func: () => !!globalThis.__centipede?.click });
    if (!ready) await chrome.scripting.executeScript({ target, files: FILES });
    const [{ result }] = await chrome.scripting.executeScript({ target, func: (what, arg) => globalThis.__centipede[what](arg), args: [what, arg] });
    if (result.state === 'on') {
      await chrome.storage.session.set({ home: tab.id });
      await label('on', `Centipede. ${result.about}`);
      if (home !== undefined && home !== tab.id) await label('', 'Release the centipede', home).catch(() => {});   // there is only one
    } else { await chrome.storage.session.remove('home'); await label('', 'Release the centipede'); }
  } catch {
    if (what === 'arrive') { await chrome.storage.session.remove('home'); return; }
    await label('×', 'Chrome does not let extensions onto this page').catch(() => {});
  }
}
