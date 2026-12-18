import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthCard } from '../components/AuthCard';
import { HomeHeader } from '../components/HomeHeader';
import { LoadStateMessage } from '../components/LoadStateMessage';
import { ZoomablePdf } from '../components/ZoomablePdf';
import { ArrowLeftIcon, DownloadIcon } from '../assets/icons';
import { fontFamily, radius, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { useAchFormFile } from '../hooks/useAchFormFile';
import { showSaveResult } from '../hooks/useDocumentFileActions';
import { saveCachedDocumentToDevice } from '../services/documentFileService';

type Props = NativeStackScreenProps<AuthStackParamList, 'AchFormPreview'>;

/**
 * The ACH form as a PDF (pinch or double-tap to zoom), shown after Save &
 * Generate ACH Form: the company and bank details, signed and dated. Back on
 * the top left, download on the top right, like the document viewer.
 */
export function AchFormPreviewScreen({ navigation, route }: Props): React.JSX.Element {
  const { ach } = route.params;
  const { data: file, status, reload } = useAchFormFile(ach);
  const [hasRenderError, setHasRenderError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const canDownload = !!file && !hasRenderError && !isSaving;

  const handleDownload = async (): Promise<void> => {
    if (!file) {
      return;
    }
    setIsSaving(true);
    try {
      showSaveResult(await saveCachedDocumentToDevice(file.path, file.fileName), file.fileName);
    } catch (error) {
      console.error('Unable to save the ACH form:', error);
      Alert.alert('Unable to save document', error instanceof Error && error.message ? error.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePdfError = useCallback((error: object) => {
    console.error('Failed to render the ACH form:', error);
    setHasRenderError(true);
  }, []);

  const renderPdf = (): React.JSX.Element => {
    if (file && !hasRenderError) {
      return <ZoomablePdf path={file.path} style={styles.pdf} onError={handlePdfError} />;
    }
    if (status === 'error' || hasRenderError) {
      return (
        <LoadStateMessage
          state="error"
          message="Unable to create the ACH form."
          onRetry={() => {
            setHasRenderError(false);
            reload();
          }}
        />
      );
    }
    return <LoadStateMessage state="loading" />;
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader />
      {/* A fixed (non-scrolling) layout, so the PDF owns every pinch, pan and scroll gesture. */}
      <View style={styles.container}>
        <View style={styles.titleRow}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back">
            <ArrowLeftIcon size={18} color={welcomeColors.accent} />
          </Pressable>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            ACH Form
          </Text>
          <Pressable
            onPress={handleDownload}
            disabled={!canDownload}
            hitSlop={8}
            style={({ pressed }) => [styles.downloadButton, (pressed || !canDownload) && styles.dimmed]}
            accessibilityRole="button"
            accessibilityLabel="Download ACH form"
            accessibilityState={{ disabled: !canDownload, busy: isSaving }}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color={welcomeColors.cardBackground} />
            ) : (
              <DownloadIcon size={18} color={welcomeColors.cardBackground} />
            )}
          </Pressable>
        </View>

        <AuthCard style={styles.pdfCard}>{renderPdf()}</AuthCard>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: welcomeColors.background,
  },
  container: {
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
  title: {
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
  pdfCard: {
    flex: 1,
    padding: 0,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  pdf: {
    flex: 1,
    width: '100%',
    backgroundColor: welcomeColors.cardBackground,
    borderRadius: radius.md,
  },
});
