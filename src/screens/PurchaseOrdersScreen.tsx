import React, { useCallback, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthCard } from '../components/AuthCard';
import { HomeHeader } from '../components/HomeHeader';
import { PurchaseOrderStatusTable, toPurchaseOrderStatusRows } from '../components/PurchaseOrderStatusTable';
import { BagIcon, ChevronRightIcon } from '../assets/icons';
import { fontFamily, toneColors, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { useRefreshOnReturn } from '../hooks/useRefreshOnReturn';
import { fetchAllPurchaseOrders } from '../services/purchaseOrderService';
import { PurchaseOrder, PurchaseOrderListChangeOrder } from '../types/purchaseOrder';
import { changeOrderStage } from '../utils/changeOrder';
import { groupPurchaseOrdersByStatus, statusTone } from '../utils/purchaseOrderStatus';

type Props = NativeStackScreenProps<AuthStackParamList, 'PurchaseOrders'>;

const NO_ORDERS: PurchaseOrder[] = [];
const NO_CHANGE_ORDERS: PurchaseOrderListChangeOrder[] = [];

/**
 * "View All" from the Home screen's Purchase Orders card: the purchase orders
 * and change orders, one table per status in the order Draft, Approval, Ready
 * for Signature, Signed, a PO and a change order with the same status sharing
 * a table. Each table shows up to 10 rows and scrolls when it has more.
 * Any other status (New, Signed by both sides, …) isn't shown.
 */
export function PurchaseOrdersScreen({ navigation }: Props): React.JSX.Element {
  const accountId = useSubcontractorSession().company?.accountId;
  const load = useCallback(() => fetchAllPurchaseOrders(accountId as string), [accountId]);
  const { data, status, reload, refresh } = useAsyncResource(accountId ? load : null);
  const orders = data?.items ?? NO_ORDERS;
  const changeOrders = data?.changeOrders ?? NO_CHANGE_ORDERS;
  const count = data?.count ?? null;
  // A PO or change order opened from here may have been signed or changed since.
  useRefreshOnReturn(refresh);

  const rows = useMemo(() => toPurchaseOrderStatusRows(orders, changeOrders), [orders, changeOrders]);
  const groups = useMemo(() => groupPurchaseOrdersByStatus(rows), [rows]);
  const openOrder = useCallback(
    (order: PurchaseOrder) =>
      navigation.navigate('PurchaseOrderDetails', { poId: order.id, poDate: order.createdDate ?? undefined }),
    [navigation],
  );
  const openChangeOrder = useCallback(
    ({ id, name, status: changeOrderStatus, totalAmount, source, purchaseOrderId }: PurchaseOrderListChangeOrder) => {
      // Its PO isn't in the list, so there's nothing to open it under.
      if (!purchaseOrderId) {
        return;
      }
      const changeOrder = {
        id,
        name,
        status: changeOrderStatus,
        amount: totalAmount,
        description: '',
        ...(source && { source }),
      };
      // As from the PO's details: Pending Approval opens its approval status; any other (a Draft included, to show its items) its details.
      if (changeOrderStage(changeOrder) === 'pendingApproval') {
        navigation.navigate('ChangeOrderApproval', { poId: purchaseOrderId, changeOrder });
      } else {
        navigation.navigate('ChangeOrderDetails', { poId: purchaseOrderId, changeOrder });
      }
    },
    [navigation],
  );

  const renderTables = (): React.ReactNode => {
    // Loading, failed or empty: one table shows the spinner, the error with a retry, or "No purchase orders yet."
    if (status !== 'success' || groups.length === 0) {
      return (
        <AuthCard style={styles.tableCard}>
          <PurchaseOrderStatusTable
            // Empty: POs whose status isn't shown (e.g. all New) mustn't be listed here either.
            rows={[]}
            status={status}
            onRetry={reload}
            onOrderPress={openOrder}
            onChangeOrderPress={openChangeOrder}
          />
        </AuthCard>
      );
    }
    return groups.map((group) => {
      const tone = statusTone(group.status);
      return (
        <AuthCard key={group.key} style={styles.tableCard}>
          <View style={styles.groupHeader}>
            <View
              style={[styles.statusDot, { backgroundColor: tone ? toneColors[tone].foreground : welcomeColors.chevron }]}
            />
            <Text style={styles.groupTitle} accessibilityRole="header">
              {group.status}
              <Text style={styles.count}> ({group.orders.length})</Text>
            </Text>
          </View>
          <PurchaseOrderStatusTable
            rows={group.orders}
            status={status}
            onRetry={reload}
            onOrderPress={openOrder}
            onChangeOrderPress={openChangeOrder}
          />
        </AuthCard>
      );
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader />
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <AuthCard style={styles.headerCard}>
          <View style={styles.header}>
            <Pressable
              onPress={() => navigation.goBack()}
              hitSlop={10}
              style={styles.backButton}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <ChevronRightIcon size={16} color={welcomeColors.textPrimary} />
            </Pressable>
            <View style={styles.iconWrapper}>
              <BagIcon size={18} color={welcomeColors.accent} />
            </View>
            <Text style={styles.title}>
              Purchase Orders
              {count !== null && <Text style={styles.count}> ({count})</Text>}
            </Text>
          </View>
        </AuthCard>

        {renderTables()}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: welcomeColors.background,
  },
  // Same page padding as the Home screen.
  container: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 12,
  },
  headerCard: {
    paddingVertical: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    transform: [{ rotate: '180deg' }],
  },
  iconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: welcomeColors.iconWrapperBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 15,
    color: welcomeColors.textPrimary,
  },
  count: {
    color: welcomeColors.accent,
  },
  // Each table fills its card edge to edge, under its status heading.
  tableCard: {
    padding: 0,
    overflow: 'hidden',
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  groupTitle: {
    flex: 1,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 13,
    color: welcomeColors.textPrimary,
  },
});
