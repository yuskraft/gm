'use strict';
const FILES = ['terrain.js', 'body.js', 'reflex.js', 'draw.js', 'main.js'];

chrome.action.onClicked.addListener(async tab => {
  const target = { tabId: tab.id };
  const badge = async (text, title) => {
    await chrome.action.setBadgeBackgroundColor({ ...target, color: '#6b2320' });
    await chrome.action.setBadgeText({ ...target, text });
    await chrome.action.setTitle({ ...target, title });
  };
  try {
    const [{ result: ready }] = await chrome.scripting.executeScript({ target, func: () => !!globalThis.__centipede?.click });
    if (!ready) await chrome.scripting.executeScript({ target, files: FILES });
    const [{ result }] = await chrome.scripting.executeScript({ target, func: () => globalThis.__centipede.click() });
    if (result === 'on') await badge('on', 'Find or remove the centipede'); else await badge('', 'Release the centipede');
  } catch {
    await badge('×', 'Chrome does not let extensions onto this page').catch(() => {});
  }
});
