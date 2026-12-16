import {
  computeSha256Hex,
  extractPdfPagesBrowser,
  parseBillPageFromGeometry,
} from './pdfClientParser';
import {
  clip,
  coerceMoney,
  coerceSeason,
  coerceStatus,
  coerceYear,
  computeFacets,
  computeReportsFromBills,
  filterBillsLocal,
  makeLocationId,
  matchPortalTableRows,
  norm,
  nowStamp,
  sanitizePsid,
  sortBillsList,
} from './billUtils';
import { OfflineStore, type LocalUserRecord } from './offline';
import type {
  Bill,
  FailedPageInfo,
  ImportLog,
  LocationItem,
  LocationsResponse,
  PaymentStatus,
  User,
  UserRole,
} from '../types';

export { computeFacets, computeReportsFromBills, filterBillsLocal, makeLocationId, sortBillsList };

export const DEFAULT_ADMIN_UID = 'local-admin';
export const DEFAULT_ADMIN_EMAIL = 'rashidjameel60@gmail.com';
export const DEFAULT_ADMIN_NAME = 'Rashid Jameel';

export const DEFAULT_DISTRICTS: Record<string, string[]> = {
  Sahiwal: ['Sahiwal', 'Chichawatni'],
  Pakpattan: ['Arifwala'],
  Okara: ['Okara'],
  Khanewal: ['Mian Channu'],
  Faisalabad: ['Tandlianwala'],
};

