import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import { ASSET_GREEN, LIABILITY_PINK } from './NetWorthTimelineChart';
import { COLORS } from '@/lib/theme';

export interface BreakdownAccount {
  id: string;
  name: string;
  type: string;
  amount: number;
}

// Full-precision money for the table (the chart's compact K/M labels would
// hide the digits an Excel-style breakdown is meant to show).
function formatFull(value: number): string {
  const abs = Math.abs(value);
  const [dollars, cents] = abs.toFixed(2).split('.');
  const grouped = dollars.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${value < 0 ? '-' : ''}$${grouped}.${cents}`;
}

function pluralizeType(type: string): string {
  if (type.endsWith('y')) return `${type.slice(0, -1)}ies`;
  if (/(s|h|ch|x)$/.test(type)) return `${type}es`;
  return `${type}s`;
}

interface CategoryGroup {
  label: string;
  total: number;
  accounts: BreakdownAccount[];
}

function groupByType(accounts: BreakdownAccount[]): CategoryGroup[] {
  const map = new Map<string, CategoryGroup>();
  for (const account of accounts) {
    const label = pluralizeType(account.type || 'Other');
    const group = map.get(label) ?? { label, total: 0, accounts: [] };
    group.total += account.amount;
    group.accounts.push(account);
    map.set(label, group);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

interface NetWorthBreakdownTableProps {
  dateLabel: string;
  isActual: boolean;
  assets: number;
  liabilities: number;
  net: number;
  assetAccounts: BreakdownAccount[];
  liabilityAccounts: BreakdownAccount[];
}

// Flat spreadsheet-style breakdown of the inspected date: Net worth, Assets
// and Debts totals, expanding to categories by account type, then to individual
// accounts. Sits directly on the page background — no card.
export function NetWorthBreakdownTable({
  dateLabel,
  isActual,
  assets,
  liabilities,
  net,
  assetAccounts,
  liabilityAccounts,
}: NetWorthBreakdownTableProps) {
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [debtsOpen, setDebtsOpen] = useState(false);
  const [openCategories, setOpenCategories] = useState<string[]>([]);

  const toggleCategory = (key: string): void => {
    setOpenCategories((prev) => (prev.includes(key) ? prev.filter((entry) => entry !== key) : [...prev, key]));
  };

  const assetGroups = groupByType(assetAccounts);
  const liabilityGroups = groupByType(liabilityAccounts);

  const renderSide = (
    side: 'assets' | 'debts',
    label: string,
    amount: number,
    color: string,
    open: boolean,
    setOpen: (value: boolean) => void,
    groups: CategoryGroup[]
  ) => {
    const expandable = isActual && groups.length > 0;
    return (
      <View>
        <TouchableOpacity
          style={styles.row}
          activeOpacity={0.6}
          disabled={!expandable}
          onPress={() => setOpen(!open)}
        >
          <View style={styles.rowLeft}>
            {expandable ? (
              <ChevronDown
                size={14}
                color={COLORS.muted}
                style={{ transform: [{ rotate: open ? '0deg' : '-90deg' }] }}
              />
            ) : (
              <View style={styles.chevronSpace} />
            )}
            <Text style={[styles.topLabel, { color }]}>{label}</Text>
          </View>
          <Text style={[styles.topAmount, { color }]}>{formatFull(amount)}</Text>
        </TouchableOpacity>
        {open &&
          expandable &&
          groups.map((group) => {
            const categoryKey = `${side}:${group.label}`;
            const categoryOpen = openCategories.includes(categoryKey);
            return (
              <View key={group.label}>
                <TouchableOpacity
                  style={styles.categoryRow}
                  activeOpacity={0.6}
                  onPress={() => toggleCategory(categoryKey)}
                >
                  <View style={styles.rowLeft}>
                    <ChevronDown
                      size={13}
                      color={COLORS.lightMuted}
                      style={{ transform: [{ rotate: categoryOpen ? '0deg' : '-90deg' }] }}
                    />
                    <Text style={styles.categoryLabel}>{group.label}</Text>
                  </View>
                  <Text style={styles.categoryAmount}>{formatFull(group.total)}</Text>
                </TouchableOpacity>
                {categoryOpen &&
                  group.accounts.map((account) => (
                    <View key={account.id} style={styles.accountRow}>
                      <Text style={styles.accountLabel} numberOfLines={1}>
                        {account.name}
                      </Text>
                      <Text style={styles.accountAmount}>{formatFull(account.amount)}</Text>
                    </View>
                  ))}
              </View>
            );
          })}
      </View>
    );
  };

  return (
    <View style={styles.table}>
      <View style={styles.header}>
        <Text style={styles.headerDate}>{dateLabel}</Text>
        <Text style={styles.headerStatus}>{isActual ? 'Actual' : 'Projected'}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.netLabel}>Net worth</Text>
        <Text style={[styles.netAmount, { color: net >= 0 ? COLORS.text : COLORS.red }]}>{formatFull(net)}</Text>
      </View>
      <View style={styles.hairline} />
      {renderSide('assets', 'Assets', assets, ASSET_GREEN, assetsOpen, setAssetsOpen, assetGroups)}
      <View style={styles.groupSeparator} />
      {renderSide('debts', 'Debts', liabilities, LIABILITY_PINK, debtsOpen, setDebtsOpen, liabilityGroups)}
      <View style={styles.groupSeparator} />
      {!isActual && (
        <Text style={styles.projectedNote}>
          Projected dates show totals only. Drag the line to Today or a past date to see the account breakdown.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  table: {
    marginTop: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 6,
  },
  headerDate: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 13,
    color: COLORS.text,
  },
  headerStatus: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: COLORS.blueDark,
  },
  row: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  chevronSpace: {
    width: 14,
  },
  netLabel: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 14,
    color: COLORS.text,
    paddingLeft: 18,
  },
  netAmount: {
    fontFamily: 'Inter-Bold',
    fontSize: 15,
  },
  topLabel: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 13,
  },
  topAmount: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 13,
  },
  categoryRow: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 26,
  },
  categoryLabel: {
    fontFamily: 'Inter-Medium',
    fontSize: 12,
    color: COLORS.text,
  },
  categoryAmount: {
    fontFamily: 'Inter-Medium',
    fontSize: 12,
    color: COLORS.text,
  },
  accountRow: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 50,
    paddingRight: 0,
  },
  accountLabel: {
    fontFamily: 'Inter-Regular',
    fontSize: 12,
    color: COLORS.muted,
    flexShrink: 1,
    marginRight: 12,
  },
  accountAmount: {
    fontFamily: 'Inter-Regular',
    fontSize: 12,
    color: COLORS.text,
  },
  hairline: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e2e8ec',
  },
  groupSeparator: {
    borderBottomWidth: 1,
    borderBottomColor: '#dbe3e8',
  },
  projectedNote: {
    fontFamily: 'Inter-Regular',
    fontSize: 11,
    color: COLORS.lightMuted,
    paddingTop: 8,
  },
});
