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

const DEFAULT_CLOUDINARY = {
  cloudName: 'iiu9xncx',
  uploadPreset: 'novi_uploads',
};

export function normalizePhoneKey(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.length === 10 && digits.startsWith('0')) return `254${digits.slice(1)}`;
  return digits;
}

async function loadRuntimeConfig() {
  if (window.__FORGE_FIREBASE_CONFIG__?.databaseURL) {
    return {
      firebase: window.__FORGE_FIREBASE_CONFIG__,
      cloudinary: window.__FORGE_CLOUDINARY__ || DEFAULT_CLOUDINARY,
    };
  }
  try {
    const res = await fetch('/api/config');
    const data = await res.json();
    const firebase = data?.firebase?.databaseURL ? data.firebase : DEFAULT_FIREBASE_CONFIG;
    const cloudinary = data?.cloudinary?.cloudName ? data.cloudinary : DEFAULT_CLOUDINARY;
    window.__FORGE_FIREBASE_CONFIG__ = firebase;
    window.__FORGE_CLOUDINARY__ = cloudinary;
    return { firebase, cloudinary };
  } catch {
    window.__FORGE_FIREBASE_CONFIG__ = DEFAULT_FIREBASE_CONFIG;
    window.__FORGE_CLOUDINARY__ = DEFAULT_CLOUDINARY;
    return { firebase: DEFAULT_FIREBASE_CONFIG, cloudinary: DEFAULT_CLOUDINARY };
  }
}

const runtimeCfg = await loadRuntimeConfig();
const db = runtimeCfg.firebase?.databaseURL ? getDatabase(initializeApp(runtimeCfg.firebase)) : null;

const uid = (() => {
  let id = localStorage.getItem('fm_uid');
  if (!id) {
    id = 'u_' + crypto.randomUUID().slice(0, 8);
    localStorage.setItem('fm_uid', id);
  }
  return id;
})();

const normCode = (code) => String(code || '').trim().toUpperCase();

function uploadFileWithProgress(file, folder, onProgress) {
  const { cloudName, uploadPreset } = window.__FORGE_CLOUDINARY__ || DEFAULT_CLOUDINARY;
  const isVideo = /^video\//i.test(file.type || '');
  const isImage = /^image\//i.test(file.type || '');
  const resourceType = isVideo ? 'video' : (isImage ? 'image' : 'raw');
  const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);

    xhr.upload.onprogress = (ev) => {
      if (!ev.lengthComputable) return;
      const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
      onProgress?.(pct);
    };

    xhr.onload = () => {
      let json = {};
      try { json = JSON.parse(xhr.responseText || '{}'); } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && json.secure_url) {
        onProgress?.(100);
        resolve({
          url: json.secure_url,
          publicId: json.public_id,
          resourceType,
          bytes: json.bytes || file.size,
          format: json.format || '',
        });
      } else {
        reject(new Error(json?.error?.message || `Cloudinary upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during Cloudinary upload'));

    const fd = new FormData();
    fd.append('file', file);
    fd.append('upload_preset', uploadPreset);
    fd.append('folder', folder || 'forge-astral/uploads');
    xhr.send(fd);
  });
}

export const ForgeSync = {
  uid,
  ready: Boolean(db),
  cloudinary: runtimeCfg.cloudinary,

  uploadCloudinaryFile: uploadFileWithProgress,

  async getExamAccountByPhone(rawPhone) {
    const phoneKey = normalizePhoneKey(rawPhone);
    if (!phoneKey) return null;
    const localMap = JSON.parse(localStorage.getItem('astral_accounts_by_phone') || '{}');
    if (!db) return localMap[phoneKey] || null;
    const snap = await get(ref(db, `examAccounts/${phoneKey}`));
    return snap.exists() ? snap.val() : (localMap[phoneKey] || null);
  },

  async saveExamAccount(account) {
    const phoneKey = normalizePhoneKey(account?.phone || account?.phoneKey);
    if (!phoneKey) throw new Error('Valid phone number is required');
    const record = {
      phone: String(account.phone || '').trim(),
      phoneKey,
      name: String(account.name || 'Student').trim() || 'Student',
      initials: String(account.initials || '').trim().toUpperCase().slice(0, 3) || 'ST',
      photo: account.photo || '',
      reg: String(account.reg || '').trim(),
      program: String(account.program || '').trim(),
      uni: String(account.uni || 'University of Astral').trim() || 'University of Astral',
      updatedAt: Date.now(),
      serverUpdatedAt: serverTimestamp(),
    };
    const localMap = JSON.parse(localStorage.getItem('astral_accounts_by_phone') || '{}');
    localMap[phoneKey] = record;
    localStorage.setItem('astral_accounts_by_phone', JSON.stringify(localMap));
    if (db) await update(ref(db, `examAccounts/${phoneKey}`), record);
    return record;
  },

  async publishLobby(lobby) {
    const code = normCode(lobby.code);
    if (!code) throw new Error('Missing lobby code');
    const record = { ...lobby, code, hostUid: uid, updatedAt: Date.now(), serverUpdatedAt: serverTimestamp() };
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

  async submitLobbyResult(code, resultRecord) {
    const clean = normCode(code);
    if (!db || !clean) return;
    await set(ref(db, `examLobbies/${clean}/results/${uid}`), {
      ...resultRecord,
      uid,
      submittedAt: Date.now(),
    });
  },

  watchLobbies(cb) {
    if (!db) {
      cb({}, false);
      return () => {};
    }
    return onValue(ref(db, 'examLobbies'), (snap) => cb(snap.val() || {}, true));
  },

  async saveAll({ profile, chats, documents, examHistory, masteredTopics }) {
    const state = { uid, profile, chats, documents, examHistory, masteredTopics, updatedAt: Date.now() };
    localStorage.setItem('fm_cloud_cache', JSON.stringify(state));
    if (db) {
      await update(ref(db, `users/${uid}/state`), { ...state, serverUpdatedAt: serverTimestamp() }).catch(() => {});
    }
    fetch('/api/cloud/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: uid, profile, chats, documents, examHistory, masteredTopics }),
    }).catch(() => {});
  },
};

window.ForgeSync = ForgeSync;
