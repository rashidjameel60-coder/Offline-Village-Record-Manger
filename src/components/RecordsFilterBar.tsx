import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { BillsFacets } from '../types';
import type { LangCode } from '../lib/i18n';

interface RecordsFilterBarProps {
  lang: LangCode;
  t: Record<string, string>;
  facets: BillsFacets;
  fQuery: string;
  setFQuery: (v: string) => void;
  fDistricts: string[];
  setFDistricts: (v: string[]) => void;
  fTehsils: string[];
  setFTehsils: (v: string[]) => void;
  fVillages: string[];
  setFVillages: (v: string[]) => void;
  fYears: string[];
  setFYears: (v: string[]) => void;
  fSeasons: string[];
  setFSeasons: (v: string[]) => void;
  fStatuses: string[];
  setFStatuses: (v: string[]) => void;
  fKhata: string;
  setFKhata: (v: string) => void;
  fOwner: string;
  setFOwner: (v: string) => void;
  fFather: string;
  setFFather: (v: string) => void;
  fPsid: string;
  setFPsid: (v: string) => void;
  canEdit: boolean;
  selectedCount: number;
  onRefresh: () => void;
  onClear: () => void;
  onAddRecord: () => void;
  onExportExcel: () => void;
  onExportPdf: () => void;
  onPrint: () => void;
  onBulkPaid: () => void;
  onBulkUnpaid: () => void;
  onDeleteSelected: () => void;
}

export function RecordsFilterBar({
  lang,
  t,
  facets,
  fQuery,
  setFQuery,
  fDistricts,
  setFDistricts,
  fTehsils,
  setFTehsils,
  fVillages,
  setFVillages,
  fYears,
  setFYears,
  fSeasons,
  setFSeasons,
  fStatuses,
  setFStatuses,
  fKhata,
  setFKhata,
  fOwner,
  setFOwner,
  fFather,
  setFFather,
  fPsid,
  setFPsid,
  canEdit,
  selectedCount,
  onRefresh,
  onClear,
  onAddRecord,
  onExportExcel,
  onExportPdf,
  onPrint,
  onBulkPaid,
  onBulkUnpaid,
  onDeleteSelected,
}: RecordsFilterBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const hasAnyFilter =
    Boolean(fQuery || fKhata || fOwner || fFather || fPsid) ||
    fDistricts.length > 0 ||
    fTehsils.length > 0 ||
    fVillages.length > 0 ||
    fYears.length > 0 ||
    fSeasons.length > 0 ||
    fStatuses.length > 0;

  return (
    <div className="no-print rounded-lg border border-slate-200 bg-white p-4 lg:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-slate-900">
          {t.search_filters}
        </h2>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:text-emerald-950"
        >
          {showAdvanced ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              {t.hide_filters}
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              {t.more_filters}
            </>
          )}
        </button>
      </div>

      {/* Unified instant search + single-click dropdowns */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <label htmlFor="quick-search-input" className="sr-only">
            {t.quick_search_placeholder}
          </label>
          <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="quick-search-input"
            type="text"
            value={fQuery}
            onChange={(e) => setFQuery(e.target.value)}
            placeholder={t.quick_search_placeholder}
            className="w-full rounded-md border border-slate-300 bg-white py-2 ps-9 pe-8 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-1 focus:ring-emerald-800"
          />
          {fQuery && (
            <button
              type="button"
              onClick={() => setFQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 end-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-village" className="sr-only">
            {t.col_village}
          </label>
          <select
            id="filter-village"
            aria-label={t.col_village}
            value={fVillages[0] || ''}
            onChange={(e) => setFVillages(e.target.value ? [e.target.value] : [])}
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800"
          >
            <option value="">{t.col_village}: {t.all_option}</option>
            {facets.villages.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-year" className="sr-only">
            {t.col_year}
          </label>
          <select
            id="filter-year"
            aria-label={t.col_year}
            value={fYears[0] || ''}
            onChange={(e) => setFYears(e.target.value ? [e.target.value] : [])}
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800"
          >
            <option value="">{t.col_year}: {t.all_option}</option>
            {facets.years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-season" className="sr-only">
            {t.col_season}
          </label>
          <select
            id="filter-season"
            aria-label={t.col_season}
            value={fSeasons[0] || ''}
            onChange={(e) => setFSeasons(e.target.value ? [e.target.value] : [])}
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800"
          >
            <option value="">{t.col_season}: {t.all_option}</option>
            <option value="Kharif">Kharif</option>
            <option value="Rabi">Rabi</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-status" className="sr-only">
            {t.col_status}
          </label>
          <select
            id="filter-status"
            aria-label={t.col_status}
            value={fStatuses[0] || ''}
            onChange={(e) => setFStatuses(e.target.value ? [e.target.value] : [])}
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800"
          >
            <option value="">{t.col_status}: {t.all_option}</option>
            <option value="Paid">Paid</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Unverified">Unverified</option>
            <option value="Possible Paid">Possible Paid</option>
            <option value="Verification Failed">Verification Failed</option>
          </select>
        </div>
      </div>

      {/* Collapsible exact field filters */}
      {showAdvanced && (
        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t.col_district}
            </label>
            <select
              value={fDistricts[0] || ''}
              onChange={(e) => setFDistricts(e.target.value ? [e.target.value] : [])}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="">{t.all_option}</option>
              {facets.districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t.col_tehsil}
            </label>
            <select
              value={fTehsils[0] || ''}
              onChange={(e) => setFTehsils(e.target.value ? [e.target.value] : [])}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="">{t.all_option}</option>
              {facets.tehsils.map((th) => (
                <option key={th} value={th}>
                  {th}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t.col_khata}
            </label>
            <input
              value={fKhata}
              onChange={(e) => setFKhata(e.target.value)}
              placeholder={lang === 'ur' ? 'مثال: 12' : 'e.g. 12'}
              className="font-mono-num w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t.col_owner}
            </label>
            <input
              value={fOwner}
              onChange={(e) => setFOwner(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t.col_father}
            </label>
            <input
              value={fFather}
              onChange={(e) => setFFather(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t.col_psid}
            </label>
            <input
              value={fPsid}
              onChange={(e) => setFPsid(e.target.value)}
              className="font-mono-num w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        </div>
      )}

      {/* Action toolbar */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        {canEdit && (
          <button
            type="button"
            onClick={onAddRecord}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#166534]"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.add_record}
          </button>
        )}
        <button
          type="button"
          onClick={onExportExcel}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          {t.export_excel}
        </button>
        <button
          type="button"
          onClick={onExportPdf}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <FileText className="h-3.5 w-3.5" />
          {t.export_pdf}
        </button>
        <button
          type="button"
          onClick={onPrint}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-3.5 w-3.5" />
          {t.print_view}
        </button>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t.apply_filters}
        </button>
        {hasAnyFilter && (
          <button
            type="button"
            onClick={onClear}
            className="whitespace-nowrap rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            {t.clear_filters}
          </button>
        )}

        {canEdit && selectedCount > 0 && (
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBulkPaid}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t.mark_paid_selected} ({selectedCount})
            </button>
            <button
              type="button"
              onClick={onBulkUnpaid}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              <XCircle className="h-3.5 w-3.5" />
              {t.mark_unpaid_selected} ({selectedCount})
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-red-700 px-3 py-2 text-xs font-medium text-white hover:bg-red-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t.delete_selected} ({selectedCount})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
