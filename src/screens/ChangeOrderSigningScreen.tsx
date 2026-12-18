import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthPrimaryButton } from '../components/AuthPrimaryButton';
import { ChangeOrderHeaderCard } from '../components/ChangeOrderHeaderCard';
import { FullHeightPdf } from '../components/FullHeightPdf';
import { HomeHeader } from '../components/HomeHeader';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { LoadStateMessage } from '../components/LoadStateMessage';
import { SignatureOnFileCard } from '../components/SignatureOnFileCard';
import { ZoomablePdf } from '../components/ZoomablePdf';
import { ArrowLeftIcon, DownloadIcon } from '../assets/icons';
import { fontFamily, radius, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { useBlockBackWhile } from '../hooks/useBlockBackWhile';
import { showSaveResult } from '../hooks/useDocumentFileActions';
import { ChangeOrderScreenData, useChangeOrderDetail } from '../hooks/useChangeOrderDetail';
import { usePdfFile } from '../hooks/usePdfFile';
import { signChangeOrder } from '../services/changeOrderService';
import { saveCachedDocumentToDevice } from '../services/documentFileService';
import { buildChangeOrderPdfBase64 } from '../services/purchaseOrderPdfService';
import { ChangeOrderSignature } from '../types/changeOrder';
import { SignatureOnFile } from '../types/purchaseOrder';
import { changeOrderStage } from '../utils/changeOrder';
import { todayDateString } from '../utils/dateValidation';
import { signedChangeOrderFileName } from '../utils/signedDocument';

type Props = NativeStackScreenProps<AuthStackParamList, 'ChangeOrderSigning'>;

/**
 * A change order as a PDF, like the purchase order's signing screen: the
 * change order document, then (when it's Ready For Signature) the
 * subcontractor's signature as the API has it on file, with today's date.
 * Sign sends the signed change order to the signChangeOrder API, and only once
 * that succeeds is it shown as signed. A signed change order shows the signed
 * PDF the API has (else the one signed here).
 */
export function ChangeOrderSigningScreen({ navigation, route }: Props): React.JSX.Element {
  const { poId, changeOrder: summary } = route.params;
  const company = useSubcontractorSession().company;
  const { data, status, reload, refresh, setData } = useChangeOrderDetail(poId, summary);
  const [isSigning, setIsSigning] = useState(false);
  // Set only after the API confirms the signing.
  const [signedSignature, setSignedSignature] = useState<ChangeOrderSignature | null>(null);
  // The signed change order sent to the API, shown until the API's copy loads.
  const [sentPdfBase64, setSentPdfBase64] = useState<string | null>(null);
  // The change order drawn here, when there's no signed copy to show.
  const [generatedPdfBase64, setGeneratedPdfBase64] = useState<string | null>(null);
  const [hasGenerateError, setHasGenerateError] = useState(false);
  const [generateAttempt, setGenerateAttempt] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  // Leaving mid-request would lose the result.
  useBlockBackWhile(isSigning);

  // Stable, so the PDF isn't rebuilt on every render.
  const vendor = useMemo(
    () => ({ name: company?.name ?? '', address: company?.address ?? '', email: company?.email ?? '' }),
    [company?.name, company?.address, company?.email],
  );
  // The signed change order the API has (signedMyJobChangeOrderFiles / signedJobChangeOrderFiles), else the one sent.
  const signedPdfBase64 = data?.signedPdfBase64 ?? sentPdfBase64;

  // No signed copy: draw the change order here (with the signature made on this device, if any).
  useEffect(() => {
    if (!data || signedPdfBase64) {
      return;
    }
    let isCancelled = false;
    setHasGenerateError(false);
    const { changeOrder, purchaseOrder } = data;
    const signature = changeOrder.signature && { ...changeOrder.signature, fontId: null };
    buildChangeOrderPdfBase64(changeOrder, purchaseOrder, vendor, signature ?? undefined)
      .then((base64) => {
        if (!isCancelled) {
          setGeneratedPdfBase64(base64);
        }
      })
      .catch((error) => {
        console.error('Failed to generate the change order PDF:', error);
        if (!isCancelled) {
          setHasGenerateError(true);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [data, signedPdfBase64, vendor, generateAttempt]);

  const pdfFile = usePdfFile(summary.name, signedPdfBase64 ?? generatedPdfBase64);

  const handleSign = async (
    { changeOrder, purchaseOrder }: ChangeOrderScreenData,
    signatureOnFile: SignatureOnFile,
  ): Promise<void> => {
    if (isSigning) {
      return;
    }
    const accountId = company?.accountId;
    if (!company || !accountId) {
      Alert.alert('Unable to sign', 'Your session has expired. Please log in again.');
      return;
    }

    setIsSigning(true);
    try {
      const signer = { name: signatureOnFile.name, imageBase64: signatureOnFile.imageBase64 };
      // The API takes the signed change order itself: the change order with this signature and date on it.
      const signedPdf = {
        fileName: signedChangeOrderFileName(changeOrder.name, company.name),
        base64: await buildChangeOrderPdfBase64(
          changeOrder,
          purchaseOrder,
          { name: company.name, address: company.address, email: company.email },
          // The time goes on the signature certificate.
          { ...signer, fontId: null, date: todayDateString() },
        ),
      };
      const result = await signChangeOrder(accountId, changeOrder.id, signer, signedPdf);
      setData(
        (current) =>
          current && {
            ...current,
            changeOrder: { ...current.changeOrder, status: result.status, signature: result.signature },
          },
      );
      setSignedSignature(result.signature);
      setSentPdfBase64(signedPdf.base64);
      // Picks up the signed change order file the API now has.
      refresh();
    } catch (error) {
      Alert.alert('Unable to sign', error instanceof Error ? error.message : 'Please try again.');
      // It may have changed since it was loaded (e.g. signed elsewhere): show its real status
      // instead of inviting a retry that can't succeed.
      refresh();
    } finally {
      setIsSigning(false);
    }
  };

  const renderPdf = (): React.JSX.Element => (
    <FullHeightPdf
      path={pdfFile.path}
      hasError={hasGenerateError || pdfFile.hasError}
      onError={pdfFile.setError}
      onRetry={() => {
        pdfFile.retry();
        setGenerateAttempt((attempt) => attempt + 1);
      }}
      errorMessage="Unable to display the change order."
    />
  );

  // Kept in a ref so the error handler stays stable and the PDF viewer isn't reloaded on re-render.
  const setPdfErrorRef = useRef(pdfFile.setError);
  setPdfErrorRef.current = pdfFile.setError;
  const handleSignedPdfError = useCallback((error: object) => {
    console.error('Failed to render the signed change order:', error);
    setPdfErrorRef.current();
  }, []);

  const handleDownload = async (fileName: string): Promise<void> => {
    if (!pdfFile.path) {
      return;
    }
    setIsSaving(true);
    try {
      showSaveResult(await saveCachedDocumentToDevice(pdfFile.path, fileName), fileName);
    } catch (error) {
      console.error('Unable to save the change order:', error);
      Alert.alert('Unable to save document', error instanceof Error && error.message ? error.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Signed (just now, or opened later): only the PDF, full screen, with back on
   * the left and download on the right, like the document viewer.
   */
  const renderSigned = (screenData: ChangeOrderScreenData): React.JSX.Element => {
    const title = screenData.changeOrder.name ?? summary.name;
    const fileName = `Signed Change Order - ${title}.pdf`;
    const hasError = hasGenerateError || pdfFile.hasError;
    const canDownload = !!pdfFile.path && !hasError && !isSaving;
    return (
      <View style={styles.signedContainer}>
        <View style={styles.titleRow}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back">
            <ArrowLeftIcon size={18} color={welcomeColors.accent} />
          </Pressable>
          <Text style={styles.signedTitle} numberOfLines={2}>
            {title}
          </Text>
          <Pressable
            onPress={() => handleDownload(fileName)}
            disabled={!canDownload}
            hitSlop={8}
            style={({ pressed }) => [styles.downloadButton, (pressed || !canDownload) && styles.dimmed]}
            accessibilityRole="button"
            accessibilityLabel={`Download ${fileName}`}
            accessibilityState={{ disabled: !canDownload, busy: isSaving }}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color={welcomeColors.cardBackground} />
            ) : (
              <DownloadIcon size={18} color={welcomeColors.cardBackground} />
            )}
          </Pressable>
        </View>
        <View style={styles.pdfWrapper}>
          {hasError ? (
            <LoadStateMessage
              state="error"
              message="Unable to display the change order."
              onRetry={() => {
                pdfFile.retry();
                setGenerateAttempt((attempt) => attempt + 1);
              }}
            />
          ) : pdfFile.path ? (
            <ZoomablePdf path={pdfFile.path} style={styles.pdf} onError={handleSignedPdfError} />
          ) : (
            <ActivityIndicator color={welcomeColors.accent} />
          )}
        </View>
      </View>
    );
  };

  const renderSignatureSection = (screenData: ChangeOrderScreenData): React.JSX.Element => {
    const { signatureOnFile } = screenData;
    if (!signatureOnFile) {
      return (
        <Text style={styles.hintText}>
          Your signature is not on file, so this change order can’t be signed in the app yet. Please contact MG Bros.
        </Text>
      );
    }
    return (
      <>
        <View style={styles.signatureSection}>
          <Text style={styles.sectionTitle}>Your Signature</Text>
          <SignatureOnFileCard
            name={signatureOnFile.name}
            imageBase64={signatureOnFile.imageBase64}
            date={todayDateString()}
          />
          <Text style={styles.hintText}>This is the signature you created when you registered.</Text>
        </View>
        <AuthPrimaryButton
          title={isSigning ? 'Signing...' : 'Sign'}
          onPress={() => handleSign(screenData, signatureOnFile)}
          disabled={isSigning}
        />
      </>
    );
  };

  const renderBody = (screenData: ChangeOrderScreenData): React.JSX.Element => {
    const { changeOrder } = screenData;
    const stage = changeOrderStage(changeOrder);
    return (
      <>
        {renderPdf()}
        {stage === 'readyForSignature' ? (
          renderSignatureSection(screenData)
        ) : (
          // e.g. still waiting for approval, or opened from the change order to view it.
          <Text style={styles.hintText}>
            This change order isn’t ready for signature{changeOrder.status ? ` (status: ${changeOrder.status})` : ''}.
          </Text>
        )}
      </>
    );
  };

  // Just signed here, or opened later for a signed change order.
  if (data && (signedSignature || changeOrderStage(data.changeOrder) === 'signed')) {
    // A fixed (non-scrolling) layout, so the PDF viewer owns every gesture.
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <HomeHeader />
        {renderSigned(data)}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader />
      <KeyboardAwareScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <ChangeOrderHeaderCard
          title={data?.changeOrder.name ?? summary.name}
          onBackPress={() => navigation.goBack()}
          backDisabled={isSigning}
        />
        {data ? (
          renderBody(data)
        ) : status === 'error' ? (
          <LoadStateMessage state="error" message="Unable to load this change order." onRetry={reload} />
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
  signatureSection: {
    gap: 8,
  },
  sectionTitle: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 15,
    color: welcomeColors.textPrimary,
  },
  hintText: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 19,
    color: welcomeColors.textSecondary,
  },
  // As on the document viewer.
  signedContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  signedTitle: {
    flex: 1,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 14,
    color: welcomeColors.accent,
  },
  downloadButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: welcomeColors.loginButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: {
    opacity: 0.6,
  },
  pdfWrapper: {
    flex: 1,
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: welcomeColors.cardBorder,
    backgroundColor: welcomeColors.cardBackground,
    overflow: 'hidden',
  },
  pdf: {
    flex: 1,
    width: '100%',
    backgroundColor: welcomeColors.cardBackground,
  },
});
