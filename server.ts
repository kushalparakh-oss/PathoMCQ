import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import admin from 'firebase-admin';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read config with fs to be safe in all Node versions
const firebaseConfig = JSON.parse(fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8'));

// Initialize Firebase Admin
let db: admin.firestore.Firestore;
let auth: admin.auth.Auth;

try {
  admin.initializeApp({
    projectId: firebaseConfig.projectId,
  });
  // Use the specific database ID from the config
  db = admin.firestore(firebaseConfig.firestoreDatabaseId);
  auth = admin.auth();
} catch (error) {
  console.error("Firebase Admin initialization failed:", error);
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route: Create User (Admin Only)
  app.post('/api/admin/create-student', async (req, res) => {
    if (!auth || !db) {
      return res.status(500).json({ error: 'Firebase Admin not initialized' });
    }
    const { adminToken, studentData } = req.body;

    try {
      console.log(`[Admin] Attempting to create student: ${studentData.email}`);
      // Verify the requester is an admin
      const decodedToken = await auth.verifyIdToken(adminToken);
      console.log(`[Admin] Authenticated user: ${decodedToken.email || decodedToken.uid}`);
      
      const adminDoc = await db.collection('users').doc(decodedToken.uid).get().catch(e => {
        console.error(`[Admin] Firestore Error accessing admin doc:`, e);
        throw e;
      });

      const adminData = adminDoc.data();
      if (!adminData || adminData.role !== 'admin') {
        console.warn(`[Admin] Unauthorized access attempt by ${decodedToken.email}`);
        return res.status(403).json({ error: 'Unauthorized: Admin access required' });
      }

      const { email, password, displayName, collegeName, place, state, mobileNo } = studentData;

      // 1. Create Auth User
      const userRecord = await auth.createUser({
        email,
        password,
        displayName,
      }).catch(e => {
        console.error(`[Admin] Auth Error creating user:`, e);
        throw e;
      });

      console.log(`[Admin] Auth user created: ${userRecord.uid}`);

      // 2. Create Firestore Profile
      const studentProfile = {
        uid: userRecord.uid,
        email,
        displayName,
        mobileNo: mobileNo || '',
        collegeName: collegeName || '',
        place: place || '',
        state: state || '',
        role: 'student',
        isVerified: true, // Auto-verified since admin created them
        isPremium: false,
        createdAt: new Date().toISOString(),
      };

      await db.collection('users').doc(userRecord.uid).set(studentProfile).catch(e => {
        console.error(`[Admin] Firestore Error setting student profile:`, e);
        throw e;
      });

      console.log(`[Admin] Student registration complete: ${userRecord.uid}`);
      res.json({ success: true, uid: userRecord.uid });
    } catch (error: any) {
      console.error("Error creating student:", error);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
