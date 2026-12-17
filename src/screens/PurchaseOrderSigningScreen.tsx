import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommonActions } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthPrimaryButton } from '../components/AuthPrimaryButton';
import { FullHeightPdf } from '../components/FullHeightPdf';
import { HomeHeader } from '../components/HomeHeader';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { LoginInput } from '../components/LoginInput';
import { SignatureStylePicker } from '../components/SignatureStylePicker';
import { ZoomablePdf } from '../components/ZoomablePdf';
import { ArrowLeftIcon, BagIcon, ChevronRightIcon, DownloadIcon } from '../assets/icons';
import { SignatureFontId } from '../constants/signatureFonts';
import { fontFamily, radius, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { showSaveResult } from '../hooks/useDocumentFileActions';
import { usePurchaseOrderDetail } from '../hooks/usePurchaseOrderDetail';
import {
  buildPurchaseOrderPdfBase64,
  deletePurchaseOrderPdf,
  generatePurchaseOrderPdf,
  writePurchaseOrderPdf,
} from '../services/purchaseOrderPdfService';
import { saveCachedDocumentToDevice } from '../services/documentFileService';
import { PurchaseOrderSignature, SignatureOnFile } from '../types/purchaseOrder';
import { savePurchaseOrderSignature } from '../services/purchaseOrderSignatureStore';
import { signPurchaseOrder } from '../services/signPurchaseOrderService';
import { todayDateString } from '../utils/dateValidation';
import { formatLongDate } from '../utils/formatDate';
import { isAwaitingSignature, isSigned } from '../utils/purchaseOrderStatus';
import { signedPurchaseOrderFileName } from '../utils/signedDocument';

type Props = NativeStackScreenProps<AuthStackParamList, 'PurchaseOrderSigning'>;

/**
 * Opened from Sign PO on the review screen: the PO as a PDF, then the
 * signer's full name and one of three signature styles. Sign calls the
 * signPurchaseOrder API; only once it succeeds is the PDF redrawn with the
 * vendor signature and today's date and the PO shown as signed.
 */
export function PurchaseOrderSigningScreen({ navigation, route }: Props): React.JSX.Element {
  const { poId, poDate } = route.params;
  const { company, signature: savedSignature } = useSubcontractorSession();
  const { data: purchaseOrder, status, reload, refresh, setData } = usePurchaseOrderDetail(poId, poDate);

  // Only used when there's no registration signature to sign with (see renderSignatureSection).
  const [fullName, setFullName] = useState('');
  const [signatureFont, setSignatureFont] = useState<SignatureFontId | null>(null);
  const [isSigning, setIsSigning] = useState(false);
  // Set only after the API confirms the signing.
  const [signedSignature, setSignedSignature] = useState<PurchaseOrderSignature | null>(null);

  const [pdfPath, setPdfPath] = useState<string | null>(null);
  const [pdfAttempt, setPdfAttempt] = useState(0);
  const [hasPdfError, setHasPdfError] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const isMountedRef = useRef(true);

  const signatureName = fullName.trim().replace(/\s+/g, ' ');
  const hasName = signatureName.length > 0;
  const canSign = !signedSignature && !!purchaseOrder && isAwaitingSignature(purchaseOrder.status);
  // The signature to sign with: the one the API has on file (sent at registration), else the copy kept
  // when registering on this device. Neither → the name-and-style form below.
  const registeredSignature: SignatureOnFile | null =
    purchaseOrder?.signatureOnFile ??
    (savedSignature && {
      name: savedSignature.name,
      imageBase64: savedSignature.imageBase64,
      initialsImageBase64: savedSignature.initialsImageBase64,
      date: null,
    });
  // Each PO is signed on the day it's signed, not the day the signature was registered.
  const registeredSignatureDate = todayDateString();

  // Stable, so the PDF isn't rebuilt on every render.
  const vendor = useMemo(
    () => ({ name: company?.name ?? '', address: company?.address ?? '' }),
    [company?.name, company?.address],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // A signed PO shows the signed PDF from the API (signature and date filled in) when it sends one.
  // Otherwise the PDF is built here once the PO has loaded, and again with the signature after
  // signing; a PO signed earlier on this device shows the signature saved then.
  useEffect(() => {
    if (!purchaseOrder) {
      return;
    }
    let isCancelled = false;
    setHasPdfError(false);
    const pdfFile = purchaseOrder.signedPdfBase64
      ? writePurchaseOrderPdf(purchaseOrder.name, purchaseOrder.signedPdfBase64)
      : generatePurchaseOrderPdf(purchaseOrder, vendor, purchaseOrder.vendorSignature ?? undefined);
    pdfFile
      .then((path) => {
        if (isCancelled) {
          deletePurchaseOrderPdf(path);
          return;
        }
        setPdfPath(path);
      })
      .catch((error) => {
        console.error('Failed to generate the purchase order PDF:', error);
        if (!isCancelled) {
          setHasPdfError(true);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [purchaseOrder, vendor, pdfAttempt]);

  // Deletes each generated file once it's replaced or the screen closes.
  useEffect(
    () => () => {
      if (pdfPath) {
        deletePurchaseOrderPdf(pdfPath);
      }
    },
    [pdfPath],
  );

  // Don't let the user leave mid-request (Android back, iOS swipe), so the result is never lost.
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !isSigning });
    if (!isSigning) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [isSigning, navigation]);

  /** Shows the new status on the review screen underneath straight away (it also re-fetches on return). */
  const updateReviewScreen = (newStatus: string, signedDate: string): void => {
    const reviewRoute = navigation
      .getState()
      .routes.find(
        (stackRoute) =>
          stackRoute.name === 'PurchaseOrderDetails' &&
          (stackRoute.params as AuthStackParamList['PurchaseOrderDetails'] | undefined)?.poId === poId,
      );
    if (reviewRoute) {
      navigation.dispatch({ ...CommonActions.setParams({ updatedStatus: newStatus, signedDate }), source: reviewRoute.key });
    }
  };

  const handleSign = async (): Promise<void> => {
    if (isSigning || !canSign) {
      return;
    }
    if (!registeredSignature && !hasName) {
      Alert.alert('Full name required', 'Please enter your full name.');
      return;
    }
    if (!registeredSignature && !signatureFont) {
      Alert.alert('Signature required', 'Please select a signature.');
      return;
    }
    const accountId = company?.accountId;
    if (!accountId) {
      Alert.alert('Unable to sign', 'Your session has expired. Please log in again.');
      return;
    }

    setIsSigning(true);
    try {
      // The registration signature when there is one; otherwise the name and style entered here.
      const signature: PurchaseOrderSignature = registeredSignature
        ? {
            name: registeredSignature.name,
            fontId: null,
            imageBase64: registeredSignature.imageBase64,
            date: registeredSignatureDate,
          }
        : { name: signatureName, fontId: signatureFont, date: todayDateString() };
      // The API takes the signed purchase order itself: the PO with this signature and date on it.
      const signedPdf = {
        fileName: signedPurchaseOrderFileName(purchaseOrder.name),
        base64: await buildPurchaseOrderPdfBase64(purchaseOrder, vendor, signature),
      };
      const result = await signPurchaseOrder(accountId, poId, signedPdf);
      const signedDate = signature.date;
      // Kept on the device, since the API doesn't store it; if saving fails, only later views lose it.
      savePurchaseOrderSignature(poId, signature).catch((error) =>
        console.error('Failed to save the purchase order signature:', error),
      );
      if (!isMountedRef.current) {
        return;
      }
      setData(
        (current) => current && { ...current, status: result.status, signedDate, vendorSignature: signature },
      );
      setSignedSignature(signature);
      updateReviewScreen(result.status, signedDate);
      // Picks up the signed PDF and signing date the API now has (the PDF drawn here shows until then).
      refresh();
    } catch (error) {
      if (isMountedRef.current) {
        Alert.alert(
          'Unable to sign',
          error instanceof Error ? error.message : 'Unable to sign the purchase order. Please try again.',
        );
        // The PO may have changed since it was loaded (e.g. "cannot be signed because its current
        // status is Signed"): re-check it, so the form is replaced by its real status instead of
        // inviting a retry that can't succeed.
        refresh();
      }
    } finally {
      if (isMountedRef.current) {
        setIsSigning(false);
      }
    }
  };

  const renderSignatureSection = (): React.JSX.Element | null => {
    if (signedSignature || !purchaseOrder) {
      return null;
    }
    if (isSigned(purchaseOrder.status)) {
      // Opened from a signed PO's document link: just the document.
      return null;
    }
    if (!canSign) {
      // e.g. it was signed elsewhere since the review screen was opened.
      return (
        <Text style={styles.hintText}>
          This purchase order is not awaiting your signature
          {purchaseOrder.status ? ` (status: ${purchaseOrder.status})` : ''}.
        </Text>
      );
    }
    if (registeredSignature) {
      // The signature made when registering, with its date: nothing to fill in, just Sign.
      return (
        <>
          <View style={styles.signatureSection}>
            <Text style={styles.sectionTitle}>Your Signature</Text>
            <View style={styles.savedSignatureCard}>
              <Image
                source={{ uri: `data:image/png;base64,${registeredSignature.imageBase64}` }}
                style={styles.savedSignatureImage}
                resizeMode="contain"
                accessibilityLabel={`Signature of ${registeredSignature.name}`}
              />
              <View style={styles.savedSignatureDetails}>
                <Text style={styles.savedSignatureName}>{registeredSignature.name}</Text>
                <Text style={styles.savedSignatureDate}>Date: {formatLongDate(registeredSignatureDate)}</Text>
              </View>
            </View>
            <Text style={styles.hintText}>This is the signature you created when you registered.</Text>
          </View>
          <AuthPrimaryButton
            title={isSigning ? 'Signing...' : 'Sign'}
            onPress={handleSign}
            disabled={isSigning}
            style={styles.signButton}
          />
        </>
      );
    }
    // No registration signature on this device (and none from the API): sign with a name and style.
    return (
      <>
        <View style={styles.signatureSection}>
          <Text style={styles.sectionTitle}>Your Signature</Text>
          <LoginInput
            label="Full Name"
            placeholder="Enter full name"
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
          />
          <Text style={styles.sectionLabel}>Select Signature</Text>
          {!hasName && <Text style={styles.hintText}>Enter your full name to create your signature.</Text>}
          <SignatureStylePicker
            signatureName={signatureName}
            selectedFontId={signatureFont}
            onSelect={setSignatureFont}
            disabled={!hasName || isSigning}
          />
        </View>
        <AuthPrimaryButton
          title={isSigning ? 'Signing...' : 'Sign'}
          onPress={handleSign}
          disabled={isSigning}
          style={styles.signButton}
        />
      </>
    );
  };

  const renderBody = (): React.JSX.Element => {
    if (status === 'idle' || status === 'loading') {
      return <ActivityIndicator style={styles.loading} color={welcomeColors.accent} />;
    }
    if (status === 'error' || !purchaseOrder) {
      return (
        <View style={styles.messageBox}>
          <Text style={styles.messageText}>Unable to load this purchase order.</Text>
          <Pressable onPress={reload} hitSlop={8} accessibilityRole="button">
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <>
        <FullHeightPdf
          path={pdfPath}
          hasError={hasPdfError}
          onError={() => setHasPdfError(true)}
          onRetry={() => setPdfAttempt((attempt) => attempt + 1)}
          errorMessage="Unable to display the purchase order."
        />
        {renderSignatureSection()}
      </>
    );
  };

  const handleDownload = async (): Promise<void> => {
    if (!pdfPath || !purchaseOrder) {
      return;
    }
    const fileName = signedPurchaseOrderFileName(purchaseOrder.name);
    setIsDownloading(true);
    try {
      showSaveResult(await saveCachedDocumentToDevice(pdfPath, fileName), fileName);
    } catch (error) {
      console.error('Unable to save the purchase order:', error);
      Alert.alert('Unable to save document', error instanceof Error && error.message ? error.message : 'Please try again.');
    } finally {
      if (isMountedRef.current) {
        setIsDownloading(false);
      }
    }
  };

  // Just signed here, or opened later from a signed PO's document link: only the signed PDF, on
  // its own page like the document viewer (back on the left, download on the right). A fixed
  // layout, so the PDF viewer owns every scroll and pinch.
  const isPurchaseOrderSigned = !!signedSignature || (!!purchaseOrder && isSigned(purchaseOrder.status));
  if (isPurchaseOrderSigned && purchaseOrder) {
    const canDownload = !!pdfPath && !hasPdfError && !isDownloading;
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <HomeHeader />
        <View style={styles.viewerContainer}>
          <View style={styles.viewerTitleRow}>
            <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back">
              <ArrowLeftIcon size={18} color={welcomeColors.accent} />
            </Pressable>
            <Text style={styles.viewerTitle} numberOfLines={2}>
              {purchaseOrder.name}
            </Text>
            <Pressable
              onPress={handleDownload}
              disabled={!canDownload}
              hitSlop={8}
              style={({ pressed }) => [styles.downloadButton, (pressed || !canDownload) && styles.dimmed]}
              accessibilityRole="button"
              accessibilityLabel={`Download ${purchaseOrder.name}`}
              accessibilityState={{ disabled: !canDownload, busy: isDownloading }}
            >
              {isDownloading ? (
                <ActivityIndicator size="small" color={welcomeColors.cardBackground} />
              ) : (
                <DownloadIcon size={18} color={welcomeColors.cardBackground} />
              )}
            </Pressable>
          </View>
          <View style={styles.pdfWrapper}>
            {hasPdfError ? (
              <View style={styles.messageBox}>
                <Text style={styles.messageText}>Unable to display the purchase order.</Text>
                <Pressable onPress={() => setPdfAttempt((attempt) => attempt + 1)} hitSlop={8} accessibilityRole="button">
                  <Text style={styles.retryText}>Try again</Text>
                </Pressable>
              </View>
            ) : pdfPath ? (
              <ZoomablePdf
                path={pdfPath}
                style={styles.pdf}
                onError={(error) => {
                  console.error('Failed to render the purchase order PDF:', error);
                  setHasPdfError(true);
                }}
              />
            ) : (
              <ActivityIndicator color={welcomeColors.accent} />
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // Not signed yet: one scrolling page, the whole PDF, then the signature
  // section; the scroll view keeps the name field above the keyboard.
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader />
      <KeyboardAwareScrollView contentContainerStyle={styles.container}>
        <View style={styles.titleRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            disabled={isSigning}
            hitSlop={10}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <ChevronRightIcon size={16} color={welcomeColors.textPrimary} />
          </Pressable>
          <View style={styles.iconCircle}>
            <BagIcon size={18} color={welcomeColors.accent} />
          </View>
          <Text style={styles.title} numberOfLines={1}>
            {purchaseOrder?.name ?? ''}
          </Text>
        </View>
        {renderBody()}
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
    paddingBottom: 16,
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: welcomeColors.cardBackground,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: welcomeColors.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  backButton: {
    transform: [{ rotate: '180deg' }],
  },
  iconCircle: {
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
    fontSize: 16,
    color: welcomeColors.textPrimary,
  },
  // The signed PDF's own page (as DocumentViewerScreen).
  viewerContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 12,
  },
  viewerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  viewerTitle: {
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
  signatureSection: {
    marginTop: 6,
  },
  sectionTitle: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 13,
    lineHeight: 18,
    color: welcomeColors.textPrimary,
    marginBottom: 10,
  },
  sectionLabel: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 11,
    lineHeight: 16.5,
    color: welcomeColors.textPrimary,
    marginBottom: 6,
  },
  hintText: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 11,
    color: welcomeColors.textSecondary,
    textAlign: 'center',
    marginBottom: 10,
  },
  savedSignatureCard: {
    borderWidth: 1,
    borderColor: welcomeColors.cardBorder,
    borderRadius: radius.md,
    backgroundColor: welcomeColors.cardBackground,
    padding: 12,
    gap: 8,
  },
  savedSignatureImage: {
    width: '100%',
    height: 80,
  },
  savedSignatureDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: welcomeColors.cardBorder,
    paddingTop: 8,
    gap: 12,
  },
  savedSignatureName: {
    flex: 1,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 13,
    color: welcomeColors.textPrimary,
  },
  savedSignatureDate: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 12,
    color: welcomeColors.textSecondary,
  },
  signButton: {
    marginTop: 2,
  },
  loading: {
    marginTop: 32,
  },
  messageBox: {
    alignItems: 'center',
    gap: 6,
    marginTop: 32,
  },
  messageText: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 13,
    color: welcomeColors.textSecondary,
    textAlign: 'center',
  },
  retryText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 13,
    color: welcomeColors.link,
  },
});
