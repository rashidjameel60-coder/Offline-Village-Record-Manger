import type {
  Bill,
  BillsFacets,
  PaymentStatus,
  ReportsData,
} from '../types';

export const ALLOWED_STATUSES = new Set<PaymentStatus>([
  'Unverified',
  'Paid',
  'Unpaid',
  'Verification Failed',
  'Possible Paid',
]);

export function norm(s: unknown): string {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

export function digits(s: unknown): string {
  return String(s ?? '').replace(/\D/g, '');
}

export function money(s: unknown): number | null {
  const cleaned = String(s ?? '').replace(/,/g, '').trim();
  const m = cleaned.match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

export function clip(val: unknown, max: number): string {
  const s = norm(val);
  return s.length > max ? s.slice(0, max) : s;
}

export function sanitizePsid(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 40);
}

export function coerceYear(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Math.trunc(Number(val));
  if (!Number.isFinite(n) || n < 1900 || n > 2100) return null;
  return n;
}

export function coerceMoney(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

export function coerceSeason(val: unknown): '' | 'Rabi' | 'Kharif' {
  const s = norm(val).toLowerCase();
  if (s === 'rabi') return 'Rabi';
  if (s === 'kharif') return 'Kharif';
  return '';
}

export function coerceStatus(val: unknown): PaymentStatus {
  const s = String(val ?? 'Unverified') as PaymentStatus;
  return ALLOWED_STATUSES.has(s) ? s : 'Unverified';
}

export function nowStamp(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

export function makeLocationId(district: string, tehsil: string, village: string): string {
  const nd = norm(district).toLowerCase();
  const nt = norm(tehsil).toLowerCase();
  const nv = norm(village).toLowerCase();
  const raw = `${nd}|${nt}|${nv}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hex = (h >>> 0).toString(16).padStart(8, '0');
  const slug = `${nd}_${nt}_${nv || 'all'}`
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 90);
  return `${slug || 'loc'}_${hex}`;
}

export function sortBillsList(rows: Bill[]): Bill[] {
  return [...rows].sort((a, b) => {
    const cmp1 = `${a.district}|${a.tehsil}|${a.village}`.localeCompare(
      `${b.district}|${b.tehsil}|${b.village}`
    );
    if (cmp1 !== 0) return cmp1;
    const yDiff = (b.year ?? 0) - (a.year ?? 0);
    if (yDiff !== 0) return yDiff;
    const ka = Number.parseInt(a.khata, 10);
    const kb = Number.parseInt(b.khata, 10);
    if (!Number.isNaN(ka) && !Number.isNaN(kb) && ka !== kb) return ka - kb;
    return a.khata.localeCompare(b.khata) || a.owner.localeCompare(b.owner);
  });
}

export function computeFacets(allBills: Bill[]): BillsFacets {
  const districts = new Set<string>();
  const tehsils = new Set<string>();
  const villages = new Set<string>();
  const years = new Set<string>();
  const seasons = new Set<string>();

  for (const b of allBills) {
    if (b.district) districts.add(b.district);
    if (b.tehsil) tehsils.add(b.tehsil);
    if (b.village) villages.add(b.village);
    if (b.year != null) years.add(String(b.year));
    if (b.season) seasons.add(b.season);
  }

  return {
    districts: Array.from(districts).sort(),
    tehsils: Array.from(tehsils).sort(),
    villages: Array.from(villages).sort(),
    years: Array.from(years).sort((a, b) => Number(b) - Number(a)),
    seasons: Array.from(seasons).sort(),
  };
}

export interface BillFilterCriteria {
  query?: string;
  districts: string[];
  tehsils: string[];
  villages: string[];
  years: string[];
  seasons: string[];
  statuses: string[];
  khata: string;
  owner: string;
  father: string;
  psid: string;
}

export function filterBillsLocal(allBills: Bill[], filters: BillFilterCriteria): Bill[] {
  const q = (filters.query || '').trim().toLowerCase();
  const fk = filters.khata.trim().toLowerCase();
  const fo = filters.owner.trim().toLowerCase();
  const ff = filters.father.trim().toLowerCase();
  const fp = filters.psid.trim().toLowerCase();

  return allBills.filter((b) => {
    if (filters.districts.length && !filters.districts.includes(b.district)) return false;
    if (filters.tehsils.length && !filters.tehsils.includes(b.tehsil)) return false;
    if (filters.villages.length && !filters.villages.includes(b.village)) return false;
    if (filters.years.length && !filters.years.includes(String(b.year ?? ''))) return false;
    if (filters.seasons.length && !filters.seasons.includes(b.season)) return false;
    if (filters.statuses.length && !filters.statuses.includes(b.payment_status)) return false;
    if (fk && !b.khata.toLowerCase().includes(fk)) return false;
    if (fo && !b.owner.toLowerCase().includes(fo)) return false;
    if (ff && !b.father.toLowerCase().includes(ff)) return false;
    if (fp && !b.psid.toLowerCase().includes(fp)) return false;
    if (q) {
      const hay = `${b.village} ${b.khata} ${b.owner} ${b.father} ${b.psid} ${b.bill_number}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeReportsFromBills(rows: Bill[]): ReportsData {
  const khataKeys = new Set<string>();
  let total_before = 0;
  let total_after = 0;
  let paid_count = 0;
  let paid_amount = 0;
  let unpaid_count = 0;
  let unpaid_amount = 0;
  let failed_count = 0;
  let unverified_count = 0;

  const villageMap = new Map<
    string,
    {
      district: string;
      tehsil: string;
      village: string;
      bills: number;
      khatas: Set<string>;
      amount_before: number;
      amount_after: number;
      paid: number;
      unpaid: number;
    }
  >();

  const seasonMap = new Map<
    string,
    {
      year: number | null;
      season: string;
      bills: number;
      khatas: Set<string>;
      amount_before: number;
      paid: number;
      unpaid: number;
    }
  >();

  const dtMap = new Map<
    string,
    {
      district: string;
      tehsil: string;
      bills: number;
      khatas: Set<string>;
      amount_before: number;
    }
  >();

  const khataMap = new Map<
    string,
    {
      district: string;
      tehsil: string;
      village: string;
      khata: string;
      owners: Set<string>;
      bills: number;
      amount_before: number;
      paid: number;
      unpaid: number;
    }
  >();

  for (const r of rows) {
    const ab = Number(r.amount_before || 0);
    const aa = Number(r.amount_after || 0);
    total_before += ab;
    total_after += aa;
    khataKeys.add(`${r.village}|${r.khata || ''}`);

    if (r.payment_status === 'Paid') {
      paid_count++;
      paid_amount += ab;
    } else if (r.payment_status === 'Unpaid') {
      unpaid_count++;
      unpaid_amount += ab;
    } else if (r.payment_status === 'Verification Failed') {
      failed_count++;
    } else {
      unverified_count++;
    }

    const vk = `${r.district}|${r.tehsil}|${r.village}`;
    let vEntry = villageMap.get(vk);
    if (!vEntry) {
      vEntry = {
        district: r.district,
        tehsil: r.tehsil,
        village: r.village,
        bills: 0,
        khatas: new Set(),
        amount_before: 0,
        amount_after: 0,
        paid: 0,
        unpaid: 0,
      };
      villageMap.set(vk, vEntry);
    }
    vEntry.bills++;
    vEntry.khatas.add(r.khata || '');
    vEntry.amount_before += ab;
    vEntry.amount_after += aa;
    if (r.payment_status === 'Paid') vEntry.paid++;
    if (r.payment_status === 'Unpaid') vEntry.unpaid++;

    const sk = `${r.year ?? ''}|${r.season}`;
    let sEntry = seasonMap.get(sk);
    if (!sEntry) {
      sEntry = {
        year: r.year,
        season: r.season,
        bills: 0,
        khatas: new Set(),
        amount_before: 0,
        paid: 0,
        unpaid: 0,
      };
      seasonMap.set(sk, sEntry);
    }
    sEntry.bills++;
    sEntry.khatas.add(r.khata || '');
    sEntry.amount_before += ab;
    if (r.payment_status === 'Paid') sEntry.paid++;
    if (r.payment_status === 'Unpaid') sEntry.unpaid++;

    const dtk = `${r.district}|${r.tehsil}`;
    let dtEntry = dtMap.get(dtk);
    if (!dtEntry) {
      dtEntry = {
        district: r.district,
        tehsil: r.tehsil,
        bills: 0,
        khatas: new Set(),
        amount_before: 0,
      };
      dtMap.set(dtk, dtEntry);
    }
    dtEntry.bills++;
    dtEntry.khatas.add(r.khata || '');
    dtEntry.amount_before += ab;

    const kk = `${r.district}|${r.tehsil}|${r.village}|${r.khata}`;
    let kEntry = khataMap.get(kk);
    if (!kEntry) {
      kEntry = {
        district: r.district,
        tehsil: r.tehsil,
        village: r.village,
        khata: r.khata,
        owners: new Set(),
        bills: 0,
        amount_before: 0,
        paid: 0,
        unpaid: 0,
      };
      khataMap.set(kk, kEntry);
    }
    kEntry.bills++;
    if (r.owner) kEntry.owners.add(r.owner);
    kEntry.amount_before += ab;
    if (r.payment_status === 'Paid') kEntry.paid++;
    if (r.payment_status === 'Unpaid') kEntry.unpaid++;
  }

  return {
    overall: {
      total_bills: rows.length,
      total_khatas: khataKeys.size,
      total_before,
      total_after,
      paid_count,
      paid_amount,
      unpaid_count,
      unpaid_amount,
      failed_count,
      unverified_count,
    },
    by_village: Array.from(villageMap.values())
      .map((v) => ({ ...v, khatas: v.khatas.size }))
      .sort((a, b) => a.village.localeCompare(b.village)),
    by_season: Array.from(seasonMap.values())
      .map((s) => ({ ...s, khatas: s.khatas.size }))
      .sort((a, b) => (b.year ?? 0) - (a.year ?? 0)),
    by_district_tehsil: Array.from(dtMap.values()).map((d) => ({
      ...d,
      khatas: d.khatas.size,
    })),
    by_khata: Array.from(khataMap.values())
      .slice(0, 500)
      .map((k) => ({
        district: k.district,
        tehsil: k.tehsil,
        village: k.village,
        khata: k.khata,
        owners: Array.from(k.owners).join(', '),
        bills: k.bills,
        amount_before: k.amount_before,
        paid: k.paid,
        unpaid: k.unpaid,
      })),
  };
}

export function matchPortalTableRows(params: {
  allBills: Bill[];
  isAdmin: boolean;
  district: string;
  tehsil: string;
  village: string;
  year: number;
  season: string;
  table: string[][];
  timestamp?: string;
}): {
  excel_paid: number;
  excel_unpaid: number;
  matched_paid: number;
  matched_unpaid: number;
  possible_paid: number;
  updatedBills: Bill[];
} {
  const { allBills, isAdmin, district, tehsil, village, year, season, table } = params;
  if (table.length < 2) {
    throw new Error('File has no data rows');
  }

  const headers = table[0].map((c) => norm(c).toLowerCase());
  const findCol = (...names: string[]) => {
    for (const n of names) {
      const idx = headers.findIndex((h) => h.includes(n));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const ik = findCol('khata no', 'khata');
  const io = findCol('occupier name', 'owner name', 'owner');
  const ist = findCol('status');
  if (ik === -1 || io === -1) {
    throw new Error("Columns 'Khata No' and 'Occupier Name' not found");
  }

  const portalMap = new Map<string, 'Paid' | 'Unpaid'>();
  let excelUnpaid = 0;
  let excelPaid = 0;

  for (const row of table.slice(1)) {
    if (row.length <= Math.max(ik, io) || !row[ik] || !row[io]) continue;
    const rawStatus =
      ist !== -1 && row.length > ist && row[ist] ? row[ist].trim().toUpperCase() : 'UNPAID';
    const key = `${norm(row[ik])}||${norm(row[io]).toLowerCase()}`;
    if (rawStatus === 'PAID') {
      portalMap.set(key, 'Paid');
      excelPaid++;
    } else if (rawStatus.includes('UNPAID')) {
      portalMap.set(key, 'Unpaid');
      excelUnpaid++;
    }
  }

  const scope = allBills.filter(
    (b) =>
      norm(b.district).toLowerCase() === norm(district).toLowerCase() &&
      norm(b.tehsil).toLowerCase() === norm(tehsil).toLowerCase() &&
      norm(b.village).toLowerCase() === norm(village).toLowerCase() &&
      Number(b.year) === Number(year) &&
      b.season.toLowerCase() === norm(season).toLowerCase()
  );

  if (scope.length === 0) {
    throw new Error('No saved bills found for selected District/Tehsil/Village/Year/Season');
  }

  const nowStr = params.timestamp || nowStamp();
  let matchedPaid = 0;
  let matchedUnpaid = 0;
  let possible = 0;
  const updatedBills: Bill[] = [];

  for (const r of scope) {
    if (r.payment_status === 'Paid' && !isAdmin) {
      matchedPaid++;
      continue;
    }
    const key = `${norm(r.khata)}||${norm(r.owner).toLowerCase()}`;
    const st = portalMap.get(key);
    if (st === 'Paid') {
      updatedBills.push({
        ...r,
        payment_status: 'Paid',
        verification_note: 'Matched PAID in portal Excel',
        verified_at: nowStr,
        updated_at: nowStr,
      });
      matchedPaid++;
    } else if (st === 'Unpaid') {
      updatedBills.push({
        ...r,
        payment_status: 'Unpaid',
        verification_note: 'Matched UNPAID in portal Excel',
        verified_at: nowStr,
        updated_at: nowStr,
      });
      matchedUnpaid++;
    } else {
      updatedBills.push({
        ...r,
        payment_status: 'Possible Paid',
        verification_note: 'Absent from portal Unpaid list (verify manually)',
        verified_at: nowStr,
        updated_at: nowStr,
      });
      possible++;
    }
  }

  return {
    excel_paid: excelPaid,
    excel_unpaid: excelUnpaid,
    matched_paid: matchedPaid,
    matched_unpaid: matchedUnpaid,
    possible_paid: possible,
    updatedBills,
  };
}
