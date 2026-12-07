import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createPersistentDb(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createPersistentDb();
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

const INTERNAL_SITE_DOMAIN = '@sitekhata.app';

function getAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return '';
}

/**
 * Signs into (or automatically creates on first use) a persistent Firebase Auth account
 * from a simple site username and 4-digit passcode so field users stay permanently backed up.
 */
export async function signInWithSiteCredentials(username: string, passcode: string) {
  const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const cleanPass = passcode.trim();

  if (cleanUser.length < 2 || cleanUser.length > 32) {
    throw new Error('Username must be 2 to 32 letters or numbers.');
  }
  if (cleanPass.length < 4 || cleanPass.length > 32) {
    throw new Error('Passcode must be at least 4 characters (e.g., 4 digits).');
  }

  const internalEmail = `${cleanUser}${INTERNAL_SITE_DOMAIN}`;
  // Deterministically satisfies Firebase Auth's 6-character minimum length for 4-digit passcodes
  const derivedCredential = `sk#${cleanUser}#${cleanPass}`;

  try {
    return await signInWithEmailAndPassword(auth, internalEmail, derivedCredential);
  } catch (signInErr) {
    const code = getAuthErrorCode(signInErr);
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Enable Email/Password sign-in once in Firebase Console (Authentication -> Sign-in method -> Email/Password), or tap Sign in with Google below.'
      );
    }
    if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
      try {
        const created = await createUserWithEmailAndPassword(auth, internalEmail, derivedCredential);
        await updateProfile(created.user, { displayName: cleanUser }).catch(() => undefined);
        return created;
      } catch (createErr) {
        const createCode = getAuthErrorCode(createErr);
        if (createCode === 'auth/email-already-in-use') {
          throw new Error('Incorrect passcode for this username.');
        }
        if (createCode === 'auth/operation-not-allowed') {
          throw new Error(
            'Enable Email/Password sign-in once in Firebase Console (Authentication -> Sign-in method -> Email/Password), or tap Sign in with Google below.'
          );
        }
        throw createErr;
      }
    }
    throw signInErr;
  }
}

export function getAccountDisplayLabel(user: Pick<User, 'email' | 'displayName'>): string {
  if (user.email && user.email.endsWith(INTERNAL_SITE_DOMAIN)) {
    return user.displayName || user.email.slice(0, -INTERNAL_SITE_DOMAIN.length);
  }
  return user.email || user.displayName || 'Connected account';
}

export async function signOutUser() {
  return signOut(auth);
}
