import { useState, useEffect } from 'react';
import {
  Coins,
  TrendingUp,
  Users,
  Calendar,
  Search,
  Award,
  Loader2,
  AlertCircle,
  Download,
  Settings,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { formatIndianPhone } from '../utils/phone';

interface ReportSummary {
  financialYear: string;
  summary: {
    totalSchemesOpened: number;
    selfEnrollmentCount: number;
    salesExecutiveAssistedCount: number;
    totalCollectedINR: number;
    totalCollectedFormatted: string;
    totalGoldGramsAccumulated: number;
    uniquePatronsCount: number;
    totalPaymentReceipts: number;
    bonusLiabilityINR?: number;
    bonusCreditedINR?: number;
    cancelledSchemesCount?: number;
    cancellationRequestedCount?: number;
    completedAndMaturedCount?: number;
    principalRefundLiabilityINR?: number;
  };
  monthlyCollection: Array<{
    month: string;
    monthIndex: number;
    totalAmountINR: number;
    totalGoldWeightGm: number;
    receiptCount: number;
  }>;
  branchPerformance: Array<{
    branchId: string;
    branchName: string;
    branchCode: string;
    city: string;
    totalSchemes: number;
    selfEnrollmentSchemes: number;
    salesAssistedSchemes: number;
    totalCollectionINR: number;
    totalGoldWeightGm: number;
    totalReceipts: number;
  }>;
  salesExecutivePerformance: Array<{
    employeeId: string;
    name: string;
    employeeCode: string;
    schemesOpened: number;
    totalFirstInstallmentValue: number;
  }>;
  cashierPerformance: Array<{
    employeeId: string;
    name: string;
    employeeCode: string;
    receiptsCount: number;
    totalCollectionINR: number;
    totalGoldWeightGm: number;
  }>;
}

const API_BASE = 'http://localhost:3000/api';

function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function SchemeReports() {
  const { token, user } = useAuthStore();
  const [reportData, setReportData] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const { branches } = useSyncedBranches();
  const [activeTab, setActiveTab] = useState<
    'BRANCHES' | 'SALES' | 'CASHIER' | 'MONTHLY' | 'SCHEMES' | 'ATTEMPTS' | 'CONFIG'
  >('BRANCHES');

  // Schemes List Explorer
  const [schemesList, setSchemesList] = useState<any[]>([]);
  const [schemeSearch, setSchemeSearch] = useState('');
  const [schemeStatusFilter, setSchemeStatusFilter] = useState('');
  const [loadingSchemes, setLoadingSchemes] = useState(false);

  // Gateway Attempts Report
  const [attemptsList, setAttemptsList] = useState<any[]>([]);
  const [attemptStatusFilter, setAttemptStatusFilter] = useState('');
  const [loadingAttempts, setLoadingAttempts] = useState(false);

  // SIP Config
  const [sipConfig, setSipConfig] = useState<any | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState<string | null>(null);

  // Passbook Modal
  const [selectedSchemeStatement, setSelectedSchemeStatement] = useState<any | null>(null);
  const [loadingStatement, setLoadingStatement] = useState(false);

  useEffect(() => {
    fetchSipConfig();
  }, []);

  useEffect(() => {
    fetchReports();
  }, [selectedBranchId]);

  useEffect(() => {
    if (activeTab === 'SCHEMES') {
      fetchSchemesList();
    } else if (activeTab === 'ATTEMPTS') {
      fetchAttempts();
    }
  }, [activeTab, selectedBranchId, schemeSearch, schemeStatusFilter, attemptStatusFilter]);

  const fetchSipConfig = async () => {
    try {
      const res = await fetch(`${API_BASE}/schemes/config`);
      const json = await res.json();
      setSipConfig(json.data || null);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchReports = async () => {
    setLoading(true);
    try {
      const url = new URL(`${API_BASE}/staff/manager/reports`);
      if (selectedBranchId) {
        url.searchParams.append('branchId', selectedBranchId);
      }
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch scheme reports');
      const json = await res.json();
      setReportData(json.data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchSchemesList = async () => {
    setLoadingSchemes(true);
    try {
      const url = new URL(`${API_BASE}/schemes`);
      if (selectedBranchId) url.searchParams.append('branchId', selectedBranchId);
      if (schemeSearch) url.searchParams.append('search', schemeSearch);
      if (schemeStatusFilter) url.searchParams.append('status', schemeStatusFilter);

      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      setSchemesList(json.data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingSchemes(false);
    }
  };

  const fetchAttempts = async () => {
    setLoadingAttempts(true);
    try {
      const url = new URL(`${API_BASE}/scheme-payments/attempts`);
      if (attemptStatusFilter) url.searchParams.append('status', attemptStatusFilter);
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      setAttemptsList(json.data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingAttempts(false);
    }
  };

  const handleOpenStatement = async (schemeId: string) => {
    setLoadingStatement(true);
    try {
      const res = await fetch(`${API_BASE}/schemes/${schemeId}/statement`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      setSelectedSchemeStatement(json.data);
    } catch {
      alert('Failed to load passbook statement');
    } finally {
      setLoadingStatement(false);
    }
  };

  const handleDownloadStatementPdf = async (schemeId: string, schemeNumber: string) => {
    try {
      const res = await fetch(`${API_BASE}/schemes/${schemeId}/statement/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${schemeNumber}-Statement.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      alert('PDF download failed');
    }
  };

  const handleApproveCancellation = async (schemeId: string, schemeNumber: string) => {
    if (!confirm(`Approve cancellation for ${schemeNumber}? Customer will receive paid principal refund with 0% deductions (no gold or 80% benefit).`)) {
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/schemes/${schemeId}/cancel-approve`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reason: 'Approved by Admin via CMS' }),
      });
      if (!res.ok) throw new Error('Approval failed');
      await Promise.all([fetchSchemesList(), fetchReports()]);
    } catch {
      alert('Failed to approve cancellation');
    }
  };

  const handleSyncLifecycles = async () => {
    try {
      await fetch(`${API_BASE}/schemes/lifecycle/sync`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      await Promise.all([fetchReports(), activeTab === 'SCHEMES' ? fetchSchemesList() : Promise.resolve()]);
      alert('Scheme lifecycles synced (maturity, 1st-of-month bonus credits, and overdue 15th checks).');
    } catch {
      alert('Lifecycle sync failed');
    }
  };

  const handleSaveConfig = async () => {
    if (!sipConfig) return;
    setSavingConfig(true);
    setConfigMsg(null);
    try {
      const res = await fetch(`${API_BASE}/schemes/config`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          min_installment: Number(sipConfig.minInstallment),
          max_installment: Number(sipConfig.maxInstallment),
          installment_step: Number(sipConfig.installmentStep),
          maturity_bonus_percentage: Number(sipConfig.maturityBonusPercentage),
          terms_version: sipConfig.termsVersion,
          terms_text: sipConfig.termsText,
          cancellation_policy: sipConfig.cancellationPolicy,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Save failed');
      setSipConfig(json.data);
      setConfigMsg('Configuration updated! Existing enrolled accounts remain unchanged.');
    } catch (err: any) {
      alert(err.message || 'Failed to update configuration');
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-400 to-yellow-600 flex items-center justify-center text-black font-bold shadow-lg">
              <Coins className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-[20px] font-semibold text-white tracking-tight">
                Jewellery Scheme Management
              </h2>
              <p className="text-sm text-gray-400 mt-0.5">
                Sara Suvarna Samruddhi — Gold SIP • 10 Installments + 80% Showroom Benefit
              </p>
            </div>
          </div>
        </div>

        {/* Financial Year, Lifecycle Sync & Branch Filter */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleSyncLifecycles}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-600 hover:text-white transition text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Lifecycles</span>
          </button>

          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-xs font-semibold">
            <Calendar className="w-4 h-4" />
            <span>{reportData?.financialYear || 'Indian FY (1 Apr - 31 Mar)'}</span>
          </div>

          <select
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="bg-[#141414] border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500 outline-none"
          >
            <option value="">All Branches (Consolidated)</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} - {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl mb-8 flex items-start space-x-3 text-red-400">
          <AlertCircle className="w-5 h-5" />
          <p>{error}</p>
        </div>
      )}

      {loading && (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 text-yellow-500 animate-spin" />
        </div>
      )}

      {/* KPI Summary Cards */}
      {!loading && reportData && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-5">
            <div className="bg-[#141414] border border-white/5 rounded-2xl p-5 hover:border-yellow-500/30 transition shadow-lg">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-gray-400 tracking-wider uppercase">
                  Total Schemes Opened
                </span>
                <Award className="w-5 h-5 text-yellow-400" />
              </div>
              <p className="text-3xl font-black text-white mt-3">
                {reportData.summary.totalSchemesOpened}
              </p>
              <div className="flex items-center gap-2 mt-2 text-xs">
                <span className="text-emerald-400 font-semibold">
                  {reportData.summary.selfEnrollmentCount} Self Enrolled
                </span>
                <span className="text-gray-500">•</span>
                <span className="text-indigo-400 font-semibold">
                  {reportData.summary.salesExecutiveAssistedCount} Sales Assisted
                </span>
              </div>
            </div>

            <div className="bg-[#141414] border border-white/5 rounded-2xl p-5 hover:border-yellow-500/30 transition shadow-lg">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-gray-400 tracking-wider uppercase">
                  Total Scheme Collection
                </span>
                <TrendingUp className="w-5 h-5 text-emerald-400" />
              </div>
              <p className="text-3xl font-black text-white mt-3">
                ₹{(reportData.summary.totalCollectedINR / 100000).toFixed(2)} Lakhs
              </p>
              <p className="text-xs text-gray-400 mt-2">
                Across {reportData.summary.totalPaymentReceipts} verified payment receipts
              </p>
            </div>

            <div className="bg-[#141414] border border-white/5 rounded-2xl p-5 hover:border-yellow-500/30 transition shadow-lg">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-gray-400 tracking-wider uppercase">
                  Accumulated 22K Gold
                </span>
                <Coins className="w-5 h-5 text-yellow-400" />
              </div>
              <p className="text-3xl font-black text-yellow-400 mt-3">
                {reportData.summary.totalGoldGramsAccumulated.toFixed(3)} gm
              </p>
              <p className="text-xs text-gray-400 mt-2">
                Converted at prevailing 22K rate / 10 gm
              </p>
            </div>

            <div className="bg-[#141414] border border-white/5 rounded-2xl p-5 hover:border-yellow-500/30 transition shadow-lg">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-gray-400 tracking-wider uppercase">
                  Active Patrons
                </span>
                <Users className="w-5 h-5 text-indigo-400" />
              </div>
              <p className="text-3xl font-black text-white mt-3">
                {reportData.summary.uniquePatronsCount}
              </p>
              <p className="text-xs text-emerald-400 mt-2 font-medium">
                Multi-SIP Supported Accounts
              </p>
            </div>
          </div>

          {/* Secondary Liability & Cancellation Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
            <div className="bg-[#141414] border border-white/5 rounded-xl p-4">
              <span className="text-[11px] font-bold text-gray-400 uppercase">
                80% Benefit Liability / Credited
              </span>
              <p className="text-xl font-bold text-emerald-400 mt-1">
                ₹{(reportData.summary.bonusLiabilityINR || 0).toLocaleString('en-IN')}{' '}
                <span className="text-xs text-gray-400 font-normal">
                  (₹{(reportData.summary.bonusCreditedINR || 0).toLocaleString('en-IN')} credited)
                </span>
              </p>
            </div>

            <div className="bg-[#141414] border border-white/5 rounded-xl p-4">
              <span className="text-[11px] font-bold text-gray-400 uppercase">
                Completed &amp; Matured Schemes
              </span>
              <p className="text-xl font-bold text-white mt-1">
                {reportData.summary.completedAndMaturedCount || 0} Schemes
              </p>
            </div>

            <div className="bg-[#141414] border border-white/5 rounded-xl p-4">
              <span className="text-[11px] font-bold text-gray-400 uppercase">
                Cancellations &amp; Principal Refunds
              </span>
              <p className="text-xl font-bold text-amber-400 mt-1">
                {reportData.summary.cancelledSchemesCount || 0} Cancelled •{' '}
                {reportData.summary.cancellationRequestedCount || 0} Pending
                <span className="text-xs text-gray-400 font-normal block">
                  Principal Refund Liability: ₹
                  {(reportData.summary.principalRefundLiabilityINR || 0).toLocaleString('en-IN')}
                </span>
              </p>
            </div>
          </div>
        </>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-white/10 mb-6 gap-2">
        {[
          { key: 'BRANCHES', label: 'Branch Performance' },
          { key: 'SALES', label: 'Sales Attribution' },
          { key: 'CASHIER', label: 'Collections (POS & Online)' },
          { key: 'MONTHLY', label: 'Monthly FY Totals' },
          { key: 'SCHEMES', label: 'Scheme Account Explorer' },
          { key: 'ATTEMPTS', label: 'Gateway Attempts' },
          { key: 'CONFIG', label: 'SIP Configuration' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key as any)}
            className={`px-4 py-3 text-sm font-semibold border-b-2 transition -mb-px ${activeTab === t.key
              ? 'border-yellow-400 text-yellow-400 bg-yellow-500/5'
              : 'border-transparent text-gray-400 hover:text-white'
              }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Branch Performance */}
      {activeTab === 'BRANCHES' && reportData && (
        <div className="bg-[#141414] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-5 border-b border-white/5 flex items-center justify-between">
            <h3 className="text-lg font-bold text-white">Branch-Wise Breakdown</h3>
            <span className="text-xs text-gray-400">Indian Financial Year Performance</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/5 text-gray-400 bg-[#171717] uppercase text-xs tracking-wider">
                  <th className="py-3.5 px-6">Branch Code &amp; Name</th>
                  <th className="py-3.5 px-4 text-center">Total Schemes</th>
                  <th className="py-3.5 px-4 text-center">Self Enrolled</th>
                  <th className="py-3.5 px-4 text-center">Sales Assisted</th>
                  <th className="py-3.5 px-6 text-right">Total Collection (INR)</th>
                  <th className="py-3.5 px-6 text-right">Gold Credited</th>
                  <th className="py-3.5 px-4 text-center">Receipts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-gray-200">
                {reportData.branchPerformance.map((b) => (
                  <tr key={b.branchId} className="hover:bg-white/[0.02] transition">
                    <td className="py-4 px-6 font-medium">
                      <div className="text-white font-bold">{b.branchName}</div>
                      <div className="text-xs text-gray-400">
                        Code: {b.branchCode} • {b.city}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-center font-bold text-white">{b.totalSchemes}</td>
                    <td className="py-4 px-4 text-center">
                      <span className="px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-400 text-xs font-bold">
                        {b.selfEnrollmentSchemes}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-center">
                      <span className="px-2.5 py-1 rounded-md bg-indigo-500/10 text-indigo-400 text-xs font-bold">
                        {b.salesAssistedSchemes}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right font-extrabold text-white">
                      ₹{b.totalCollectionINR.toLocaleString('en-IN')}
                    </td>
                    <td className="py-4 px-6 text-right font-bold text-yellow-400">
                      {b.totalGoldWeightGm.toFixed(3)} gm
                    </td>
                    <td className="py-4 px-4 text-center text-gray-400">{b.totalReceipts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Sales Executive Performance */}
      {activeTab === 'SALES' && reportData && (
        <div className="bg-[#141414] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-5 border-b border-white/5">
            <h3 className="text-lg font-bold text-white">Sales Executive Scheme Opening Attribution</h3>
            <p className="text-xs text-gray-400 mt-1">
              Tracks who opened each scheme. Self Enrollment accounts are strictly credited to Online / Self Enrolled.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/5 text-gray-400 bg-[#171717] uppercase text-xs tracking-wider">
                  <th className="py-3.5 px-6">Sales Executive</th>
                  <th className="py-3.5 px-6">Employee Code</th>
                  <th className="py-3.5 px-6 text-center">Schemes Opened</th>
                  <th className="py-3.5 px-6 text-right">Initial EMI Pipeline (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-gray-200">
                {reportData.salesExecutivePerformance.map((se) => (
                  <tr key={se.employeeId} className="hover:bg-white/[0.02] transition">
                    <td className="py-4 px-6 font-bold text-white flex items-center gap-2">
                      {se.employeeId === 'self-enrollment' ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-xs">
                          App Direct
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-400 text-xs">
                          Floor Staff
                        </span>
                      )}
                      {se.name}
                    </td>
                    <td className="py-4 px-6 font-mono text-yellow-400 text-xs">{se.employeeCode}</td>
                    <td className="py-4 px-6 text-center font-extrabold text-white">{se.schemesOpened}</td>
                    <td className="py-4 px-6 text-right font-bold text-emerald-400">
                      ₹{se.totalFirstInstallmentValue.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Cashier + Online Collection Performance */}
      {activeTab === 'CASHIER' && reportData && (
        <div className="bg-[#141414] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-5 border-b border-white/5">
            <h3 className="text-lg font-bold text-white">Collection Channel &amp; Cashier Performance</h3>
            <p className="text-xs text-gray-400 mt-1">
              Includes both Online Customer App (Razorpay) payments and Counter Cashier receipts.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/5 text-gray-400 bg-[#171717] uppercase text-xs tracking-wider">
                  <th className="py-3.5 px-6">Collector / Cashier</th>
                  <th className="py-3.5 px-6">Code</th>
                  <th className="py-3.5 px-6 text-center">Receipts</th>
                  <th className="py-3.5 px-6 text-right">Total Collection (INR)</th>
                  <th className="py-3.5 px-6 text-right">Gold Weight Credited</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-gray-200">
                {reportData.cashierPerformance.map((c) => (
                  <tr key={c.employeeId} className="hover:bg-white/[0.02] transition">
                    <td className="py-4 px-6 font-bold text-white">{c.name}</td>
                    <td className="py-4 px-6 font-mono text-yellow-400 text-xs">{c.employeeCode}</td>
                    <td className="py-4 px-6 text-center font-extrabold text-white">{c.receiptsCount}</td>
                    <td className="py-4 px-6 text-right font-extrabold text-white">
                      ₹{c.totalCollectionINR.toLocaleString('en-IN')}
                    </td>
                    <td className="py-4 px-6 text-right font-bold text-yellow-400">
                      {c.totalGoldWeightGm.toFixed(3)} gm
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: Monthly Indian Financial Year Collection */}
      {activeTab === 'MONTHLY' && reportData && (
        <div className="bg-[#141414] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-5 border-b border-white/5 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-white">Monthly Indian FY Collection (1 Apr - 31 Mar)</h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Financial Year collection timeline across all 12 fiscal months.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/5 text-gray-400 bg-[#171717] uppercase text-xs tracking-wider">
                  <th className="py-3.5 px-6">Fiscal Month</th>
                  <th className="py-3.5 px-6 text-center">Receipt Count</th>
                  <th className="py-3.5 px-6 text-right">Collection Amount (INR)</th>
                  <th className="py-3.5 px-6 text-right">Gold Credited</th>
                  <th className="py-3.5 px-6">Relative Scale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-gray-200">
                {reportData.monthlyCollection.map((m) => {
                  const maxAmount = Math.max(...reportData.monthlyCollection.map((x) => x.totalAmountINR), 1);
                  const pct = Math.round((m.totalAmountINR / maxAmount) * 100);

                  return (
                    <tr key={m.month} className="hover:bg-white/[0.02] transition">
                      <td className="py-4 px-6 font-bold text-white">
                        {m.monthIndex}. {m.month}
                      </td>
                      <td className="py-4 px-6 text-center text-gray-300">{m.receiptCount}</td>
                      <td className="py-4 px-6 text-right font-extrabold text-white">
                        ₹{m.totalAmountINR.toLocaleString('en-IN')}
                      </td>
                      <td className="py-4 px-6 text-right font-bold text-yellow-400">
                        {m.totalGoldWeightGm.toFixed(3)} gm
                      </td>
                      <td className="py-4 px-6">
                        <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-gradient-to-r from-yellow-500 to-yellow-400 h-full rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: Scheme Account Explorer */}
      {activeTab === 'SCHEMES' && (
        <div className="bg-[#141414] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-5 border-b border-white/5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <h3 className="text-lg font-bold text-white">Enrolled Scheme Accounts</h3>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={schemeStatusFilter}
                onChange={(e) => setSchemeStatusFilter(e.target.value)}
                className="bg-[#0a0a0a] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
              >
                <option value="">All Statuses</option>
                <option value="PAYMENT_PENDING">Payment Pending</option>
                <option value="ACTIVE">Active</option>
                <option value="COMPLETED">Completed</option>
                <option value="MATURED">Matured</option>
                <option value="CANCELLATION_REQUESTED">Cancellation Requested</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              <div className="relative w-64">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Search phone, name or SSS-..."
                  value={schemeSearch}
                  onChange={(e) => setSchemeSearch(e.target.value)}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl pl-10 pr-4 py-2 text-xs text-white focus:border-yellow-500 outline-none"
                />
              </div>

              <button
                onClick={() =>
                  exportToCsv(
                    'sara-gold-sip-schemes.csv',
                    ['Scheme Number', 'Status', 'Customer', 'Phone', 'Branch', 'Monthly EMI', 'Paid Count', 'Paid INR', 'Gold (gm)'],
                    schemesList.map((s) => [
                      s.schemeNumber,
                      s.status,
                      s.customer?.name || '',
                      formatIndianPhone(s.customer?.phone),
                      s.branch?.name || '',
                      s.monthlyInstallment,
                      `${s.totalInstallmentsPaid}/10`,
                      s.totalAmountPaid,
                      s.totalGoldWeightGm,
                    ]),
                  )
                }
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white transition text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                CSV Export
              </button>
            </div>
          </div>

          {loadingSchemes ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 text-yellow-400 animate-spin" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/5 text-gray-400 bg-[#171717] uppercase text-xs tracking-wider">
                    <th className="py-3.5 px-4">Scheme Number</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Customer</th>
                    <th className="py-3.5 px-4">Branch</th>
                    <th className="py-3.5 px-4 text-right">Monthly EMI</th>
                    <th className="py-3.5 px-4 text-center">Progress</th>
                    <th className="py-3.5 px-4 text-right">Gold Credited</th>
                    <th className="py-3.5 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-gray-200">
                  {schemesList.map((s) => (
                    <tr key={s.id} className="hover:bg-white/[0.02] transition">
                      <td className="py-4 px-4 font-mono font-bold text-yellow-400">{s.schemeNumber}</td>
                      <td className="py-4 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${s.status === 'ACTIVE'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : s.status === 'MATURED' || s.status === 'COMPLETED'
                              ? 'bg-indigo-500/15 text-indigo-300'
                              : s.status === 'CANCELLED' || s.status === 'CANCELLATION_REQUESTED'
                                ? 'bg-red-500/15 text-red-400'
                                : 'bg-amber-500/15 text-amber-400'
                            }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <div className="font-bold text-white">{s.customer?.name}</div>
                        <div className="text-xs text-gray-400">{formatIndianPhone(s.customer?.phone)}</div>
                      </td>
                      <td className="py-4 px-4 text-xs font-medium text-gray-300">{s.branch?.name}</td>
                      <td className="py-4 px-4 text-right font-bold text-white">
                        ₹{s.monthlyInstallment.toLocaleString('en-IN')}
                      </td>
                      <td className="py-4 px-4 text-center">
                        <span className="px-2.5 py-1 rounded-md bg-yellow-500/10 text-yellow-400 text-xs font-bold">
                          {s.totalInstallmentsPaid} / 10 Paid
                        </span>
                      </td>
                      <td className="py-4 px-4 text-right font-bold text-yellow-400">
                        {s.totalGoldWeightGm.toFixed(3)} gm
                      </td>
                      <td className="py-4 px-4 text-center space-x-2">
                        <button
                          onClick={() => handleOpenStatement(s.id)}
                          disabled={loadingStatement}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600 hover:text-white transition text-xs font-bold disabled:opacity-50"
                        >
                          Passbook
                        </button>
                        {s.status === 'CANCELLATION_REQUESTED' && (
                          <button
                            onClick={() => handleApproveCancellation(s.id, s.schemeNumber)}
                            className="px-3 py-1.5 rounded-lg bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white transition text-xs font-bold"
                          >
                            Approve Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: Gateway Attempts Report */}
      {activeTab === 'ATTEMPTS' && (
        <div className="bg-[#141414] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-5 border-b border-white/5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white">Payment Gateway Attempts (Razorpay)</h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Audit log of all Successful, Failed, Pending, and Refunded online installment attempts.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <select
                value={attemptStatusFilter}
                onChange={(e) => setAttemptStatusFilter(e.target.value)}
                className="bg-[#0a0a0a] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
              >
                <option value="">All Attempt Statuses</option>
                <option value="FAILED">Failed</option>
                <option value="PENDING">Pending</option>
                <option value="SUCCESSFUL">Successful</option>
                <option value="REFUNDED">Refunded</option>
              </select>
              <button
                onClick={() =>
                  exportToCsv(
                    'sara-gold-sip-attempts.csv',
                    ['Scheme', 'Customer', 'Inst #', 'Amount', 'Status', 'Order ID', 'Payment ID', 'Reason', 'Date'],
                    attemptsList.map((a) => [
                      a.schemeNumber,
                      a.customerName,
                      a.installmentNumber,
                      a.amount,
                      a.status,
                      a.gatewayOrderId,
                      a.gatewayPaymentId || '',
                      a.failureReason || '',
                      a.createdAt,
                    ]),
                  )
                }
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white transition text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                CSV Export
              </button>
            </div>
          </div>

          {loadingAttempts ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 text-yellow-400 animate-spin" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/5 text-gray-400 bg-[#171717] uppercase text-xs tracking-wider">
                    <th className="py-3 px-4">Scheme</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4 text-center">Inst #</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Order / Payment ID</th>
                    <th className="py-3 px-4">Failure Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-gray-200">
                  {attemptsList.map((a) => (
                    <tr key={a.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 font-mono text-yellow-400 text-xs">{a.schemeNumber}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-white text-xs">{a.customerName}</div>
                        <div className="text-[11px] text-gray-400">{formatIndianPhone(a.customerPhone)}</div>
                      </td>
                      <td className="py-3 px-4 text-center font-bold">#{a.installmentNumber}</td>
                      <td className="py-3 px-4 text-right font-bold">₹{a.amount.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${a.status === 'SUCCESSFUL'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : a.status === 'FAILED'
                              ? 'bg-red-500/20 text-red-400'
                              : 'bg-amber-500/20 text-amber-400'
                            }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-gray-300">
                        <div>{a.gatewayOrderId}</div>
                        {a.gatewayPaymentId && <div className="text-gray-500">{a.gatewayPaymentId}</div>}
                      </td>
                      <td className="py-3 px-4 text-xs text-red-300">{a.failureReason || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: SIP Configuration */}
      {activeTab === 'CONFIG' && sipConfig && (
        <div className="bg-[#141414] border border-white/5 rounded-2xl p-6 shadow-xl space-y-5">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-yellow-400" />
            <h3 className="text-lg font-bold text-white">Sara Suvarna Samruddhi — Gold SIP Rules</h3>
          </div>
          <p className="text-xs text-gray-400">
            Configure allowed monthly SIP amounts and terms for new enrollments. Changes never alter already enrolled accounts.
          </p>

          {configMsg && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              <span>{configMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="text-xs text-gray-400 block mb-1">Minimum EMI (INR)</label>
              <input
                type="number"
                value={sipConfig.minInstallment}
                onChange={(e) => setSipConfig({ ...sipConfig, minInstallment: e.target.value })}
                className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Maximum EMI (INR)</label>
              <input
                type="number"
                value={sipConfig.maxInstallment}
                onChange={(e) => setSipConfig({ ...sipConfig, maxInstallment: e.target.value })}
                className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Step Multiple (INR)</label>
              <input
                type="number"
                value={sipConfig.installmentStep}
                onChange={(e) => setSipConfig({ ...sipConfig, installmentStep: e.target.value })}
                className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Terms Version</label>
              <input
                type="text"
                value={sipConfig.termsVersion || ''}
                onChange={(e) => setSipConfig({ ...sipConfig, termsVersion: e.target.value })}
                className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-gray-400 block mb-1">Scheme Terms Text</label>
            <textarea
              rows={3}
              value={sipConfig.termsText || ''}
              onChange={(e) => setSipConfig({ ...sipConfig, termsText: e.target.value })}
              className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="text-xs text-gray-400 block mb-1">Cancellation Policy Text</label>
            <textarea
              rows={3}
              value={sipConfig.cancellationPolicy || ''}
              onChange={(e) => setSipConfig({ ...sipConfig, cancellationPolicy: e.target.value })}
              className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
            />
          </div>

          {user?.role === 'SUPER_ADMIN' ? (
            <button
              onClick={handleSaveConfig}
              disabled={savingConfig}
              className="px-6 py-2.5 rounded-xl bg-yellow-500 text-black font-bold text-sm hover:bg-yellow-400 transition disabled:opacity-50"
            >
              {savingConfig ? 'Saving...' : 'Save Gold SIP Configuration'}
            </button>
          ) : (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 font-semibold">
              Read-only view: Only Super Admin can update Gold SIP Bonus & Rule Configuration.
            </div>
          )}
        </div>
      )}

      {/* Passbook Statement Modal */}
      {selectedSchemeStatement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#141414] border border-white/10 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center p-6 border-b border-white/5 bg-[#1a1a1a]">
              <div>
                <h3 className="text-xl font-bold text-white">
                  Scheme Statement: {selectedSchemeStatement.scheme.schemeNumber}
                </h3>
                <p className="text-xs text-gray-400 mt-1">
                  Customer: {selectedSchemeStatement.customer.name} ({formatIndianPhone(selectedSchemeStatement.customer.phone)}) •{' '}
                  {selectedSchemeStatement.scheme.branch.name} • Status: {selectedSchemeStatement.scheme.status}
                </p>
              </div>
              <button
                onClick={() => setSelectedSchemeStatement(null)}
                className="text-gray-400 hover:text-white transition text-2xl"
              >
                &times;
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Highlights */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-[#0a0a0a] p-4 rounded-xl border border-white/5">
                <div>
                  <span className="text-xs text-gray-400">Total Gold Accumulated</span>
                  <p className="text-lg font-bold text-yellow-400">
                    {selectedSchemeStatement.passbook.totalGoldAccumulatedGm.toFixed(3)} gm
                  </p>
                </div>
                <div>
                  <span className="text-xs text-gray-400">Current 22K Value</span>
                  <p className="text-lg font-bold text-white">
                    ₹{selectedSchemeStatement.passbook.currentGoldMarketValueINR.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-gray-400">80% Maturity Bonus</span>
                  <p className="text-lg font-bold text-emerald-400">
                    +₹{selectedSchemeStatement.passbook.additionalMaturityBenefit80PctINR.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-gray-400">Total Scheme Benefit</span>
                  <p className="text-lg font-bold text-yellow-400">
                    ₹{selectedSchemeStatement.passbook.totalEstimatedMaturityValueINR.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              {/* 10 Installments Table */}
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-gray-400 bg-[#171717] uppercase">
                    <th className="py-2.5 px-3">Inst #</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3">Paid Date</th>
                    <th className="py-2.5 px-3 text-right">22K Rate (/10g)</th>
                    <th className="py-2.5 px-3 text-right">Gold Credited</th>
                    <th className="py-2.5 px-3">Receipt #</th>
                    <th className="py-2.5 px-3">Collector</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-gray-200">
                  {selectedSchemeStatement.passbook.installments.map((inst: any) => (
                    <tr key={inst.installmentNumber} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-3 font-bold">#{inst.installmentNumber}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${inst.status === 'PAID'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-red-500/20 text-red-400'
                            }`}
                        >
                          {inst.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-bold">₹{inst.amount.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-3 text-gray-400">
                        {inst.paidAt ? new Date(inst.paidAt).toLocaleDateString('en-IN') : '-'}
                      </td>
                      <td className="py-3 px-3 text-right text-gray-300">
                        {inst.goldRatePer10Gm
                          ? `₹${Math.round(inst.goldRatePer10Gm).toLocaleString('en-IN')}/10g`
                          : '-'}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-yellow-400">
                        {inst.goldWeightGm > 0 ? `+${inst.goldWeightGm.toFixed(3)} gm` : '-'}
                      </td>
                      <td className="py-3 px-3 font-mono text-gray-300">{inst.receiptNumber || '-'}</td>
                      <td className="py-3 px-3 text-gray-400">{inst.cashierName || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-2 border-t border-white/5 bg-[#171717] flex justify-between items-center">
              <button
                onClick={() =>
                  handleDownloadStatementPdf(
                    selectedSchemeStatement.scheme.id,
                    selectedSchemeStatement.scheme.schemeNumber,
                  )
                }
                className="flex items-center gap-2 px-4 py-2 bg-yellow-500 text-black font-bold rounded-lg hover:bg-yellow-400 transition text-sm"
              >
                <Download className="w-4 h-4" />
                Download Complete Statement (PDF)
              </button>
              <button
                onClick={() => setSelectedSchemeStatement(null)}
                className="px-5 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition text-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
