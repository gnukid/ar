import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { AccessRole, RoleAssignmentRecord } from '../types';

export const ROOT_ADMIN_EMAILS = [
  'ooto.outoftheoffice@gmail.com',
  'ootoout@gmail.com',
] as const;

export const ASSIGNABLE_ROLES: AccessRole[] = [
  'admin',
  'moderator',
  'contributor',
  'viewer',
  'express_limited',
];

export const ACCESS_ROLE_META: Record<
  AccessRole,
  {
    labelEn: string;
    labelEs: string;
    summaryEn: string;
    summaryEs: string;
    badgeClass: string;
  }
> = {
  admin: {
    labelEn: 'Admin',
    labelEs: 'Administrador',
    summaryEn: 'Full access, role assignment, and public sighting moderation.',
    summaryEs: 'Acceso total, asignación de roles y moderación de avistamientos públicos.',
    badgeClass:
      'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-500/50',
  },
  moderator: {
    labelEn: 'Moderator',
    labelEs: 'Moderador',
    summaryEn: 'Verify, flag, or archive public sightings plus full personal field sync.',
    summaryEs: 'Verifica, marca o archiva avistamientos públicos más sincronización personal completa.',
    badgeClass:
      'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-500/50',
  },
  contributor: {
    labelEn: 'Contributor',
    labelEs: 'Colaborador',
    summaryEn: 'Full personal trips, transects, sightings, and public sighting submissions.',
    summaryEs: 'Viajes, transectos, avistamientos personales y envíos públicos completos.',
    badgeClass:
      'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-500/50',
  },
  viewer: {
    labelEn: 'Viewer',
    labelEs: 'Lector',
    summaryEn: 'Read-only access to verified public sightings and saved trips (display prefs sync).',
    summaryEs: 'Solo lectura de avistamientos verificados y viajes guardados (preferencias sincronizadas).',
    badgeClass:
      'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
  },
  express_limited: {
    labelEn: 'Express (Limited)',
    labelEs: 'Express (Limitado)',
    summaryEn: 'Quick field mode: trips up to 10 waypoints, field notes, and quick sightings (private only).',
    summaryEs: 'Modo rápido: viajes hasta 10 puntos, notas y avistamientos rápidos (solo privado).',
    badgeClass:
      'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-500/50',
  },
};

const EMAIL_KEY_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function normalizeEmailKey(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmailKey(raw: string): boolean {
  const email = normalizeEmailKey(raw);
  return email.length >= 5 && email.length <= 200 && EMAIL_KEY_REGEX.test(email);
}

export function isRootAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = normalizeEmailKey(email);
  return (ROOT_ADMIN_EMAILS as readonly string[]).includes(normalized);
}

function isValidAccessRole(val: unknown): val is AccessRole {
  return (
    val === 'admin' ||
    val === 'moderator' ||
    val === 'contributor' ||
    val === 'viewer' ||
    val === 'express_limited'
  );
}

function timestampToMs(ts: unknown): number | undefined {
  if (!ts) return undefined;
  if (typeof ts === 'number') return ts;
  if (typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return undefined;
}

export async function resolveEffectiveAccessRole(email?: string | null): Promise<AccessRole> {
  if (!email) return 'contributor';
  const emailKey = normalizeEmailKey(email);
  if (isRootAdminEmail(emailKey)) {
    return 'admin';
  }
  if (!isValidEmailKey(emailKey)) {
    return 'contributor';
  }
  const path = `roleAssignments/${emailKey}`;
  try {
    const snap = await getDoc(doc(db, 'roleAssignments', emailKey));
    if (snap.exists()) {
      const role = snap.data().role;
      if (isValidAccessRole(role)) {
        return role;
      }
    }
    return 'contributor';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listRoleAssignments(): Promise<RoleAssignmentRecord[]> {
  const path = 'roleAssignments';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const records: RoleAssignmentRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      records.push({
        email: typeof d.email === 'string' ? d.email : docSnap.id,
        role: isValidAccessRole(d.role) ? d.role : 'contributor',
        label: typeof d.label === 'string' ? d.label : '',
        assignedByUid: typeof d.assignedByUid === 'string' ? d.assignedByUid : '',
        assignedByEmail: typeof d.assignedByEmail === 'string' ? d.assignedByEmail : '',
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      });
    });
    records.sort((a, b) => a.email.localeCompare(b.email));
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertRoleAssignment(
  rawEmail: string,
  role: AccessRole,
  rawLabel = ''
): Promise<RoleAssignmentRecord> {
  const currentUser = auth.currentUser;
  const callerEmail = normalizeEmailKey(currentUser?.email || '');
  if (!currentUser?.uid || !callerEmail) {
    throw new Error('You must be signed in as an Admin to assign roles.');
  }

  const emailKey = normalizeEmailKey(rawEmail);
  if (!isValidEmailKey(emailKey)) {
    throw new Error('Enter a valid email address (e.g. user@example.com).');
  }
  if (isRootAdminEmail(emailKey)) {
    throw new Error('Root admin accounts are permanently protected as Admin.');
  }
  if (emailKey === callerEmail) {
    throw new Error('You cannot modify your own role assignment.');
  }

  const label = rawLabel.trim().slice(0, 120);
  const path = `roleAssignments/${emailKey}`;
  const ref = doc(db, 'roleAssignments', emailKey);
  let op: OperationType = OperationType.GET;

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      op = OperationType.CREATE;
      await setDoc(ref, {
        email: emailKey,
        role,
        label,
        assignedByUid: currentUser.uid,
        assignedByEmail: callerEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      op = OperationType.UPDATE;
      await updateDoc(ref, {
        role,
        label,
        assignedByUid: currentUser.uid,
        assignedByEmail: callerEmail,
        updatedAt: serverTimestamp(),
      });
    }

    const now = Date.now();
    return {
      email: emailKey,
      role,
      label,
      assignedByUid: currentUser.uid,
      assignedByEmail: callerEmail,
      createdAtMs: existingSnap.exists() ? timestampToMs(existingSnap.data().createdAt) : now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, op, path);
  }
}

export async function deleteRoleAssignment(rawEmail: string): Promise<void> {
  const currentUser = auth.currentUser;
  const callerEmail = normalizeEmailKey(currentUser?.email || '');
  const emailKey = normalizeEmailKey(rawEmail);
  if (!isValidEmailKey(emailKey)) {
    throw new Error('Invalid email address.');
  }
  if (isRootAdminEmail(emailKey)) {
    throw new Error('Root admin accounts cannot be revoked.');
  }
  if (emailKey === callerEmail) {
    throw new Error('You cannot revoke your own role.');
  }
  const path = `roleAssignments/${emailKey}`;
  try {
    await deleteDoc(doc(db, 'roleAssignments', emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
