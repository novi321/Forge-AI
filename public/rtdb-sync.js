import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
  getDatabase, ref, set, get, update, onValue, push, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js';

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyB5dDxKU5yogpbrradvLJhqg7KRg8eBK_w',
  authDomain: 'astral-technologies.firebaseapp.com',
  databaseURL: 'https://astral-technologies-default-rtdb.firebaseio.com/',
  projectId: 'astral-technologies',
  storageBucket: 'astral-technologies.firebasestorage.app',
  messagingSenderId: '830947170418',
  appId: '1:830947170418:web:397bf5ad82cc799972caeb',
  measurementId: 'G-NZ00292F1D',
};

async function loadFirebaseConfig() {
  if (window.__FORGE_FIREBASE_CONFIG__?.databaseURL) {
    return window.__FORGE_FIREBASE_CONFIG__;
  }
  try {
    const res = await fetch('/api/config');
    const data = await res.json();
    if (data?.firebase?.databaseURL) {
      window.__FORGE_FIREBASE_CONFIG__ = data.firebase;
      return data.firebase;
    }
  } catch {}
  window.__FORGE_FIREBASE_CONFIG__ = DEFAULT_FIREBASE_CONFIG;
  return DEFAULT_FIREBASE_CONFIG;
}

const cfg = await loadFirebaseConfig();
const db = cfg?.databaseURL ? getDatabase(initializeApp(cfg)) : null;

const uid = (() => {
  let id = localStorage.getItem('fm_uid');
  if (!id) {
    id = 'u_' + crypto.randomUUID().slice(0, 8);
    localStorage.setItem('fm_uid', id);
  }
  return id;
})();

const normCode = (code) => String(code || '').trim().toUpperCase();

export const ForgeSync = {
  uid,
  ready: Boolean(db),

  async publishLobby(lobby) {
    const code = normCode(lobby.code);
    if (!code) throw new Error('Missing lobby code');
    const record = {
      ...lobby,
      code,
      hostUid: uid,
      updatedAt: Date.now(),
      serverUpdatedAt: serverTimestamp(),
    };
    if (!db) throw new Error('Realtime Database not configured');
    await set(ref(db, `examLobbies/${code}`), record);
    return record;
  },

  async joinLobby(code, studentName) {
    const clean = normCode(code);
    if (!db) throw new Error('Realtime Database not configured');
    const snap = await get(ref(db, `examLobbies/${clean}`));
    if (!snap.exists()) return null;
    await update(ref(db, `examLobbies/${clean}/participants/${uid}`), {
      name: String(studentName || 'Student').trim() || 'Student',
      status: 'READY',
      joinedAt: Date.now(),
    });
    return snap.val();
  },

  watchLobbies(cb) {
    if (!db) {
      cb({}, false);
      return () => {};
    }
    return onValue(ref(db, 'examLobbies'), (snap) => cb(snap.val() || {}, true));
  },

  async pushRoomEvent(roomId, event) {
    if (!db) return;
    await push(ref(db, `rooms/${roomId}/events`), {
      ...event,
      uid,
      ts: serverTimestamp(),
    });
  },

  async saveAll({ chats, examHistory, masteredTopics }) {
    const state = { uid, chats, examHistory, masteredTopics, updatedAt: Date.now() };
    localStorage.setItem('fm_cloud_cache', JSON.stringify(state));
    if (db) {
      await update(ref(db, `users/${uid}/state`), {
        ...state,
        serverUpdatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    fetch('/api/cloud/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: uid, chats, examHistory, masteredTopics }),
    }).catch(() => {});
  },
};

window.ForgeSync = ForgeSync;
