import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

// The Firebase project ID is public configuration. Avoid importing the
// frontend JSON config in this Node.js serverless module: Node 22 requires
// JSON import attributes and that import was crashing the Vercel function.
const firebaseProjectId =
  process.env['FIREBASE_PROJECT_ID'] || 'civil-turbine-m4cnq';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseProjectId,
    });

export const adminAuth = getAuth(adminApp);
