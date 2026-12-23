'use strict';
const FILES = ['terrain.js', 'scent.js', 'body.js', 'reflex.js', 'draw.js', 'main.js'];

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'senses', title: 'Show or hide what it smells', contexts: ['action'] });
});
chrome.action.onClicked.addListener(tab => act(tab, 'click'));
chrome.contextMenus.onClicked.addListener((info, tab) => { if (info.menuItemId === 'senses' && tab) act(tab, 'senses'); });

async function act(tab, what) {
  const target = { tabId: tab.id };
  const badge = async (text, title) => {
    await chrome.action.setBadgeBackgroundColor({ ...target, color: '#6b2320' });
    await chrome.action.setBadgeText({ ...target, text });
    await chrome.action.setTitle({ ...target, title });
  };
  try {
    const [{ result: ready }] = await chrome.scripting.executeScript({ target, func: () => !!globalThis.__centipede?.click });
    if (!ready) await chrome.scripting.executeScript({ target, files: FILES });
    const [{ result }] = await chrome.scripting.executeScript({ target, func: what => globalThis.__centipede[what](), args: [what] });
    if (result !== 'off') await badge('on', 'Find or remove the centipede'); else await badge('', 'Release the centipede');
  } catch {
    await badge('×', 'Chrome does not let extensions onto this page').catch(() => {});
  }
}
