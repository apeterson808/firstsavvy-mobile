import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown, ChevronRight, Info } from 'lucide-react';
import * as Icons from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip as ChartTooltip, ResponsiveContainer, Sector } from 'recharts';
import { startOfMonth, format } from 'date-fns';
import { useProfile } from '@/contexts/ProfileContext';
import { useAuth } from '@/contexts/AuthContext';
import { getHouseholdChartOfAccounts } from '@/api/chartOfAccounts';
import { getUserProfile, updateUserProfile } from '@/api/userSettings';
import { childProfilesAPI } from '@/api/childProfiles';
import { useHouseholdPeople } from '@/hooks/useHouseholdPeople';
import { supabase } from '@/api/supabaseClient';
import { firstsavvy } from '@/api/firstsavvyClient';
import NetWorthChart from '@/components/networth/NetWorthChart';
import { getAccountOwnershipSplit, isCommunityPropertyState } from '@/utils/communityPropertyRules';

const TYPE_LABELS = {
  bank_account: 'Bank Accounts',
  cash: 'Cash',
  investments: 'Investments',
  fixed_assets: 'Fixed Assets',
  real_estate: 'Real Estate',
  vehicles: 'Vehicles',
  credit_card: 'Credit Cards',
  loans: 'Loans',
  mortgage: 'Mortgage',
  other: 'Other',
};

function getTypeLabel(typeKey) {
  return TYPE_LABELS[typeKey] || typeKey.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

function LegalBasisTag({ basis }) {
  if (!basis || basis === 'Household total' || basis === 'Joint account' || basis === 'Individual account') return null;
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-600 ml-1 flex-shrink-0">
      {basis}
    </span>
  );
}

function OwnerBadge({ ownerTag }) {
  if (!ownerTag || ownerTag === 'household') return null;
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600 ml-1 flex-shrink-0">
      {ownerTag}
    </span>
  );
}

const ASSET_TYPE_COLORS = {
  bank_account: '#10b981',
  cash: '#34d399',
  investments: '#3b82f6',
  real_estate: '#f59e0b',
  vehicles: '#f97316',
  fixed_assets: '#14b8a6',
  other: '#94a3b8',
};

const LIABILITY_TYPE_COLORS = {
  credit_card: '#ef4444',
  mortgage: '#f97316',
  auto_loan: '#f59e0b',
  student_loan: '#8b5cf6',
  personal_loan: '#ec4899',
  line_of_credit: '#06b6d4',
  other: '#94a3b8',
};

const LIQUID_DETAILS = new Set([
  'checking_account', 'savings_account', 'Checking', 'Savings', 'high_yield_savings', 'money_market',
  'cash_on_hand', 'physical_cash', 'emergency_cash', 'petty_cash', 'digital_wallet_cash',
]);

