import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthPrimaryButton } from '../components/AuthPrimaryButton';
import { FullHeightPdf } from '../components/FullHeightPdf';
import { HomeHeader } from '../components/HomeHeader';
import { LoadStateMessage } from '../components/LoadStateMessage';
import { ScreenTitleBar } from '../components/ScreenTitleBar';
import { SignatureOnFileCard } from '../components/SignatureOnFileCard';
import { ZoomablePdf } from '../components/ZoomablePdf';
import { ArrowLeftIcon, DownloadIcon } from '../assets/icons';
import { fontFamily, radius, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { useAchFormDetails } from '../hooks/useAchFormDetails';
import { useBlockBackWhile } from '../hooks/useBlockBackWhile';
import { showSaveResult } from '../hooks/useDocumentFileActions';
import { usePdfFile } from '../hooks/usePdfFile';
import { achFormFileName, generateAchFormPdf } from '../services/achFormPdfService';
import { rememberAchFormSigned } from '../services/achFormSignatureStore';
import { saveCachedDocumentToDevice } from '../services/documentFileService';
import { todayDateString } from '../utils/dateValidation';

type Props = NativeStackScreenProps<AuthStackParamList, 'AchFormPreview'>;

/**
 * The ACH form, like a change order's signing screen. Until it's signed: the
 * form as a PDF with the Authorized Signature, Printed Name and Date left
 * blank, then the subcontractor's registration (MSA) signature with their name
 * and today's date, and Sign. Once signed (here, or earlier on this device for
 * these bank details): the signed PDF full screen, with back on the left and
 * download on the right, like the document viewer.
 */
export function AchFormPreviewScreen({ navigation, route }: Props): React.JSX.Element {
  const { ach } = route.params;
  const company = useSubcontractorSession().company;
  const { data: details, status, reload } = useAchFormDetails(ach);
  // Set once it's signed here; else the date it was signed before, if it was.
  const [signedHereDate, setSignedHereDate] = useState<string | null>(null);
  const signedDate = signedHereDate ?? details?.signedDate ?? null;
  const [isSigning, setIsSigning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [hasGenerateError, setHasGenerateError] = useState(false);
  const [generateAttempt, setGenerateAttempt] = useState(0);
  // Leaving mid-signing would lose the result.
  useBlockBackWhile(isSigning);

  const companyName = company?.name ?? '';
  const isSigned = !!signedDate && !!details?.signature;
  const fileName = `${isSigned ? 'Signed ' : ''}${achFormFileName(companyName)}`;

  // The form as it stands: blank signature lines until it's signed, then signed and dated.
  useEffect(() => {
    if (!company || !details) {
      return;
    }
    let isCancelled = false;
    setHasGenerateError(false);
    setPdfBase64(null);
    generateAchFormPdf({
      company,
      ach,
      taxId: details.taxId,
      signedBy: signedDate && details.signature ? { signature: details.signature, date: signedDate } : null,
    })
      .then((base64) => {
        if (!isCancelled) {
          setPdfBase64(base64);
        }
      })
      .catch((error) => {
        console.error('Failed to generate the ACH form:', error);
        if (!isCancelled) {
          setHasGenerateError(true);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [company, ach, details, signedDate, generateAttempt]);

  const pdfFile = usePdfFile(fileName, pdfBase64);
  const hasPdfError = hasGenerateError || pdfFile.hasError;
  const retryPdf = (): void => {
    pdfFile.retry();
    setGenerateAttempt((attempt) => attempt + 1);
  };

  // Kept in a ref so the error handler stays stable and the PDF viewer isn't reloaded on re-render.
  const setPdfErrorRef = useRef(pdfFile.setError);
  setPdfErrorRef.current = pdfFile.setError;
  const handleSignedPdfError = useCallback((error: object) => {
    console.error('Failed to render the signed ACH form:', error);
    setPdfErrorRef.current();
  }, []);

  const handleSign = async (): Promise<void> => {
    if (isSigning) {
      return;
    }
    if (!company) {
      Alert.alert('Unable to sign', 'Your session has expired. Please log in again.');
      return;
    }
    setIsSigning(true);
    try {
      const date = todayDateString();
      await rememberAchFormSigned(company.accountId, ach, date);
      setSignedHereDate(date);
    } catch (error) {
      console.error('Unable to sign the ACH form:', error);
      Alert.alert('Unable to sign', 'Please try again.');
    } finally {
      setIsSigning(false);
    }
  };

  const handleDownload = async (): Promise<void> => {
    if (!pdfFile.path) {
      return;
    }
    setIsSaving(true);
    try {
      showSaveResult(await saveCachedDocumentToDevice(pdfFile.path, fileName), fileName);
    } catch (error) {
      console.error('Unable to save the ACH form:', error);
      Alert.alert('Unable to save document', error instanceof Error && error.message ? error.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isSigned) {
    const canDownload = !!pdfFile.path && !hasPdfError && !isSaving;
    // A fixed (non-scrolling) layout, so the PDF viewer owns every pinch, pan and scroll gesture.
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <HomeHeader />
        <View style={styles.signedContainer}>
          <View style={styles.titleRow}>
            <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back">
              <ArrowLeftIcon size={18} color={welcomeColors.accent} />
            </Pressable>
            <Text style={styles.signedTitle} numberOfLines={1} accessibilityRole="header">
              Signed ACH Form
            </Text>
            <Pressable
              onPress={handleDownload}
              disabled={!canDownload}
              hitSlop={8}
              style={({ pressed }) => [styles.downloadButton, (pressed || !canDownload) && styles.dimmed]}
              accessibilityRole="button"
              accessibilityLabel="Download signed ACH form"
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
            {hasPdfError ? (
              <LoadStateMessage state="error" message="Unable to display the ACH form." onRetry={retryPdf} />
            ) : pdfFile.path ? (
              <ZoomablePdf path={pdfFile.path} style={styles.pdf} onError={handleSignedPdfError} />
            ) : (
              <ActivityIndicator color={welcomeColors.accent} />
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const renderSignatureSection = (): React.JSX.Element => {
    const signature = details?.signature;
    if (!signature) {
      return (
        <Text style={styles.hintText}>
          Your signature is not on file, so this ACH form can’t be signed in the app yet. Please contact MG Bros.
        </Text>
      );
    }
    return (
      <>
        <View style={styles.signatureSection}>
          <Text style={styles.sectionTitle}>Your Signature</Text>
          <SignatureOnFileCard name={signature.name} imageBase64={signature.imageBase64} date={todayDateString()} />
          <Text style={styles.hintText}>This is the signature you created when you signed the MSA.</Text>
        </View>
        <AuthPrimaryButton title={isSigning ? 'Signing...' : 'Sign'} onPress={handleSign} disabled={isSigning} />
      </>
    );
  };

  const renderBody = (): React.JSX.Element => {
    if (details) {
      return (
        <>
          <FullHeightPdf
            path={pdfFile.path}
            hasError={hasPdfError}
            onError={pdfFile.setError}
            onRetry={retryPdf}
            errorMessage="Unable to display the ACH form."
          />
          {renderSignatureSection()}
        </>
      );
    }
    if (status === 'error') {
      return <LoadStateMessage state="error" message="Unable to create the ACH form." onRetry={reload} />;
    }
    return <LoadStateMessage state="loading" />;
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader />
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <ScreenTitleBar title="ACH Form" onBackPress={() => navigation.goBack()} backDisabled={isSigning} />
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