async function hashPassword(password: string): Promise<string> {
  if (!password) return '';
  const buf = new TextEncoder().encode(`vrm-local-salt:${password}`);
  return computeSha256Hex(buf.buffer as ArrayBuffer);
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Operation timed out')), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function toPublicUser(u: LocalUserRecord): User {
  return {
    uid: u.uid,
    displayName: u.displayName,
    email: u.email,
    role: u.role,
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}

export async function ensureLocalDefaults(): Promise<void> {
  const existingUsers = await OfflineStore.getAllUsers();
  if (existingUsers.length === 0) {
    const cachedUser = await OfflineStore.getMeta<User>('user');
    await OfflineStore.putUser({
      uid: DEFAULT_ADMIN_UID,
      displayName: cachedUser?.displayName || DEFAULT_ADMIN_NAME,
      email: cachedUser?.email || DEFAULT_ADMIN_EMAIL,
      role: 'admin',
      isActive: true,
      passwordHash: '',
      createdAt: nowStamp(),
    });
  }

  const existingLocs = await OfflineStore.getAllLocations();
  if (existingLocs.length === 0) {
    const seedLocs: LocationItem[] = [];
    for (const [district, tehsils] of Object.entries(DEFAULT_DISTRICTS)) {
      for (const tehsil of tehsils) {
        seedLocs.push({
          id: makeLocationId(district, tehsil, ''),
          district,
          tehsil,
          village: '',
          createdBy: DEFAULT_ADMIN_UID,
        });
      }
    }
    await OfflineStore.putLocationsBatch(seedLocs);
  }
}

export async function bootstrapLocalSession(): Promise<{
  user: User | null;
  canQuickEnterAdmin: boolean;
}> {
  await ensureLocalDefaults();
  const users = await OfflineStore.getAllUsers();
  const adminRec =
    users.find((u) => u.uid === DEFAULT_ADMIN_UID) ||
    users.find((u) => u.role === 'admin' && u.isActive);
  const canQuickEnterAdmin = Boolean(adminRec && !adminRec.passwordHash);

  const signedOut = await OfflineStore.getMeta<boolean>('local_signed_out');
  if (signedOut) {
    return { user: null, canQuickEnterAdmin };
  }

  const activeUid = await OfflineStore.getMeta<string>('active_local_uid');
  if (activeUid) {
    const match = users.find((u) => u.uid === activeUid && u.isActive && u.role !== 'pending');
    if (match) {
      return { user: toPublicUser(match), canQuickEnterAdmin };
    }
  }

  if (canQuickEnterAdmin && adminRec) {
    await OfflineStore.setMeta('active_local_uid', adminRec.uid);
    return { user: toPublicUser(adminRec), canQuickEnterAdmin };
  }

  return { user: null, canQuickEnterAdmin };
}

export async function quickEnterAdminLocal(): Promise<User> {
  await ensureLocalDefaults();
  const users = await OfflineStore.getAllUsers();
  const adminRec =
    users.find((u) => u.uid === DEFAULT_ADMIN_UID) ||
    users.find((u) => u.role === 'admin' && u.isActive);
  if (!adminRec) {
    throw new Error('Local administrator account not found.');
  }
  if (adminRec.passwordHash) {
    throw new Error('Admin password is enabled. Please sign in with your password.');
  }
  await OfflineStore.setMeta('local_signed_out', false);
  await OfflineStore.setMeta('active_local_uid', adminRec.uid);
  return toPublicUser(adminRec);
}

export async function signInLocal(identifier: string, password: string): Promise<User> {
  await ensureLocalDefaults();
  const clean = norm(identifier).toLowerCase();
  if (!clean) throw new Error('Email or name is required.');

  const users = await OfflineStore.getAllUsers();
  const match = users.find(
    (u) =>
      (u.email || '').toLowerCase() === clean ||
      u.displayName.toLowerCase() === clean
  );
  if (!match) {
    throw new Error('No local user found with that email or name.');
  }
  if (!match.isActive || match.role === 'pending') {
    throw new Error('This account is disabled. Contact Admin to activate it.');
  }
  if (match.passwordHash) {
    const enteredHash = await hashPassword(password);
    if (enteredHash !== match.passwordHash) {
      throw new Error('Incorrect password.');
    }
  }

  await OfflineStore.setMeta('local_signed_out', false);
  await OfflineStore.setMeta('active_local_uid', match.uid);
  return toPublicUser(match);
}

export async function signOutLocal(): Promise<void> {
  await OfflineStore.setMeta('local_signed_out', true);
  await OfflineStore.setMeta('active_local_uid', null);
}

export async function fetchUsersLocal(): Promise<User[]> {
  await ensureLocalDefaults();
  const users = await OfflineStore.getAllUsers();
  return users.map(toPublicUser);
}

export async function createUserLocal(params: {
  displayName: string;
  email: string;
  password: string;
  role: Exclude<UserRole, 'pending'>;
}): Promise<User> {
  await ensureLocalDefaults();
  const safeName = clip(params.displayName, 120);
  const safeEmail = clip(params.email, 200).toLowerCase();
  const password = params.password;
  const role: Exclude<UserRole, 'pending'> =
    params.role === 'admin' || params.role === 'operator' || params.role === 'viewer'
      ? params.role
      : 'viewer';

  if (!safeName) throw new Error('Full name is required');
  if (!safeEmail) throw new Error('Email or username is required');
  if (!password || password.length < 4) {
    throw new Error('Password must be at least 4 characters');
  }

  const users = await OfflineStore.getAllUsers();
  if (users.some((u) => (u.email || '').toLowerCase() === safeEmail)) {
    throw new Error('A user with this email/username already exists.');
  }

  const uid = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const rec: LocalUserRecord = {
    uid,
    displayName: safeName,
    email: safeEmail,
    role,
    isActive: true,
    passwordHash: await hashPassword(password),
    createdAt: nowStamp(),
  };
  await OfflineStore.putUser(rec);
  return toPublicUser(rec);
}

export async function updateUserLocal(
  targetUid: string,
  updates: { role?: UserRole; isActive?: boolean; displayName?: string; password?: string }
): Promise<void> {
  const existing = await OfflineStore.getUserByUid(targetUid);
  if (!existing) throw new Error('User not found');
  const next: LocalUserRecord = {
    ...existing,
    ...(updates.role ? { role: updates.role } : {}),
    ...(typeof updates.isActive === 'boolean' ? { isActive: updates.isActive } : {}),
    ...(updates.displayName ? { displayName: clip(updates.displayName, 120) } : {}),
  };
  if (typeof updates.password === 'string') {
    next.passwordHash = updates.password ? await hashPassword(updates.password) : '';
  }
  await OfflineStore.putUser(next);
}

export async function deleteUserLocal(targetUid: string): Promise<void> {
  if (targetUid === DEFAULT_ADMIN_UID) {
    throw new Error('Cannot remove primary local Administrator account.');
  }
  await OfflineStore.deleteUser(targetUid);
}

export async function fetchLocationsLocal(allBills: Bill[]): Promise<LocationsResponse> {
  await ensureLocalDefaults();
  const locs = (await OfflineStore.getAllLocations()).sort((a, b) =>
    `${a.district}|${a.tehsil}|${a.village}`.localeCompare(
      `${b.district}|${b.tehsil}|${b.village}`
    )
  );

  const districts: Record<string, string[]> = {};
  for (const [d, ts] of Object.entries(DEFAULT_DISTRICTS)) {
    districts[d] = [...ts];
  }
  for (const l of locs) {
    if (!districts[l.district]) districts[l.district] = [];
    if (l.tehsil && !districts[l.district].includes(l.tehsil)) {
      districts[l.district].push(l.tehsil);
    }
  }

  const bvMap = new Map<string, { district: string; tehsil: string; village: string }>();
  for (const b of allBills) {
    if (!b.village) continue;
    const key = `${b.district}|${b.tehsil}|${b.village}`;
    if (!bvMap.has(key)) {
      bvMap.set(key, { district: b.district, tehsil: b.tehsil, village: b.village });
    }
    if (b.district && !districts[b.district]) districts[b.district] = [];
    if (b.district && b.tehsil && !districts[b.district].includes(b.tehsil)) {
      districts[b.district].push(b.tehsil);
    }
  }

  return {
    districts,
    locations: locs,
    bill_villages: Array.from(bvMap.values()),
  };
}

export async function addLocationLocal(
  uid: string,
  district: string,
  tehsil: string,
  village: string
): Promise<void> {
  const d = clip(district, 80);
  const t = clip(tehsil, 80);
  const v = clip(village, 120);
  if (!d || !t) throw new Error('District and Tehsil are required');

  const locId = makeLocationId(d, t, v);
  await OfflineStore.putLocationsBatch([
    {
      id: locId,
      district: d,
      tehsil: t,
      village: v,
      createdBy: uid,
    },
  ]);
}

export async function fetchAllBillsLocal(): Promise<Bill[]> {
  const rows = await OfflineStore.getAllBills();
  return sortBillsList(rows);
}

export async function bulkUpdatePaymentStatusLocal(params: {
  bills: Bill[];
  payment_status: PaymentStatus;
  operatorName: string;
}): Promise<Bill[]> {
  if (params.bills.length === 0) return [];
  const nowStr = nowStamp();
  const nextStatus = coerceStatus(params.payment_status);
  const updated = params.bills.map((b) => ({
    ...b,
    payment_status: nextStatus,
    payment_date: nextStatus === 'Paid' ? b.payment_date || nowStr.slice(0, 10) : '',
    payment_method: nextStatus === 'Paid' ? b.payment_method || 'Offline Entry' : '',
    verification_note: clip(`Bulk updated to ${nextStatus} by ${params.operatorName}`, 300),
    verified_at: nowStr,
    updated_at: nowStr,
  }));
  await OfflineStore.putBillsBatch(updated);
  return updated;
}

export async function seedSampleBillsLocal(uid: string): Promise<Bill[]> {
  const nowStr = nowStamp();
  const year = new Date().getFullYear();
  const samples: Bill[] = [
    {
      id: '40291000010000001',
      district: 'Sahiwal',
      tehsil: 'Sahiwal',
      village: '130/9L',
      year,
      season: 'Kharif',
      khata: '12',
      owner: 'Muhammad Akram',
      father: 'Haji Allah Ditta',
      psid: '40291000010000001',
      issue_date: '01/10/2026',
      due_date: '30/11/2026',
      amount_before: 1450,
      amount_after: 1595,
      area: '12 Kanal, 4 Marla',
      bill_number: '100451',
      payment_status: 'Paid',
      payment_date: '15/10/2026',
      payment_method: 'ePay Punjab',
      verification_note: 'Sample paid record',
      verified_at: nowStr,
      source_pdf: '',
      source_page: null,
      createdBy: uid,
      imported_at: nowStr,
      updated_at: nowStr,
    },
    {
      id: '40291000010000002',
      district: 'Sahiwal',
      tehsil: 'Sahiwal',
      village: '130/9L',
      year,
      season: 'Kharif',
      khata: '18',
      owner: 'Ghulam Farid',
      father: 'Chaudhry Rehmat Ali',
      psid: '40291000010000002',
      issue_date: '01/10/2026',
      due_date: '30/11/2026',
      amount_before: 2300,
      amount_after: 2530,
      area: '18 Kanal, 0 Marla',
      bill_number: '100452',
      payment_status: 'Unpaid',
      payment_date: '',
      payment_method: '',
      verification_note: 'Sample unpaid record',
      verified_at: '',
      source_pdf: '',
      source_page: null,
      createdBy: uid,
      imported_at: nowStr,
      updated_at: nowStr,
    },
    {
      id: '40291000010000003',
      district: 'Sahiwal',
      tehsil: 'Chichawatni',
      village: '45/12L',
      year,
      season: 'Kharif',
      khata: '7',
      owner: 'Tariq Mehmood',
      father: 'Sher Muhammad',
      psid: '40291000010000003',
      issue_date: '01/10/2026',
      due_date: '30/11/2026',
      amount_before: 980,
      amount_after: 1078,
      area: '8 Kanal, 10 Marla',
      bill_number: '100453',
      payment_status: 'Unverified',
      payment_date: '',
      payment_method: '',
      verification_note: '',
      verified_at: '',
      source_pdf: '',
      source_page: null,
      createdBy: uid,
      imported_at: nowStr,
      updated_at: nowStr,
    },
  ];
  await OfflineStore.putBillsBatch(samples);
  await addLocationLocal(uid, 'Sahiwal', 'Sahiwal', '130/9L');
  await addLocationLocal(uid, 'Sahiwal', 'Chichawatni', '45/12L');
  return samples;
}

export async function createOrUpdateBillLocal(
  uid: string,
  data: Partial<Bill>,
  allBills: Bill[],
  existingId?: string
): Promise<Bill> {
  const psid = sanitizePsid(existingId || data.psid);
  if (!psid) throw new Error('PSID is required (digits/letters/hyphens only)');

  const district = clip(data.district, 80);
  const tehsil = clip(data.tehsil, 80);
  const village = clip(data.village, 120);
  if (!district || !tehsil || !village) {
    throw new Error('District, Tehsil, and Village are required');
  }

  const now = nowStamp();
  const prev = existingId ? allBills.find((b) => b.id === existingId) : undefined;
  if (!existingId && allBills.some((b) => b.id === psid || b.psid === psid)) {
    throw new Error(`Duplicate PSID already exists (${psid})`);
  }

  const saved: Bill = {
    id: psid,
    district,
    tehsil,
    village,
    year: coerceYear(data.year),
    season: coerceSeason(data.season),
    khata: clip(data.khata, 60),
    owner: clip(data.owner, 160),
    father: clip(data.father, 160),
    psid,
    issue_date: clip(data.issue_date, 30),
    due_date: clip(data.due_date, 30),
    amount_before: coerceMoney(data.amount_before),
    amount_after: coerceMoney(data.amount_after),
    area: clip(data.area, 80),
    bill_number: clip(data.bill_number, 60),
    payment_status: coerceStatus(data.payment_status),
    payment_date: clip(data.payment_date, 30),
    payment_method: clip(data.payment_method, 80),
    verification_note: clip(data.verification_note, 300),
    verified_at: clip(data.verified_at, 40),
    source_pdf: prev?.source_pdf || clip(data.source_pdf, 200),
    source_page:
      prev?.source_page ??
      (data.source_page && Number.isInteger(Number(data.source_page)) && Number(data.source_page) >= 1
        ? Math.trunc(Number(data.source_page))
        : null),
    createdBy: prev?.createdBy || uid,
    imported_at: prev?.imported_at || now,
    updated_at: now,
  };

  await OfflineStore.putBillsBatch([saved]);
  await addLocationLocal(uid, district, tehsil, village);
  return saved;
}

export async function bulkDeleteBillsLocal(ids: string[]): Promise<void> {
  const unique = Array.from(new Set(ids)).filter(Boolean);
  await OfflineStore.deleteBillsBatch(unique);
}

export async function importPdfLocal(params: {
  uid: string;
  userName: string;
  file: File;
  district: string;
  tehsil: string;
  village: string;
  preferPdfMetadata?: boolean;
  skipAlreadyImported?: boolean;
  knownLocationKeys?: Set<string>;
  allowReimport: boolean;
  existingPsids: Set<string>;
  onProgress?: (msg: string) => void;
}): Promise<{
  filename: string;
  village: string;
  pages: number;
  added: number;
  duplicates: number;
  errors: number;
  skippedFile?: boolean;
  failed_pages: FailedPageInfo[];
  addedBills: Bill[];
}> {
  const {
    uid,
    userName,
    file,
    preferPdfMetadata,
    skipAlreadyImported,
    knownLocationKeys,
    allowReimport,
    existingPsids,
    onProgress,
  } = params;

  const safeName = clip(file.name.replace(/[^\w.\-() ]+/g, '_') || 'abiana.pdf', 200);
  const rawBuffer = await file.arrayBuffer();
  const sha = await computeSha256Hex(rawBuffer);

  const oldLog = await OfflineStore.getImportById(sha);
  if (oldLog && !allowReimport) {
    if (skipAlreadyImported) {
      return {
        filename: oldLog.filename || safeName,
        village: oldLog.village || file.name.replace(/\.pdf$/i, '').trim(),
        pages: 0,
        added: 0,
        duplicates: 0,
        errors: 0,
        skippedFile: true,
        failed_pages: [],
        addedBills: [],
      };
    }
    throw new Error(
      `This exact PDF (${oldLog.filename || file.name}) was already imported at ${oldLog.imported_at}. Check 'Retry failed pages' to re-scan without duplicating PSIDs.`
    );
  }

  // Save raw PDF blob locally with 3s timeout so storage limits never stall batch import
  const blobSavePromise = withTimeout(OfflineStore.putPdfBlob(sha, rawBuffer), 3000).catch(
    () => {}
  );

  onProgress?.('Extracting PDF pages...');
  const extractedPages = await extractPdfPagesBrowser(rawBuffer, (done, total) => {
    onProgress?.(`Reading page ${done} / ${total}...`);
  });

  let district = clip(params.district, 80);
  let tehsil = clip(params.tehsil, 80);
  let village = clip(params.village, 120);

  if ((preferPdfMetadata || !district || !tehsil || !village) && extractedPages.length > 0) {
    try {
      const p1 = parseBillPageFromGeometry(
        extractedPages[0].text,
        extractedPages[0].words,
        extractedPages[0].width,
        extractedPages[0].height,
        district,
        tehsil,
        village
      );
      if (preferPdfMetadata) {
        district = clip(p1.district, 80) || district;
        tehsil = clip(p1.tehsil, 80) || tehsil;
        village = clip(p1.village, 120) || village || clip(file.name.replace(/\.pdf$/i, ''), 120);
      } else {
        district = district || clip(p1.district, 80);
        tehsil = tehsil || clip(p1.tehsil, 80);
        village = village || clip(p1.village || file.name.replace(/\.pdf$/i, ''), 120);
      }
    } catch {
      if (preferPdfMetadata && !village) {
        village = clip(file.name.replace(/\.pdf$/i, ''), 120);
      }
    }
  }

  if (!district || !tehsil || !village) {
    await blobSavePromise;
    throw new Error('District, Tehsil, and Village name are required');
  }

  const pages = extractedPages.length;
  let added = 0;
  let duplicates = 0;
  let errors = 0;
  const failedPages: FailedPageInfo[] = [];
  const addedBills: Bill[] = [];
  const seenInFile = new Set<string>();
  const nowStr = nowStamp();

  for (const p of extractedPages) {
    try {
      const parsed = parseBillPageFromGeometry(
        p.text,
        p.words,
        p.width,
        p.height,
        district,
        tehsil,
        village
      );
      const psid = sanitizePsid(parsed.psid);
      if (!psid) throw new Error('Invalid PSID format');

      if (existingPsids.has(psid) || seenInFile.has(psid)) {
        duplicates++;
        continue;
      }
      seenInFile.add(psid);
      existingPsids.add(psid);

      addedBills.push({
        id: psid,
        district: clip(parsed.district || district, 80),
        tehsil: clip(parsed.tehsil || tehsil, 80),
        village: clip(parsed.village || village, 120),
        year: coerceYear(parsed.year),
        season: coerceSeason(parsed.season),
        khata: clip(parsed.khata, 60),
        owner: clip(parsed.owner, 160),
        father: clip(parsed.father, 160),
        psid,
        issue_date: clip(parsed.issue_date, 30),
        due_date: clip(parsed.due_date, 30),
        amount_before: coerceMoney(parsed.amount_before),
        amount_after: coerceMoney(parsed.amount_after),
        area: clip(parsed.area, 80),
        bill_number: clip(parsed.bill_number, 60),
        payment_status: 'Unverified',
        payment_date: '',
        payment_method: '',
        verification_note: '',
        verified_at: '',
        source_pdf: sha,
        source_page: Math.trunc(p.pageNumber),
        createdBy: uid,
        imported_at: nowStr,
        updated_at: nowStr,
      });
      added++;
    } catch (exc) {
      errors++;
      failedPages.push({
        page: p.pageNumber,
        error: exc instanceof Error ? exc.message : String(exc),
        snippet: p.text.slice(0, 700),
      });
    }
  }

  onProgress?.(`Saving ${addedBills.length} bills locally...`);
  if (addedBills.length > 0) {
    await OfflineStore.putBillsBatch(addedBills);
  }

  const locKey = `${district.toLowerCase()}|${tehsil.toLowerCase()}|${village.toLowerCase()}`;
  if (!knownLocationKeys || !knownLocationKeys.has(locKey)) {
    await addLocationLocal(uid, district, tehsil, village);
    knownLocationKeys?.add(locKey);
  }

  const nextLog: ImportLog = {
    id: sha,
    sha256: sha,
    filename: safeName,
    district,
    tehsil,
    village,
    importedByUid: uid,
    imported_by: clip(userName, 120),
    imported_at: nowStr,
    pages,
    added: (oldLog?.added || 0) + added,
    duplicates,
    errors,
  };
  await OfflineStore.putImportLog(nextLog);
  await blobSavePromise;

  return {
    filename: safeName,
    village,
    pages,
    added,
    duplicates,
    errors,
    failed_pages: failedPages,
    addedBills,
  };
}

export async function fetchImportsLocal(): Promise<ImportLog[]> {
  const logs = await OfflineStore.getAllImports();
  return logs.sort((a, b) => (b.imported_at || '').localeCompare(a.imported_at || '')).slice(0, 100);
}

export async function updatePaymentManualLocal(params: {
  bill: Bill;
  payment_status: PaymentStatus;
  payment_date: string;
  payment_method: string;
  operatorName: string;
}): Promise<Bill> {
  const nowStr = nowStamp();
  const updated: Bill = {
    ...params.bill,
    payment_status: coerceStatus(params.payment_status),
    payment_date: clip(params.payment_date, 30),
    payment_method: clip(params.payment_method, 80),
    verification_note: clip(`Manual portal verification by ${params.operatorName}`, 300),
    verified_at: nowStr,
    updated_at: nowStr,
  };
  await OfflineStore.putBillsBatch([updated]);
  return updated;
}

export async function fetchAppSettingsLocal(): Promise<{
  eabiana_api_url: string;
  eabiana_api_timeout: string;
}> {
  const saved = await OfflineStore.getMeta<{
    eabiana_api_url?: string;
    eabiana_api_timeout?: string;
  }>('app_settings');
  return {
    eabiana_api_url: saved?.eabiana_api_url || '',
    eabiana_api_timeout: saved?.eabiana_api_timeout || '12',
  };
}

export async function saveAppSettingsLocal(apiUrl: string, timeoutSec: string): Promise<void> {
  const url = clip(apiUrl, 300);
  if (url && !/^https:\/\//i.test(url)) {
    throw new Error('Authorized API URL must start with https://');
  }
  await OfflineStore.setMeta('app_settings', {
    eabiana_api_url: url,
    eabiana_api_timeout: clip(timeoutSec || '12', 10),
  });
}

export async function checkPaymentsBatchLocal(params: {
  selectedBills: Bill[];
}): Promise<{
  checked: number;
  paid: number;
  unpaid: number;
  failed: number;
  message: string;
  updatedBills: Bill[];
}> {
  const settings = await fetchAppSettingsLocal();
  const apiUrl = settings.eabiana_api_url.trim();
  const timeoutSec = Math.min(Math.max(Number(settings.eabiana_api_timeout || 12), 2), 60);

  const targets = params.selectedBills.filter((b) => b.payment_status !== 'Paid').slice(0, 200);
  if (targets.length === 0) {
    return {
      checked: 0,
      paid: 0,
      unpaid: 0,
      failed: 0,
      message: 'No unpaid records selected',
      updatedBills: [],
    };
  }

  const nowStr = nowStamp();
  const updatedBills: Bill[] = [];

  if (!apiUrl || !navigator.onLine) {
    for (const b of targets) {
      updatedBills.push({
        ...b,
        payment_status: 'Verification Failed',
        verification_note: !navigator.onLine
          ? 'Offline mode — verify via FORM-2 Excel upload or manual Paid/Unpaid buttons'
          : 'No official public e-Abiana API configured',
        verified_at: nowStr,
        updated_at: nowStr,
      });
    }
    await OfflineStore.putBillsBatch(updatedBills);
    return {
      checked: targets.length,
      paid: 0,
      unpaid: 0,
      failed: targets.length,
      message: !navigator.onLine
        ? 'App is in Offline Mode. Upload FORM-2 Excel/CSV below or mark Paid/Unpaid manually.'
        : 'No official e-Abiana verification API is configured. Upload FORM-2 Excel or mark Paid/Unpaid manually.',
      updatedBills,
    };
  }

  let paid = 0;
  let unpaid = 0;
  let failed = 0;

  for (const b of targets) {
    try {
      const targetUrl = new URL(apiUrl);
      targetUrl.searchParams.set('psid', b.psid);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutSec * 1000);
      const resp = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const payload = (await resp.json()) as Record<string, unknown>;
      const rawStatus = String(payload.status || payload.bill_status || '')
        .trim()
        .toUpperCase();

      if (rawStatus === 'PAID') {
        updatedBills.push({
          ...b,
          payment_status: 'Paid',
          payment_date: clip(payload.payment_date || '', 30),
          payment_method: clip(payload.payment_method || payload.channel || '', 80),
          verification_note: 'Verified via authorized API',
          verified_at: nowStr,
          updated_at: nowStr,
        });
        paid++;
      } else if (rawStatus === 'UNPAID') {
        updatedBills.push({
          ...b,
          payment_status: 'Unpaid',
          payment_date: '',
          payment_method: '',
          verification_note: 'Verified via authorized API',
          verified_at: nowStr,
          updated_at: nowStr,
        });
        unpaid++;
      } else {
        throw new Error(`Unexpected status: ${rawStatus || 'empty'}`);
      }
    } catch (err) {
      failed++;
      updatedBills.push({
        ...b,
        payment_status: 'Verification Failed',
        verification_note: clip(err instanceof Error ? err.message : String(err), 300),
        verified_at: nowStr,
        updated_at: nowStr,
      });
    }
  }

  await OfflineStore.putBillsBatch(updatedBills);
  return {
    checked: targets.length,
    paid,
    unpaid,
    failed,
    message: 'API verification complete',
    updatedBills,
  };
}

