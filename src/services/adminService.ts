import { db } from '../firebase';
import { collection, addDoc, doc, setDoc, deleteDoc, getDoc, query, orderBy, limit, getDocs, writeBatch } from 'firebase/firestore';
import { AdminAction } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

export const logAdminAction = async (action: Omit<AdminAction, 'id' | 'timestamp'>) => {
  try {
    await addDoc(collection(db, 'adminActions'), {
      ...action,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Failed to log admin action:', err);
  }
};

export const getLatestAction = async (adminId: string): Promise<AdminAction | null> => {
  try {
    const q = query(
      collection(db, 'adminActions'),
      orderBy('timestamp', 'desc'),
      limit(1)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) return null;
    const doc = snapshot.docs[0];
    return { id: doc.id, ...doc.data() } as AdminAction;
  } catch (err) {
    console.error('Failed to get latest action:', err);
    return null;
  }
};

export const undoAction = async (action: AdminAction) => {
  try {
    const targetRef = action.path ? doc(db, action.path) : doc(db, action.collection, action.targetId);

    switch (action.type) {
      case 'create':
        // Undo create = delete
        await deleteDoc(targetRef);
        break;
      case 'update':
        // Undo update = restore previous data
        if (action.previousData) {
          await setDoc(targetRef, action.previousData);
        }
        break;
      case 'delete':
        // Undo delete = restore document
        if (action.previousData) {
          await setDoc(targetRef, action.previousData);
        }
        break;
      case 'bulk_delete':
        // Undo bulk delete = restore all documents
        if (action.previousData && Array.isArray(action.previousData)) {
          const batch = writeBatch(db);
          action.previousData.forEach((item: any) => {
            // For bulk delete, we need to know the path for each item
            // If it's topics, it's simple. If it's questions, it's complex.
            // For now, we only support bulk delete for topics.
            const ref = action.collection === 'topics' 
              ? doc(db, 'topics', item.id)
              : doc(db, action.path || '', item.id); // This is a fallback
            batch.set(ref, item);
          });
          await batch.commit();
        }
        break;
      default:
        throw new Error(`Undo not supported for action type: ${action.type}`);
    }
    // Delete the action from history after undoing
    await deleteDoc(doc(db, 'adminActions', action.id));
    return true;
  } catch (err: any) {
    handleFirestoreError(err, OperationType.WRITE, `adminActions/${action.id}`);
    return false;
  }
};
