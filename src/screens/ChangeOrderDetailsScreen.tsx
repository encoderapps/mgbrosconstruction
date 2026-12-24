import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthPrimaryButton } from '../components/AuthPrimaryButton';
// CO Details is hidden for now; see renderBody.
// import { ChangeOrderDetailsCard } from '../components/ChangeOrderDetailsCard';
import { ChangeOrderHeaderCard } from '../components/ChangeOrderHeaderCard';
import { AuthCard } from '../components/AuthCard';
import { ChangeOrderItemsCard } from '../components/ChangeOrderItemsCard';
import { ChangeOrderSummaryCard } from '../components/ChangeOrderSummaryCard';
import { HomeHeader } from '../components/HomeHeader';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { LoadStateMessage } from '../components/LoadStateMessage';
import { OutlineButton } from '../components/OutlineButton';
import { DocumentIcon } from '../assets/icons';
import { fontFamily, toneColors, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { useBlockBackWhile } from '../hooks/useBlockBackWhile';
import {
  ChangeOrderScreenData,
  useChangeOrderDetail,
} from '../hooks/useChangeOrderDetail';
import { useRefreshOnReturn } from '../hooks/useRefreshOnReturn';
import { submitChangeOrderForApproval } from '../services/changeOrderService';
import { writeDocumentToCache } from '../services/documentFileService';
import { buildChangeOrderPdfBase64 } from '../services/purchaseOrderPdfService';
import { ChangeOrderDetail } from '../types/changeOrder';
import { changeOrderStage, toChangeOrderSummary } from '../utils/changeOrder';

type Props = NativeStackScreenProps<AuthStackParamList, 'ChangeOrderDetails'>;

/**
 * A change order's details: the change order at a glance, its items, the PO's
 * line items and the change order's notes, then what its status allows. Draft
 * or Pending Approval → its approval status; Ready For Signature → sign;
 * Signed → its signed PDF (which carries the signature). The PDF is only
 * offered once it's signed.
 * Every status comes from the backend.
 */
export function ChangeOrderDetailsScreen({
  navigation,
  route,
}: Props): React.JSX.Element {
  const { poId, changeOrder: summary } = route.params;
  const { data, status, reload, refresh } = useChangeOrderDetail(poId, summary);
  // Back from Add Line Item or signing: show the change order as the backend has it now.
  useRefreshOnReturn(refresh);
  const company = useSubcontractorSession().company;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOpeningPdf, setIsOpeningPdf] = useState(false);
  // Leaving mid-request would lose the result.
  useBlockBackWhile(isSubmitting);

  const handleSubmitForApproval = async (
    changeOrder: ChangeOrderDetail,
  ): Promise<void> => {
    if (isSubmitting) {
      return;
    }
    const accountId = company?.accountId;
    if (!accountId) {
      Alert.alert(
        'Unable to submit',
        'Your session has expired. Please log in again.',
      );
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await submitChangeOrderForApproval(
        accountId,
        changeOrder.id,
      );
      const latestSummary = toChangeOrderSummary({
        ...changeOrder,
        ...(result.status && { status: result.status }),
      });
      Alert.alert('Submitted for Approval', result.message);
      // Swaps screens (rather than stacking them) when moving between details and approval.
      navigation.replace('ChangeOrderApproval', {
        poId,
        changeOrder: latestSummary,
      });
    } catch (error) {
      Alert.alert(
        'Unable to submit',
        error instanceof Error ? error.message : 'Please try again.',
      );
      refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  /**
   * Opens the change order as a PDF on its own page (back and download buttons):
   * the signed copy the API has, else the change order drawn here.
   */
  const openChangeOrderPdf = async ({
    changeOrder,
    purchaseOrder,
    signedPdfBase64,
  }: ChangeOrderScreenData): Promise<void> => {
    if (isOpeningPdf) {
      return;
    }
    setIsOpeningPdf(true);
    try {
      const signature = changeOrder.signature && {
        ...changeOrder.signature,
        fontId: null,
      };
      const contentBase64 =
        signedPdfBase64 ??
        (await buildChangeOrderPdfBase64(
          changeOrder,
          purchaseOrder,
          {
            name: company?.name ?? '',
            address: company?.address ?? '',
            email: company?.email ?? '',
          },
          signature ?? undefined,
        ));
      const fileName = `${
        isSignedDocument(changeOrder) ? 'Signed ' : ''
      }Change Order - ${changeOrder.name}.pdf`;
      const path = await writeDocumentToCache({ fileName, contentBase64 });
      navigation.navigate('DocumentViewer', { fileName, path });
    } catch (error) {
      console.error('Failed to open the change order PDF:', error);
      Alert.alert(
        'Unable to open the change order',
        error instanceof Error && error.message
          ? error.message
          : 'Please try again.',
      );
    } finally {
      setIsOpeningPdf(false);
    }
  };

  const renderAction = (
    changeOrder: ChangeOrderDetail,
  ): React.JSX.Element | null => {
    const latestSummary = toChangeOrderSummary(changeOrder);
    switch (changeOrderStage(changeOrder)) {
      case 'draft':
        return (
          <>
            <Text style={styles.hintText}>
              Submit this change order to MG Bros for approval.
            </Text>
            <OutlineButton
              title="Submit for Approval"
              isBusy={isSubmitting}
              onPress={() => handleSubmitForApproval(changeOrder)}
            />
          </>
        );
      case 'pendingApproval':
        return (
          <>
            <Text style={styles.hintText}>
              This change order is waiting for approval.
            </Text>
            <OutlineButton
              title="View Approval Status"
              // Swaps screens (rather than stacking them) when moving between details and approval.
              onPress={() =>
                navigation.replace('ChangeOrderApproval', {
                  poId,
                  changeOrder: latestSummary,
                })
              }
            />
          </>
        );
      case 'readyForSignature':
        return (
          <AuthPrimaryButton
            title="Sign Change Order"
            onPress={() =>
              navigation.navigate('ChangeOrderSigning', {
                poId,
                changeOrder: latestSummary,
              })
            }
          />
        );
      case 'signed':
        // Nothing more: the status shows it's signed, and the signature is on the signed PDF.
        return null;
      case 'rejected':
        return (
          <Text style={[styles.hintText, styles.dangerText]}>
            The approval request for this change order was rejected. Please
            contact MG Bros for details.
          </Text>
        );
      case 'unknown':
        return (
          <Text style={styles.hintText}>
            No action is available for this change order
            {changeOrder.status ? ` (status: ${changeOrder.status})` : ''}.
          </Text>
        );
    }
  };

  const isSignedDocument = (changeOrder: ChangeOrderDetail): boolean =>
    !!data?.signedPdfBase64 || changeOrderStage(changeOrder) === 'signed';

  const renderBody = (screenData: ChangeOrderScreenData): React.JSX.Element => {
    const { changeOrder, purchaseOrder } = screenData;
    return (
      <>
        <ChangeOrderSummaryCard
          changeOrderName={changeOrder.name}
          purchaseOrderName={purchaseOrder.purchaseOrderName}
          status={changeOrder.status}
          amount={changeOrder.amount}
        />
        <ChangeOrderItemsCard
          items={changeOrder.items}
          // Items can only be added while it's a Draft: approval and signing are for what's on it then.
          onAddPress={
            changeOrderStage(changeOrder) === 'draft'
              ? () =>
                  navigation.navigate('AddChangeOrderItem', {
                    poId,
                    // The detail's source, when the PO's list didn't send one.
                    changeOrder: {
                      ...summary,
                      ...(changeOrder.source && { source: changeOrder.source }),
                    },
                  })
              : undefined
          }
        />
        {/* Its own white card, under the items: opens the signed change order as a PDF.
            Only once it's signed: before that (Draft, Pending Approval, Ready For Signature, …) there's no link. */}
        {isSignedDocument(changeOrder) && (
          <AuthCard style={styles.documentCard}>
            <Pressable
              onPress={() => openChangeOrderPdf(screenData)}
              disabled={isOpeningPdf}
              style={({ pressed }) => [
                styles.documentRow,
                (pressed || isOpeningPdf) && styles.pressed,
              ]}
              accessibilityRole="link"
              accessibilityState={{ busy: isOpeningPdf }}
              accessibilityLabel={`Open ${
                isSignedDocument(changeOrder) ? 'signed ' : ''
              }change order ${changeOrder.name}`}
            >
              {isOpeningPdf ? (
                <ActivityIndicator size="small" color={welcomeColors.link} />
              ) : (
                <DocumentIcon size={14} color={welcomeColors.link} />
              )}
              <Text style={styles.documentText} numberOfLines={1}>
                View {isSignedDocument(changeOrder) ? 'Signed ' : ''}Change
                Order - {changeOrder.name}
              </Text>
            </Pressable>
          </AuthCard>
        )}
        {/* CO Details (the PO's line items and the change order's notes) is hidden for now, whatever the status. */}
        {/* <ChangeOrderDetailsCard purchaseOrderLineItems={purchaseOrderLineItems} notes={changeOrder.notes} /> */}
        {renderAction(changeOrder)}
      </>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader />
      <KeyboardAwareScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <ChangeOrderHeaderCard
          title={data?.changeOrder.name ?? summary.name}
          onBackPress={() => navigation.goBack()}
        />
        {data ? (
          renderBody(data)
        ) : status === 'error' ? (
          <LoadStateMessage
            state="error"
            message="Unable to load this change order."
            onRetry={reload}
          />
        ) : (
          <LoadStateMessage state="loading" />
        )}
      </KeyboardAwareScrollView>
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
  hintText: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 19,
    color: welcomeColors.textSecondary,
    textAlign: 'center',
  },
  dangerText: {
    color: toneColors.danger.foreground,
  },
  documentCard: {
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  // Same as the PO's document link.
  documentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  documentText: {
    flex: 1,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    fontSize: 11,
    color: welcomeColors.link,
  },
  pressed: {
    opacity: 0.85,
  },
});
