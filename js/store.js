// Local copy of the inventory + background sync with the server.
// Every change is saved locally first (works offline), then pushed. Conflicts merge both copies.
import { api, storage } from './api.js';
import { emptyDoc, mergeDocs, sanitizeDoc } from './model.js';
import { setCustomTypes } from './taxonomy.js';

const CACHE_KEY = 'ms_doc';
const listeners = new Set();
let state = load();
setCustomTypes(state.doc.customTypes);
let pushing = false;
let timer = null;

function load() {
  try {
    const raw = JSON.parse(storage.get(CACHE_KEY) || 'null');
    if (raw && raw.doc) return { doc: sanitizeDoc(raw.doc), rev: raw.rev || 0, dirty: Boolean(raw.dirty) };
  } catch { /* corrupt cache */ }
  return { doc: emptyDoc(), rev: 0, dirty: false };
}

function persist() {
  storage.set(CACHE_KEY, JSON.stringify(state));
}

export function getDoc() {
  return state.doc;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  setCustomTypes(state.doc.customTypes);
  for (const fn of listeners) fn(state.doc);
}

export function commit(doc) {
  state = { ...state, doc, dirty: true };
  persist();
  emit();
  clearTimeout(timer);
  timer = setTimeout(push, 400);
}

export async function pull() {
  const r = await api.pull();
  if (!r.ok) return r;
  const remote = { doc: sanitizeDoc(r.data.doc), rev: r.data.rev };
  if (remote.rev < state.rev) {
    // server copy is older than ours (e.g. database was reset): keep ours and send it back up
    state = { doc: mergeDocs(state.doc, remote.doc), rev: remote.rev, dirty: true };
    persist(); emit(); push();
  } else if (state.dirty && remote.rev !== state.rev) {
    state = { doc: mergeDocs(state.doc, remote.doc), rev: remote.rev, dirty: true };
    persist(); emit(); push();
  } else if (!state.dirty) {
    if (state.doc.products.length) storage.set('ms_doc_backup', JSON.stringify(state.doc));
    state = { ...remote, dirty: false };
    persist(); emit();
  } else {
    push();
  }
  return r;
}

export async function push() {
  if (pushing || !state.dirty) return;
  pushing = true;
  try {
    const sent = state.doc;
    const r = await api.push(sent, state.rev);
    if (r.ok) {
      state = { doc: state.doc, rev: r.data.rev, dirty: state.doc !== sent };
      persist();
      if (state.dirty) setTimeout(push, 50);
    } else if (r.status === 409) {
      const remote = sanitizeDoc(r.data.doc);
      state = { doc: mergeDocs(state.doc, remote), rev: r.data.rev, dirty: true };
      persist(); emit();
      setTimeout(push, 50);
    }
  } finally {
    pushing = false;
  }
}

// Before logging into an existing account: keep this phone's items so they merge into it.
export function prepareMerge() {
  const hasData = state.doc.products.length || state.doc.done.length;
  state = { ...state, rev: 0, dirty: Boolean(hasData) };
  persist();
}

export function resetLocal() {
  state = { doc: emptyDoc(), rev: 0, dirty: false };
  persist();
  emit();
}

addEventListener('online', () => push());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') pull();
});
