import { initializeApp } from 'firebase/app';
import { initializeAuth } from 'firebase/auth';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { getAuthStrategy } from './auth/authStrategyRegistry.js';

const firebaseConfig = {
  apiKey: import.meta.env?.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env?.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env?.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env?.VITE_FIREBASE_MEASUREMENT_ID
};

// 1. Inizializza Firebase App e risolvi la strategia di piattaforma (generic / ios / android)
const app = firebaseConfig.apiKey ? initializeApp(firebaseConfig) : null;
const authStrategy = getAuthStrategy();

// 2. Inizializza Authentication delegando persistence e resolver alla strategia attiva
export const auth = app
  ? (typeof window !== 'undefined'
    ? initializeAuth(app, authStrategy.getAuthInitOptions())
    : initializeAuth(app))
  : null;

/**
 * Inizializza Firestore usando eventuali opzioni platform-specific (es. long-polling su iOS WebKit).
 * @param {import('firebase/app').FirebaseApp|null} firebaseApp
 * @returns {import('firebase/firestore').Firestore|null}
 */
function createFirestore(firebaseApp) {
  if (!firebaseApp) return null;
  const firestoreOptions = authStrategy.getFirestoreInitOptions();
  if (!firestoreOptions) return getFirestore(firebaseApp);
  try {
    return initializeFirestore(firebaseApp, firestoreOptions);
  } catch {
    return getFirestore(firebaseApp);
  }
}

export const db = createFirestore(app);
export default app;
