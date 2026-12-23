'use strict';
const FILES = ['terrain.js', 'scent.js', 'climate.js', 'body.js', 'reflex.js', 'draw.js', 'main.js'];

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    for (const [id, title] of [['smell', 'Show what it smells'], ['light', 'Show light and dark'], ['damp', 'Show damp and dry'], ['hide', 'Hide its senses']])
      chrome.contextMenus.create({ id, title, contexts: ['action'] });
  });
});
chrome.action.onClicked.addListener(tab => act(tab, 'click'));
chrome.contextMenus.onClicked.addListener((info, tab) => { if (tab) act(tab, 'senses', info.menuItemId === 'hide' ? null : info.menuItemId); });

async function act(tab, what, arg = null) {
  const target = { tabId: tab.id };
  const badge = async (text, title) => {
    await chrome.action.setBadgeBackgroundColor({ ...target, color: '#6b2320' });
    await chrome.action.setBadgeText({ ...target, text });
    await chrome.action.setTitle({ ...target, title });
  };
  try {
    const [{ result: ready }] = await chrome.scripting.executeScript({ target, func: () => !!globalThis.__centipede?.click });
    if (!ready) await chrome.scripting.executeScript({ target, files: FILES });
    const [{ result }] = await chrome.scripting.executeScript({ target, func: (what, arg) => globalThis.__centipede[what](arg), args: [what, arg] });
    if (result !== 'off') await badge('on', 'Find or remove the centipede'); else await badge('', 'Release the centipede');
  } catch {
    await badge('×', 'Chrome does not let extensions onto this page').catch(() => {});
  }
}
