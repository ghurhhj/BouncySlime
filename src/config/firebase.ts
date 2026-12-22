import { initializeApp, FirebaseApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  writeBatch,
  onSnapshot,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import type { SaveData } from '../types/game';

/**
 * =====================================================================
 * Firebase 클라우드 세이브 설정 (여기에 본인 Firebase 프로젝트 키 6개를 붙여넣으세요)
 * ---------------------------------------------------------------------
 * 1. Firebase 콘솔 (https://console.firebase.google.com) 에서 프로젝트 생성
 * 2. Authentication > Sign-in method > Google 로그인 사용 설정
 * 3. Firestore Database 생성 (보안 규칙에서 본인 uid 문서만 읽기/쓰기 허용 권장)
 * 4. 프로젝트 설정 > 웹 앱 추가 > 아래 6개 값을 복사해 붙여넣기
 *
 * ※ 키가 비어 있거나 플레이스홀더 상태라면 앱은 오류 없이 로컬 게스트 모드로 동작합니다.
 * =====================================================================
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyD2DbLHdnH44tsAHz9kS7pPiARWLt71AAg',
  authDomain: 'slime-survivor-b1d94.firebaseapp.com',
  projectId: 'slime-survivor-b1d94',
  storageBucket: 'slime-survivor-b1d94.firebasestorage.app',
  messagingSenderId: '1040251313383',
  appId: '1:1040251313383:web:f51ea7d78b47e3eaa8d642',
  measurementId: 'G-LQP5CP076X',
};

export function isFirebaseConfigured(): boolean {
  const vals = Object.values(firebaseConfig);
  return vals.every(
    (v) => typeof v === 'string' && v.trim().length > 0 && !v.includes('YOUR_')
  );
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let providerInstance: GoogleAuthProvider | null = null;

function ensureFirebase(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  provider: GoogleAuthProvider;
} | null {
  if (!isFirebaseConfigured()) return null;
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance);
    providerInstance = new GoogleAuthProvider();
    providerInstance.setCustomParameters({ prompt: 'select_account' });
  }
  return {
    app: appInstance,
    auth: authInstance!,
    db: dbInstance!,
    provider: providerInstance!,
  };
}

export type CloudUser = {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
};

function toCloudUser(user: User | null): CloudUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName || user.email?.split('@')[0] || '모험가',
    email: user.email || '',
    photoURL: user.photoURL || null,
  };
}

function extractEpochMs(data: Record<string, unknown> | undefined): number {
  if (!data) return 0;
  let ts = 0;
  const rawTs = data.wipeTimestamp;
  if (rawTs instanceof Timestamp) {
    ts = Math.max(ts, rawTs.toMillis());
  } else if (typeof rawTs === 'number' && Number.isFinite(rawTs)) {
    ts = Math.max(ts, rawTs);
  }
  const rawEpoch = data.wipeEpochMs;
  if (typeof rawEpoch === 'number' && Number.isFinite(rawEpoch)) {
    ts = Math.max(ts, rawEpoch);
  }
  return ts;
}

export function subscribeAuthState(cb: (user: CloudUser | null) => void): () => void {
  const fb = ensureFirebase();
  if (!fb) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(fb.auth, (user) => {
    cb(toCloudUser(user));
  });
}

export async function signInWithGoogle(): Promise<
  { ok: true; user: CloudUser } | { ok: false; error: string }
> {
  const fb = ensureFirebase();
  if (!fb) {
    return {
      ok: false,
      error: 'src/config/firebase.ts에 Firebase 설정 키 6개를 먼저 입력해 주세요.',
    };
  }
  try {
    const result = await signInWithPopup(fb.auth, fb.provider);
    const user = toCloudUser(result.user);
    if (!user) return { ok: false, error: '로그인 정보를 확인할 수 없습니다.' };
    return { ok: true, user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { ok: false, error: '로그인이 취소되었습니다.' };
    }
    return { ok: false, error: '구글 로그인에 실패했습니다. 잠시 후 다시 시도하세요.' };
  }
}

export async function signOutGoogle(): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) return;
  try {
    await signOut(fb.auth);
  } catch {
    // Ignore sign-out errors
  }
}

export async function fetchGlobalWipeEpoch(): Promise<number> {
  const fb = ensureFirebase();
  if (!fb) return 0;
  try {
    const snap = await getDoc(doc(fb.db, 'system', 'globalConfig'));
    if (!snap.exists()) return 0;
    return extractEpochMs(snap.data() as Record<string, unknown>);
  } catch {
    return 0;
  }
}

export function subscribeGlobalWipeEpoch(cb: (epochMs: number) => void): () => void {
  const fb = ensureFirebase();
  if (!fb) return () => {};
  return onSnapshot(
    doc(fb.db, 'system', 'globalConfig'),
    (snap) => {
      if (!snap.exists()) return;
      const epoch = extractEpochMs(snap.data() as Record<string, unknown>);
      if (epoch > 0) cb(epoch);
    },
    () => {
      // Gracefully ignore permission/offline errors in listener
    }
  );
}

export async function loadUserSaveFromCloud(
  uid: string
): Promise<{ data: Partial<SaveData> | null; globalWipeEpoch: number }> {
  const fb = ensureFirebase();
  if (!fb || !uid) return { data: null, globalWipeEpoch: 0 };
  try {
    const [userSnap, configSnap] = await Promise.all([
      getDoc(doc(fb.db, 'users', uid)),
      getDoc(doc(fb.db, 'system', 'globalConfig')),
    ]);
    const globalWipeEpoch = configSnap.exists()
      ? extractEpochMs(configSnap.data() as Record<string, unknown>)
      : 0;
    const data = userSnap.exists() ? (userSnap.data() as Partial<SaveData>) : null;
    return { data, globalWipeEpoch };
  } catch {
    return { data: null, globalWipeEpoch: 0 };
  }
}

export async function saveUserSaveToCloud(uid: string, data: SaveData): Promise<boolean> {
  const fb = ensureFirebase();
  if (!fb || !uid) return false;
  try {
    await setDoc(
      doc(fb.db, 'users', uid),
      {
        ...data,
        lastResetAck: data.lastResetAck ?? Date.now(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * 관리자 전역 초기화 (2중 안전장치):
 * 1) Firestore `users` 컬렉션 전체 문서를 400개 단위 청크로 나누어 writeBatch 삭제
 *    (Firestore 배치 한도 500건 초과 오류 방지)
 * 2) `system/globalConfig` 문서에 wipeTimestamp(serverTimestamp) 및 wipeEpochMs 기록
 *    → 현재 접속 중인 유저(onSnapshot)와 추후 접속하는 오프라인 유저 모두 자동 초기화
 */
export async function performAdminGlobalWipe(): Promise<{
  ok: boolean;
  wipedDocs: number;
  wipeEpochMs: number;
  cloudConnected: boolean;
  error?: string;
}> {
  const wipeEpochMs = Date.now();
  const fb = ensureFirebase();
  if (!fb) {
    return {
      ok: true,
      wipedDocs: 0,
      wipeEpochMs,
      cloudConnected: false,
    };
  }
  try {
    const snap = await getDocs(collection(fb.db, 'users'));
    const docs = snap.docs;
    const CHUNK_SIZE = 400;
    for (let i = 0; i < docs.length; i += CHUNK_SIZE) {
      const chunk = docs.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(fb.db);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }

    await setDoc(
      doc(fb.db, 'system', 'globalConfig'),
      {
        wipeTimestamp: serverTimestamp(),
        wipeEpochMs,
      },
      { merge: true }
    );

    return {
      ok: true,
      wipedDocs: docs.length,
      wipeEpochMs,
      cloudConnected: true,
    };
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : '클라우드 초기화 중 오류가 발생했습니다.';
    return {
      ok: false,
      wipedDocs: 0,
      wipeEpochMs,
      cloudConnected: true,
      error: msg,
    };
  }
}
