import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { DocumentIcon } from '../assets/icons';
import { fontFamily, welcomeColors } from '../theme';
import { COMPLIANCE_DOCUMENT_INFO } from '../constants/complianceDocuments';
import { ComplianceDocumentFile, ComplianceDocumentType } from '../types/document';
import { getDocumentSummary } from '../utils/complianceDocument';
import { AuthCard } from './AuthCard';

type DocumentFieldsCardProps = {
  type: ComplianceDocumentType;
  /** The copy used for compliance. */
  file: ComplianceDocumentFile;
  /** This file is being opened. */
  isBusy: boolean;
  /** Another file is being opened or saved, so this one waits. */
  isDisabled: boolean;
  /** Opens the file in the viewer, which has back and download buttons. */
  onOpen: (file: ComplianceDocumentFile) => void;
};

/**
 * The details entered for the document on file: a W9's Federal Tax
 * Classification, Tax Identification Number and W9 Signed Date; a
 * certificate's insurer, policy number and dates. Its file name, in blue,
 * opens the PDF.
 */
export function DocumentFieldsCard({ type, file, isBusy, isDisabled, onOpen }: DocumentFieldsCardProps): React.JSX.Element {
  const rows = getDocumentSummary(type, file);
  const hasFile = !!file.contentBase64;

  return (
    <AuthCard style={styles.card}>
      <Text style={styles.heading}>{COMPLIANCE_DOCUMENT_INFO[type].title} Details</Text>
      {rows.map((row, index) => (
        <View key={row.label} style={[styles.row, index > 0 && styles.divided]}>
          <Text style={styles.label}>{row.label}</Text>
          <Text style={styles.value}>{row.value}</Text>
        </View>
      ))}
      {hasFile && (
        <Pressable
          onPress={() => onOpen(file)}
          disabled={isDisabled}
          hitSlop={4}
          style={({ pressed }) => [styles.fileLink, (pressed || isDisabled) && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`Open ${file.fileName}`}
          accessibilityState={{ disabled: isDisabled, busy: isBusy }}
        >
          {isBusy ? (
            <ActivityIndicator size="small" color={welcomeColors.link} />
          ) : (
            <DocumentIcon size={14} color={welcomeColors.link} />
          )}
          <Text style={styles.fileLinkText} numberOfLines={1}>
            {file.fileName}
          </Text>
        </Pressable>
      )}
    </AuthCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 2,
  },
  heading: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 15,
    color: welcomeColors.textPrimary,
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    paddingVertical: 8,
    gap: 12,
  },
  divided: {
    borderTopWidth: 1,
    borderTopColor: welcomeColors.cardBorder,
  },
  label: {
    flex: 1,
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 12,
    color: welcomeColors.textSecondary,
  },
  value: {
    flex: 1.2,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    fontSize: 12,
    color: welcomeColors.textPrimary,
  },
  fileLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: welcomeColors.cardBorder,
    marginTop: 2,
  },
  fileLinkText: {
    flexShrink: 1,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    fontSize: 13,
    color: welcomeColors.link,
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.6,
  },
});
