import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthCard } from '../components/AuthCard';
import { AuthPrimaryButton } from '../components/AuthPrimaryButton';
import { BidLineItemsCard } from '../components/BidLineItemsCard';
import { BidOverviewCard } from '../components/BidOverviewCard';
import { HomeHeader } from '../components/HomeHeader';
import { LoadStateMessage } from '../components/LoadStateMessage';
import { ScreenTitleBar } from '../components/ScreenTitleBar';
import { fontFamily, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { EMPTY_VALUE } from '../constants/display';
import { useBidDetail } from '../hooks/useBidDetail';
import { useRefreshOnReturn } from '../hooks/useRefreshOnReturn';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { deleteBidLineItem } from '../services/bidService';
import { BidDetail, BidLineItem } from '../types/bid';
import { isBidEditable } from '../utils/bidStatus';

type Props = NativeStackScreenProps<AuthStackParamList, 'BidDetails'>;

/** Opened from a bid number in a Bids table: the bid, its notes and line items, and Mark as Complete. */
export function BidDetailsScreen({ navigation, route }: Props): React.JSX.Element {
  const { bidId } = route.params;
  const { data: bid, status, reload, refresh, setData } = useBidDetail(bidId);
  const accountId = useSubcontractorSession().company?.accountId;
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  // Back from Add/Edit Line Item or Mark as Complete: show what changed.
  useRefreshOnReturn(refresh);

  const deleteLineItem = async (item: BidLineItem): Promise<void> => {
    if (!accountId) {
      Alert.alert('Unable to delete line item', 'Your account could not be found. Please log in again.');
      return;
    }
    setDeletingItemId(item.id);
    try {
      setData(await deleteBidLineItem(accountId, bidId, item.id));
    } catch (error) {
      Alert.alert('Unable to delete line item', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setDeletingItemId(null);
    }
  };

  const confirmDeleteLineItem = (item: BidLineItem): void => {
    Alert.alert('Delete line item?', `"${item.description}" will be removed from this bid.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteLineItem(item) },
    ]);
  };

  const renderBid = (detail: BidDetail): React.JSX.Element => {
    const editable = isBidEditable(detail.status);

    return (
      <>
        <BidOverviewCard bid={detail} />

        <AuthCard style={styles.card}>
          <Text style={styles.label}>Notes</Text>
          <Text style={styles.bodyText}>{detail.description || EMPTY_VALUE}</Text>
        </AuthCard>

        <BidLineItemsCard
          lineItems={detail.lineItems}
          total={detail.total ?? 0}
          editable={editable}
          onAddPress={() => navigation.navigate('AddBidLineItem', { bidId, bidNumber: detail.bidNumber })}
          onEditPress={(item) =>
            navigation.navigate('AddBidLineItem', { bidId, bidNumber: detail.bidNumber, lineItem: item })
          }
          onDeletePress={confirmDeleteLineItem}
          deletingItemId={deletingItemId}
        />

        {/* Hidden once the bid is completed (or otherwise closed): there's nothing left to complete. */}
        {editable && (
          <AuthPrimaryButton
            title="Mark Bid as Complete"
            onPress={() => navigation.navigate('CompleteBid', { bidId, bidNumber: detail.bidNumber })}
          />
        )}
      </>
    );
  };

  const renderBody = (): React.JSX.Element => {
    if (bid) {
      return renderBid(bid);
    }
    if (status === 'error') {
      return <LoadStateMessage state="error" message="Unable to load this bid." onRetry={reload} />;
    }
    return <LoadStateMessage state="loading" />;
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader />
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <ScreenTitleBar title="Bid Details" onBackPress={() => navigation.goBack()} />
        {renderBody()}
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
  card: {
    paddingVertical: 12,
    gap: 2,
  },
  label: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 11,
    color: welcomeColors.textSecondary,
  },
  bodyText: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 18,
    color: welcomeColors.textPrimary,
  },
});
