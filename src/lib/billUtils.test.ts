import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFacets,
  computeReportsFromBills,
  filterBillsLocal,
  makeLocationId,
  matchPortalTableRows,
  sanitizePsid,
  sortBillsList,
} from './billUtils';
import type { Bill } from '../types';

function makeBill(overrides: Partial<Bill>): Bill {
  return {
    id: overrides.psid || '40291000010000001',
    district: 'Sahiwal',
    tehsil: 'Sahiwal',
    village: '130/9L',
    year: 2026,
    season: 'Kharif',
    khata: '10',
    owner: 'Muhammad Akram',
    father: 'Allah Ditta',
    psid: '40291000010000001',
    issue_date: '01/10/2026',
    due_date: '30/11/2026',
    amount_before: 1000,
    amount_after: 1100,
    area: '8 Kanal',
    bill_number: '1001',
    payment_status: 'Unverified',
    payment_date: '',
    payment_method: '',
    verification_note: '',
    verified_at: '',
    source_pdf: '',
    source_page: null,
    createdBy: 'local-admin',
    imported_at: '2026-10-01 10:00:00',
    updated_at: '2026-10-01 10:00:00',
    ...overrides,
  };
}

test('sortBillsList orders by village, year desc, numeric khata asc', () => {
  const bills = [
    makeBill({ id: '3', psid: '3', village: '130/9L', year: 2025, khata: '20' }),
    makeBill({ id: '1', psid: '1', village: '130/9L', year: 2026, khata: '12' }),
    makeBill({ id: '2', psid: '2', village: '130/9L', year: 2026, khata: '3' }),
  ];
  const sorted = sortBillsList(bills);
  assert.deepEqual(
    sorted.map((b) => b.psid),
    ['2', '1', '3']
  );
});

test('filterBillsLocal supports unified search query and multi-field filters', () => {
  const bills = [
    makeBill({ psid: '111', owner: 'Ghulam Farid', khata: '18', village: '130/9L', payment_status: 'Paid' }),
    makeBill({ psid: '222', owner: 'Tariq Mehmood', khata: '7', village: '45/12L', payment_status: 'Unpaid' }),
  ];

  const byQuery = filterBillsLocal(bills, {
    query: 'farid',
    districts: [],
    tehsils: [],
    villages: [],
    years: [],
    seasons: [],
    statuses: [],
    khata: '',
    owner: '',
    father: '',
    psid: '',
  });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].psid, '111');

  const byStatus = filterBillsLocal(bills, {
    query: '',
    districts: [],
    tehsils: [],
    villages: [],
    years: [],
    seasons: [],
    statuses: ['Unpaid'],
    khata: '',
    owner: '',
    father: '',
    psid: '',
  });
  assert.equal(byStatus.length, 1);
  assert.equal(byStatus[0].psid, '222');
});

test('computeFacets and computeReportsFromBills aggregate counts and amounts accurately', () => {
  const bills = [
    makeBill({ psid: '1', khata: '1', amount_before: 1200, payment_status: 'Paid' }),
    makeBill({ psid: '2', khata: '2', amount_before: 800, payment_status: 'Unpaid' }),
    makeBill({ psid: '3', khata: '2', amount_before: 500, payment_status: 'Verification Failed' }),
  ];

  const facets = computeFacets(bills);
  assert.deepEqual(facets.villages, ['130/9L']);
  assert.deepEqual(facets.years, ['2026']);

  const rep = computeReportsFromBills(bills);
  assert.equal(rep.overall.total_bills, 3);
  assert.equal(rep.overall.total_khatas, 2);
  assert.equal(rep.overall.total_before, 2500);
  assert.equal(rep.overall.paid_count, 1);
  assert.equal(rep.overall.paid_amount, 1200);
  assert.equal(rep.overall.unpaid_count, 1);
  assert.equal(rep.overall.unpaid_amount, 800);
  assert.equal(rep.overall.failed_count, 1);
});

test('matchPortalTableRows reconciles Paid, Unpaid, and Possible Paid records', () => {
  const bills = [
    makeBill({ psid: '101', khata: '12', owner: 'Muhammad Akram', payment_status: 'Unverified' }),
    makeBill({ psid: '102', khata: '18', owner: 'Ghulam Farid', payment_status: 'Unverified' }),
    makeBill({ psid: '103', khata: '25', owner: 'Aslam Khan', payment_status: 'Unverified' }),
  ];

  const table = [
    ['Khata No', 'Occupier Name', 'Status'],
    ['12', 'Muhammad Akram', 'PAID'],
    ['18', 'Ghulam Farid', 'UNPAID'],
  ];

  const res = matchPortalTableRows({
    allBills: bills,
    isAdmin: true,
    district: 'Sahiwal',
    tehsil: 'Sahiwal',
    village: '130/9L',
    year: 2026,
    season: 'Kharif',
    table,
    timestamp: '2026-10-20 12:00:00',
  });

  assert.equal(res.excel_paid, 1);
  assert.equal(res.excel_unpaid, 1);
  assert.equal(res.matched_paid, 1);
  assert.equal(res.matched_unpaid, 1);
  assert.equal(res.possible_paid, 1);
  assert.equal(res.updatedBills.find((b) => b.psid === '101')?.payment_status, 'Paid');
  assert.equal(res.updatedBills.find((b) => b.psid === '102')?.payment_status, 'Unpaid');
  assert.equal(res.updatedBills.find((b) => b.psid === '103')?.payment_status, 'Possible Paid');
});

test('sanitizePsid and makeLocationId produce deterministic clean identifiers', () => {
  assert.equal(sanitizePsid(' 4029-1000 001! '), '4029-1000001');
  const id1 = makeLocationId('Sahiwal', 'Sahiwal', '130/9L');
  const id2 = makeLocationId('sahiwal ', ' SAHIWAL', '130/9l');
  assert.equal(id1, id2);
});
