import { initializeApp, getApps, getApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey: 'AIzaSyB5dDxKU5yogpbrradvLJhqg7KRg8eBK_w',
  authDomain: 'astral-technologies.firebaseapp.com',
  databaseURL: 'https://astral-technologies-default-rtdb.firebaseio.com/',
  projectId: 'astral-technologies',
  storageBucket: 'astral-technologies.firebasestorage.app',
  messagingSenderId: '830947170418',
  appId: '1:830947170418:web:397bf5ad82cc799972caeb',
};

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const rtdb = getDatabase(firebaseApp);