import { MemoryStore } from '../public/shared/store-memory.js';
import { seed } from '../public/shared/seed.js';
import { dispatch } from '../public/shared/service.js';
export const fakeAuth = { hash: p => 'h$' + p, verify: (p, h) => h === 'h$' + p };
export function world(scenario = 'matching') {
  const store = new MemoryStore();
  seed(store, fakeAuth, scenario);
  const userBy = email => store.find('users', { email })[0];
  const call = (method, path, body = {}, user = null) => {
    const url = new URL(path, 'http://t');
    return dispatch(method, url.pathname, { store, user, body, query: Object.fromEntries(url.searchParams), auth: { ...fakeAuth, startSession() {}, endSession() {} }, demoEnabled: true, seed: sc => seed(store, fakeAuth, sc) });
  };
  return { store, call, pl: userBy('pl@bridgework.demo'), sme: userBy('sme@bridgework.demo'), research: userBy('minhanh@bridgework.demo'), content: userBy('thuha@bridgework.demo') };
}
