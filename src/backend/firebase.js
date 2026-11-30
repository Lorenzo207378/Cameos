import { initializeApp } from "firebase/app";
import {
    initializeAuth,
    browserLocalPersistence,
    browserPopupRedirectResolver,
    indexedDBLocalPersistence,
    browserSessionPersistence
} from "firebase/auth";
import { getFirestore, initializeFirestore, memoryLocalCache } from "firebase/firestore";

const firebaseConfig = {
    apiKey: import.meta.env?.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env?.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env?.VITE_FIREBASE_APP_ID,
    measurementId: import.meta.env?.VITE_FIREBASE_MEASUREMENT_ID
};

function isIOSWebKit() {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/i.test(ua)
        || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

// 1. Inizializza Firebase
const app = firebaseConfig.apiKey ? initializeApp(firebaseConfig) : null;
const iosWebKit = isIOSWebKit();

// 2. Inizializza ed esporta Authentication e Firestore.
// Su iOS WebKit evita indexedDBLocalPersistence/iframe preemptivo (direct OAuth) e forza long-polling su Firestore.
export const auth = app
    ? (typeof window !== "undefined"
        ? initializeAuth(app, iosWebKit
            ? {
                persistence: [
                    browserLocalPersistence,
                    browserSessionPersistence
                ]
            }
            : {
                persistence: [
                    browserLocalPersistence,
                    indexedDBLocalPersistence,
                    browserSessionPersistence
                ],
                popupRedirectResolver: browserPopupRedirectResolver
            })
        : initializeAuth(app))
    : null;

function createFirestore(firebaseApp) {
    if (!firebaseApp) return null;
    if (!iosWebKit) return getFirestore(firebaseApp);
    try {
        return initializeFirestore(firebaseApp, {
            experimentalForceLongPolling: true,
            localCache: memoryLocalCache()
        });
    } catch {
        return getFirestore(firebaseApp);
    }
}

export const db = createFirestore(app);
export default app;