export default function NetWorth() {
  const { activeProfile } = useProfile();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [ownerFilter, setOwnerFilter] = useState('household');
  const [openGroups, setOpenGroups] = useState({});
  const [assetActiveIndex, setAssetActiveIndex] = useState(null);
  const [compositionView, setCompositionView] = useState('assets');

  const { data: assets = [], isLoading: assetsLoading } = useQuery({
    queryKey: ['assets', activeProfile?.id],
    queryFn: () => getHouseholdChartOfAccounts('asset'),
    enabled: !!activeProfile?.id,
  });

  const { data: liabilities = [], isLoading: liabilitiesLoading } = useQuery({
    queryKey: ['liabilities', activeProfile?.id],
    queryFn: () => getHouseholdChartOfAccounts('liability'),
    enabled: !!activeProfile?.id,
  });

  const { data: userSettings } = useQuery({
    queryKey: ['user-settings', user?.id],
    queryFn: () => getUserProfile(user.id),
    enabled: !!user?.id,
  });

  const { data: householdPeople } = useHouseholdPeople(activeProfile?.id);

  const { data: children = [] } = useQuery({
    queryKey: ['child-profiles', activeProfile?.id],
    queryFn: () => childProfilesAPI.getChildProfiles(activeProfile.id),
    enabled: !!activeProfile?.id,
  });

  // Same query key as NetWorthChart — React Query deduplicates the request
  const { data: transactions = [] } = useQuery({
    queryKey: ['transactions', 'posted', activeProfile?.id],
    queryFn: () => firstsavvy.entities.Transaction.filter({ status: 'posted' }, '-date,id', 10000),
    enabled: !!activeProfile?.id,
    staleTime: 30000,
  });

  const updatePreferencesMutation = useMutation({
    mutationFn: (prefs) => updateUserProfile(user.id, { networth_preferences: prefs }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['user-settings', user?.id] }),
  });

  const preferences = userSettings?.networth_preferences || {};
  const stateCode = userSettings?.state_of_residence || null;
  const marriageDate = userSettings?.marriage_date || null;
  const isCP = isCommunityPropertyState(stateCode);

  const ownerName = householdPeople?.owner?.firstName || householdPeople?.owner?.name;
  const memberName = householdPeople?.member?.firstName || householdPeople?.member?.name;

  const viewerName = ownerFilter === 'household' ? null : (ownerName || memberName);
  const includedCustodial = preferences.include_custodial || {};

  const getEffectiveAccounts = (accounts) => {
    return accounts.filter(a => {
      if (a.is_custodial) {
        const childName = a.owner_tag;
        const child = children.find(c => (c.display_name || c.first_name || c.child_name) === childName);
        if (!child) return false;
        return includedCustodial[child.id] === true;
      }
      return true;
    });
  };

  const effectiveAssets = getEffectiveAccounts(assets.filter(a => a.is_active !== false));
  const effectiveLiabilities = getEffectiveAccounts(liabilities.filter(l => l.is_active !== false));

  const applyOwnerSplit = (accounts) => {
    return accounts.map(acc => {
      const { myPct, legalBasis } = getAccountOwnershipSplit(acc, viewerName, stateCode, marriageDate);
      return { ...acc, _displayBalance: (acc.current_balance || 0) * (myPct / 100), _legalBasis: legalBasis, _myPct: myPct };
    }).filter(acc => acc._myPct > 0 || viewerName === null);
  };

  const viewAssets = applyOwnerSplit(effectiveAssets);
  const viewLiabilities = applyOwnerSplit(effectiveLiabilities);

  const totalAssets = viewAssets.reduce((s, a) => s + a._displayBalance, 0);
  const totalLiabilities = viewLiabilities.reduce((s, l) => s + l._displayBalance, 0);
  const netWorth = totalAssets - totalLiabilities;

  const chartAssets = ownerFilter === 'household' ? null : effectiveAssets.filter(a => {
    const { myPct } = getAccountOwnershipSplit(a, viewerName, stateCode, marriageDate);
    return myPct > 0;
  });
  const chartLiabilities = ownerFilter === 'household' ? null : effectiveLiabilities.filter(l => {
    const { myPct } = getAccountOwnershipSplit(l, viewerName, stateCode, marriageDate);
    return myPct > 0;
  });

  const groupAccountsByType = (accounts) => {
    const groups = {};
    accounts.forEach(acc => {
      const key = acc.account_type || 'other';
      if (!groups[key]) groups[key] = [];
      groups[key].push(acc);
    });
    return groups;
  };

  const assetGroups = groupAccountsByType(viewAssets);
  const liabilityGroups = groupAccountsByType(viewLiabilities);

  // Month-over-month net worth change
  const { nwChange, nwChangePct, hasNWChangeData } = (() => {
    if (transactions.length === 0) return { nwChange: 0, nwChangePct: 0, hasNWChangeData: false };
    const thisMonthStart = format(startOfMonth(new Date()), 'yyyy-MM-dd');
    const assetIds = new Set(viewAssets.map(a => a.id));
    const liabilityIds = new Set(viewLiabilities.map(l => l.id));
    const thisMonthTx = transactions.filter(t =>
      t.date >= thisMonthStart &&
      (assetIds.has(t.bank_account_id) || liabilityIds.has(t.bank_account_id)) &&
      t.type !== 'transfer'
    );
    let monthStartNW = netWorth;
    thisMonthTx.forEach(t => {
      if (assetIds.has(t.bank_account_id)) {
        if (t.type === 'income') monthStartNW -= t.amount;
        else if (t.type === 'expense') monthStartNW += Math.abs(t.amount);
      } else if (liabilityIds.has(t.bank_account_id)) {
        if (t.type === 'expense') monthStartNW -= Math.abs(t.amount);
        else if (t.type === 'income') monthStartNW += t.amount;
      }
    });
    const change = netWorth - monthStartNW;
    const pct = monthStartNW !== 0 ? (change / Math.abs(monthStartNW)) * 100 : 0;
    return { nwChange: change, nwChangePct: pct, hasNWChangeData: true };
  })();

  const liquidAssets = viewAssets
    .filter(a => LIQUID_DETAILS.has(a.account_detail) || a.account_type === 'cash' || a.account_type === 'bank_account')
    .reduce((s, a) => s + a._displayBalance, 0);

  const debtRatioPct = totalAssets > 0 ? (totalLiabilities / totalAssets) * 100 : 0;
  const healthLabel = totalLiabilities === 0 ? 'Debt-free' : debtRatioPct < 20 ? 'Excellent' : debtRatioPct < 40 ? 'Healthy' : debtRatioPct < 60 ? 'Fair' : 'High Debt';
  const healthColor = totalLiabilities === 0 || debtRatioPct < 20 ? 'text-emerald-600' : debtRatioPct < 40 ? 'text-sky-600' : debtRatioPct < 60 ? 'text-amber-600' : 'text-red-600';

  const assetComposition = Object.entries(assetGroups)
    .map(([typeKey, accounts]) => ({
      name: getTypeLabel(typeKey),
      value: accounts.reduce((s, a) => s + a._displayBalance, 0),
      color: ASSET_TYPE_COLORS[typeKey] || '#94a3b8',
      typeKey,
    }))
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const liabilityComposition = Object.entries(liabilityGroups)
    .map(([typeKey, accounts]) => ({
      name: getTypeLabel(typeKey),
      value: accounts.reduce((s, a) => s + a._displayBalance, 0),
      color: LIABILITY_TYPE_COLORS[typeKey] || '#94a3b8',
      typeKey,
    }))
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const fmtCompact = v => {
    const abs = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1)}k`;
    return `${sign}$${Math.round(abs).toLocaleString()}`;
  };

  const custodialChildren = children.filter(child => {
    const childName = child.display_name || child.first_name || child.child_name;
    return assets.some(a => a.is_custodial && a.owner_tag === childName) ||
           liabilities.some(l => l.is_custodial && l.owner_tag === childName);
  });

  const toggleCustodialChild = (childId) => {
    const newPrefs = { ...preferences, include_custodial: { ...includedCustodial, [childId]: !includedCustodial[childId] } };
    updatePreferencesMutation.mutate(newPrefs);
  };

  const renderAccountGroup = (accounts, typeKey, columnClass) => {
    const subtotal = accounts.reduce((s, a) => s + a._displayBalance, 0);
    const groupOpen = key => (key in openGroups ? openGroups[key] : false);
    const key = `${columnClass}-${typeKey}`;
    const open = groupOpen(key);

    return (
      <Collapsible key={key} open={open} onOpenChange={() => setOpenGroups(prev => ({ ...prev, [key]: !open }))}>
        <CollapsibleTrigger className="w-full">
          <div className="flex items-center justify-between py-2 hover:bg-slate-50 rounded px-1 transition-colors group">
            <div className="flex items-center gap-2 min-w-0">
              {open ? <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />}
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide truncate">{getTypeLabel(typeKey)}</span>
              <span className="text-xs text-slate-400 flex-shrink-0">({accounts.length})</span>
            </div>
            <div className="flex items-center gap-3 flex-shrink-0">
              <span className="font-semibold text-sm text-slate-700">
                ${subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="space-y-1 pb-2">
            {accounts.map(account => {
              const AccountIcon = account.icon && Icons[account.icon] ? Icons[account.icon] : Icons.Circle;
              const balance = account._displayBalance;
              const fullBalance = account.current_balance || 0;
              const isPartial = account._myPct > 0 && account._myPct < 100;

              return (
                <div key={account.id} className="flex items-center justify-between py-2 px-3 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors ml-4">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <AccountIcon className="w-5 h-5 flex-shrink-0" style={{ color: account.color || '#64748b' }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center flex-wrap gap-x-1">
                        <span className="font-medium text-sm text-slate-900 truncate">{account.display_name}</span>
                        <OwnerBadge ownerTag={account.owner_tag} />
                        <LegalBasisTag basis={account._legalBasis} />
                      </div>
                      <div className="text-xs text-slate-500">
                        {account.account_detail?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Account'}
                        {account.account_number && <span className="ml-1 text-slate-400">···{account.account_number.toString().slice(-4)}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0 ml-3">
                    <div className="font-semibold text-sm text-slate-900">
                      ${Math.abs(balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    {isPartial && (
                      <div className="text-[10px] text-slate-400">
                        ${Math.abs(fullBalance).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} full
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CollapsibleContent>
      </Collapsible>
    );
  };

  if (assetsLoading || liabilitiesLoading) {
    return (
      <div className="p-4 md:p-6 flex items-center justify-center py-12">
        <div className="text-slate-500 text-sm">Loading...</div>
      </div>
    );
  }

  return (
    <div className="px-4 md:px-6 pt-2 pb-4 md:pb-6 space-y-4">

      {/* Controls Row */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Tabs value={ownerFilter} onValueChange={setOwnerFilter}>
          <TabsList className="h-8 border border-slate-200">
            <TabsTrigger value="household" className="text-xs px-3">Household</TabsTrigger>
            <TabsTrigger value="individual" className="text-xs px-3">Individual</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-3">
          {isCP && marriageDate && (
            <div className="flex items-center gap-1 text-xs text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100">
              <Info className="w-3 h-3" />
              <span>Community property — {stateCode}</span>
            </div>
          )}
        </div>
      </div>

      {/* Community property disclaimer */}
      {isCP && marriageDate && ownerFilter !== 'household' && (
        <div className="flex items-start gap-2 text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-lg px-4 py-3">
          <Info className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
          <span>Showing <strong>{viewerName || 'your'}</strong> estimated legal ownership under {stateCode} community property law. Accounts without a separate property designation are split 50/50. This is not legal advice.</span>
        </div>
      )}

      {/* Chart — untouched */}
      <Card className="shadow-sm border-slate-200">
        <CardHeader className="pb-0 pt-4 px-4 sm:px-6">
          <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Net Worth</p>
        </CardHeader>
        <CardContent className="pt-2 pb-2">
          <NetWorthChart
            filteredAssets={chartAssets}
            filteredLiabilities={chartLiabilities}
            showViewToggle={false}
            linkToNetWorth={false}
            height={400}
          />
        </CardContent>
      </Card>

      {/* Health Indicators Row */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="shadow-sm border-slate-200">
          <div className="p-3 sm:p-4">
            <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">This Month</p>
            {hasNWChangeData ? (
              <>
                <p className={`text-base sm:text-lg font-bold mt-0.5 leading-tight tabular-nums ${nwChange >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                  {nwChange >= 0 ? '+' : ''}{fmtCompact(nwChange)}
                </p>
                <p className={`text-[10px] mt-0.5 ${nwChange >= 0 ? 'text-emerald-500' : 'text-red-400'}`}>
                  {nwChange >= 0 ? '▲' : '▼'} {Math.abs(nwChangePct).toFixed(1)}% net worth
                </p>
              </>
            ) : (
              <>
                <p className="text-base sm:text-lg font-bold mt-0.5 text-slate-300 leading-tight">—</p>
                <p className="text-[10px] mt-0.5 text-slate-400">no transactions yet</p>
              </>
            )}
          </div>
        </Card>

        <Card className="shadow-sm border-slate-200">
          <div className="p-3 sm:p-4">
            <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Debt-to-Assets</p>
            <p className={`text-base sm:text-lg font-bold mt-0.5 leading-tight tabular-nums ${healthColor}`}>
              {totalAssets > 0 ? `${debtRatioPct.toFixed(0)}%` : '—'}
            </p>
            <p className={`text-[10px] mt-0.5 ${healthColor}`}>
              {totalAssets > 0 ? healthLabel : 'no assets yet'}
            </p>
          </div>
        </Card>

        <Card className="shadow-sm border-slate-200">
          <div className="p-3 sm:p-4">
            <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Liquid Assets</p>
            <p className="text-base sm:text-lg font-bold mt-0.5 text-slate-900 leading-tight tabular-nums">
              {fmtCompact(liquidAssets)}
            </p>
            <p className="text-[10px] mt-0.5 text-slate-400">cash & bank accounts</p>
          </div>
        </Card>
      </div>

      {/* Account Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-4 items-start">

        {/* Combined Assets + Liabilities card */}
        <Card className="shadow-sm border-slate-200 overflow-hidden">
          {/* Summary bar */}
          <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-200 bg-slate-50/60">
            <div className="px-4 py-3">
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Assets</p>
              <p className="text-lg font-bold text-emerald-600 mt-0.5 leading-tight tabular-nums">
                ${totalAssets.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Liabilities</p>
              <p className="text-lg font-bold text-orange-500 mt-0.5 leading-tight tabular-nums">
                ${totalLiabilities.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Net Worth</p>
              <p className={`text-lg font-bold mt-0.5 leading-tight tabular-nums ${netWorth >= 0 ? 'text-slate-900' : 'text-red-600'}`}>
                {netWorth < 0 ? '-' : ''}${Math.abs(netWorth).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          {/* Assets section */}
          <div className="p-4 pb-2">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-1 h-4 rounded-full bg-emerald-400 flex-shrink-0" />
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Assets</span>
              <span className="text-xs text-slate-400">{viewAssets.length} account{viewAssets.length !== 1 ? 's' : ''}</span>
            </div>
            {viewAssets.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {Object.entries(assetGroups).map(([typeKey, accounts]) =>
                  renderAccountGroup(accounts, typeKey, 'asset')
                )}
              </div>
            ) : (
              <div className="text-center py-5 text-slate-400 text-sm">
                No assets — add accounts on the Banking page
              </div>
            )}
          </div>

          {/* Divider */}
          <div className="mx-4 border-t border-dashed border-slate-200 my-2" />

          {/* Liabilities section */}
          <div className="p-4 pt-2">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-1 h-4 rounded-full bg-orange-400 flex-shrink-0" />
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Liabilities</span>
              <span className="text-xs text-slate-400">{viewLiabilities.length} account{viewLiabilities.length !== 1 ? 's' : ''}</span>
            </div>
            {viewLiabilities.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {Object.entries(liabilityGroups).map(([typeKey, accounts]) =>
                  renderAccountGroup(accounts, typeKey, 'liability')
                )}
              </div>
            ) : (
              <div className="text-center py-5 text-slate-400 text-sm">
                No liabilities — add accounts on the Banking page
              </div>
            )}
          </div>
        </Card>

        {/* Right column */}
        <div className="space-y-4">

          {/* Asset Composition Donut */}
          <Card className="shadow-sm border-slate-200">
            <div className="py-3 px-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Composition</p>
              <div className="flex items-center bg-slate-100 rounded-lg p-0.5 gap-0.5">
                <button
                  onClick={() => { setCompositionView('assets'); setAssetActiveIndex(null); }}
                  className={`text-xs font-medium px-2.5 py-1 rounded-md transition-all ${compositionView === 'assets' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  Assets
                </button>
                <button
                  onClick={() => { setCompositionView('liabilities'); setAssetActiveIndex(null); }}
                  className={`text-xs font-medium px-2.5 py-1 rounded-md transition-all ${compositionView === 'liabilities' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  Liabilities
                </button>
              </div>
            </div>
            <div className="p-4">
              {(() => {
                const chartData = compositionView === 'assets' ? assetComposition : liabilityComposition;
                const total = compositionView === 'assets' ? totalAssets : totalLiabilities;
                const centerLabel = compositionView === 'assets' ? 'Total Assets' : 'Total Liabilities';
                const emptyLabel = compositionView === 'assets' ? 'No assets to display' : 'No liabilities to display';
                if (chartData.length === 0) return <div className="text-center py-6 text-slate-400 text-sm">{emptyLabel}</div>;
                const activeItem = assetActiveIndex !== null ? chartData[assetActiveIndex] : null;
                const activePercentage = activeItem && total > 0 ? ((activeItem.value / total) * 100).toFixed(1) : null;
                const renderActiveShape = (props) => {
                  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill } = props;
                  return <g><Sector cx={cx} cy={cy} innerRadius={innerRadius - 2} outerRadius={outerRadius + 6} startAngle={startAngle} endAngle={endAngle} fill={fill} /></g>;
                };
                return (
                  <div className="h-[240px] relative" onMouseLeave={() => setAssetActiveIndex(null)}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={chartData}
                          cx="50%"
                          cy="50%"
                          innerRadius={78}
                          outerRadius={95}
                          startAngle={90}
                          endAngle={-270}
                          paddingAngle={2}
                          cornerRadius={5}
                          dataKey="value"
                          strokeWidth={0}
                          activeIndex={assetActiveIndex}
                          activeShape={renderActiveShape}
                          onMouseEnter={(_, index) => setAssetActiveIndex(index)}
                          onMouseLeave={() => setAssetActiveIndex(null)}
                        >
                          {chartData.map((entry, index) => (
                            <Cell
                              key={entry.typeKey}
                              fill={entry.color}
                              opacity={assetActiveIndex === null || assetActiveIndex === index ? 1 : 0.4}
                              style={{ transition: 'opacity 0.2s' }}
                            />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="text-center">
                        {activeItem ? (
                          <>
                            <p className="text-lg font-semibold text-slate-900">{fmtCompact(activeItem.value)}</p>
                            <p className="text-xs font-medium capitalize" style={{ color: activeItem.color }}>{activeItem.name}</p>
                            <p className="text-[10px] text-slate-500">{activePercentage}%</p>
                          </>
                        ) : (
                          <>
                            <p className="text-lg font-bold text-slate-900">{fmtCompact(total)}</p>
                            <p className="text-xs text-slate-500">{centerLabel}</p>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </Card>

          {/* Included in Net Worth */}
          <Card className="shadow-sm border-slate-200">
            <div className="py-3 px-4 border-b border-slate-100">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Included in Net Worth</p>
            </div>
            <div className="px-4 py-4 space-y-4">
              <div className="space-y-3">
                <p className="text-xs font-medium text-slate-600">Business Accounts</p>
                <p className="text-xs text-slate-400 italic">Coming soon</p>
              </div>
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <p className="text-xs font-medium text-slate-600">Children's Custodial Accounts</p>
                {custodialChildren.length > 0 ? (
                  custodialChildren.map(child => {
                    const childName = child.display_name || child.first_name || child.child_name;
                    return (
                      <div key={child.id} className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm text-slate-800 truncate">{childName}</p>
                          <p className="text-xs text-slate-400">100% — legal custodian</p>
                        </div>
                        <Switch
                          checked={includedCustodial[child.id] === true}
                          onCheckedChange={() => toggleCustodialChild(child.id)}
                        />
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-400 italic">No custodial accounts. Mark children's accounts as custodial on the Banking page.</p>
                )}
              </div>
            </div>
          </Card>

        </div>
      </div>

      {!stateCode && (
        <p className="text-center text-xs text-slate-400">
          Set your <span className="text-blue-500">state of residence</span> in Settings to enable community property calculations
        </p>
      )}

    </div>
  );
}