export async function reconcilePortalTableLocal(params: {
  allBills: Bill[];
  isAdmin: boolean;
  district: string;
  tehsil: string;
  village: string;
  year: number;
  season: string;
  table: string[][];
}): Promise<{
  excel_paid: number;
  excel_unpaid: number;
  matched_paid: number;
  matched_unpaid: number;
  possible_paid: number;
  updatedBills: Bill[];
}> {
  const res = matchPortalTableRows(params);
  await OfflineStore.putBillsBatch(res.updatedBills);
  return res;
}

export async function exportJsonBackupLocal(): Promise<Blob> {
  const [bills, locs, imports] = await Promise.all([
    fetchAllBillsLocal(),
    OfflineStore.getAllLocations(),
    OfflineStore.getAllImports(),
  ]);
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    bills,
    locations: locs,
    imports,
  };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

export async function restoreJsonBackupLocal(
  uid: string,
  file: File,
  existingPsids: Set<string>
): Promise<{ restoredBills: number; skippedDuplicates: number; addedBills: Bill[] }> {
  const text = await file.text();
  const parsed = JSON.parse(text) as {
    bills?: Partial<Bill>[];
    locations?: LocationItem[];
    imports?: ImportLog[];
  };
  if (!parsed || !Array.isArray(parsed.bills)) {
    throw new Error('Invalid JSON backup file (missing bills array)');
  }

  let restored = 0;
  let skipped = 0;
  const nowStr = nowStamp();
  const toInsert: Bill[] = [];
  const locMap = new Map<string, LocationItem>();

  for (const b of parsed.bills) {
    const psid = sanitizePsid(b.psid || b.id);
    if (!psid || !b.district || !b.tehsil || !b.village) continue;
    if (existingPsids.has(psid)) {
      skipped++;
      continue;
    }
    existingPsids.add(psid);
    const d = clip(b.district, 80);
    const t = clip(b.tehsil, 80);
    const v = clip(b.village, 120);
    const locId = makeLocationId(d, t, v);
    if (!locMap.has(locId)) {
      locMap.set(locId, { id: locId, district: d, tehsil: t, village: v, createdBy: uid });
    }
    toInsert.push({
      id: psid,
      district: d,
      tehsil: t,
      village: v,
      year: coerceYear(b.year),
      season: coerceSeason(b.season),
      khata: clip(b.khata, 60),
      owner: clip(b.owner, 160),
      father: clip(b.father, 160),
      psid,
      issue_date: clip(b.issue_date, 30),
      due_date: clip(b.due_date, 30),
      amount_before: coerceMoney(b.amount_before),
      amount_after: coerceMoney(b.amount_after),
      area: clip(b.area, 80),
      bill_number: clip(b.bill_number, 60),
      payment_status: coerceStatus(b.payment_status),
      payment_date: clip(b.payment_date, 30),
      payment_method: clip(b.payment_method, 80),
      verification_note: clip(b.verification_note, 300),
      verified_at: clip(b.verified_at, 40),
      source_pdf: clip(b.source_pdf, 200),
      source_page:
        b.source_page && Number.isInteger(Number(b.source_page)) && Number(b.source_page) >= 1
          ? Math.trunc(Number(b.source_page))
          : null,
      createdBy: uid,
      imported_at: b.imported_at || nowStr,
      updated_at: nowStr,
    });
    restored++;
  }

  if (toInsert.length > 0) {
    await OfflineStore.putBillsBatch(toInsert);
  }
  if (Array.isArray(parsed.locations)) {
    for (const l of parsed.locations) {
      if (l.district && l.tehsil) {
        const lid = l.id || makeLocationId(l.district, l.tehsil, l.village || '');
        locMap.set(lid, { ...l, id: lid });
      }
    }
  }
  if (locMap.size > 0) {
    await OfflineStore.putLocationsBatch(Array.from(locMap.values()));
  }
  if (Array.isArray(parsed.imports)) {
    for (const imp of parsed.imports) {
      if (imp.sha256 || imp.id) {
        await OfflineStore.putImportLog({ ...imp, id: imp.id || imp.sha256 });
      }
    }
  }

  return { restoredBills: restored, skippedDuplicates: skipped, addedBills: toInsert };
}
