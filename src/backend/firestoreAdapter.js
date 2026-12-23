import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction as firebaseRunTransaction,
  serverTimestamp,
  setDoc,
  where
} from 'firebase/firestore';
import { db as defaultDb } from './firebase.js';

/**
 * Adapter predefinito per il modular SDK Firebase Firestore v9.
 * Consente l'iniezione di un adapter in-memory durante i test in Node.js.
 */
export const defaultFirestoreAdapter = {
  async getDocument(db, collectionName, docId) {
    const snap = await getDoc(doc(db, collectionName, docId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  },

  async setDocument(db, collectionName, docId, data, options = {}) {
    await setDoc(doc(db, collectionName, docId), data, options);
  },

  async deleteDocument(db, collectionName, docId) {
    await deleteDoc(doc(db, collectionName, docId));
  },

  async getCollection(db, collectionName) {
    const snapshot = await getDocs(collection(db, collectionName));
    return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
  },

  async queryByField(db, collectionName, field, value) {
    const snapshot = await getDocs(query(collection(db, collectionName), where(field, '==', value)));
    return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
  },

  async runTransaction(db, updateFunction) {
    return firebaseRunTransaction(db, (transaction) => {
      const tx = {
        async getDocument(collectionName, docId) {
          const snap = await transaction.get(doc(db, collectionName, docId));
          return snap.exists() ? { id: snap.id, ...snap.data() } : null;
        },
        setDocument(collectionName, docId, data, options = {}) {
          transaction.set(doc(db, collectionName, docId), data, options);
        },
        deleteDocument(collectionName, docId) {
          transaction.delete(doc(db, collectionName, docId));
        }
      };
      return updateFunction(tx);
    });
  },

  timestamp() {
    return serverTimestamp();
  }
};

export { defaultDb };
