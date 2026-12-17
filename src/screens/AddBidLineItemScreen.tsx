import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthCard } from '../components/AuthCard';
import { AuthPrimaryButton } from '../components/AuthPrimaryButton';
import { HomeHeader } from '../components/HomeHeader';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { LoginInput } from '../components/LoginInput';
import { ArrowLeftIcon } from '../assets/icons';
import { fontFamily, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { useBlockBackWhile } from '../hooks/useBlockBackWhile';
import { addBidLineItem, updateBidLineItem } from '../services/bidService';
import { MAX_CURRENCY_AMOUNT, parseCurrencyInput, sanitizeCurrencyInput } from '../utils/currencyInput';
import { formatCurrency } from '../utils/formatCurrency';

type Props = NativeStackScreenProps<AuthStackParamList, 'AddBidLineItem'>;

const DESCRIPTION_MAX_LENGTH = 255;
/** Room for MAX_CURRENCY_AMOUNT as typed: "99999999.99". */
const AMOUNT_MAX_LENGTH = 11;

/**
 * "+ Add Line Item" on Bid Details: a description and an amount, saved to the
 * bid. Opened with a lineItem (its edit button), it edits that item instead.
 * Back on save.
 */
export function AddBidLineItemScreen({ navigation, route }: Props): React.JSX.Element {
  const { bidId, bidNumber, lineItem } = route.params;
  const isEditing = !!lineItem;
  const accountId = useSubcontractorSession().company?.accountId;
  const [description, setDescription] = useState(lineItem?.description ?? '');
  // Shown as typed, e.g. 25000 → "25000", 250.5 → "250.50".
  const [amountText, setAmountText] = useState(() =>
    lineItem ? (Number.isInteger(lineItem.amount) ? String(lineItem.amount) : lineItem.amount.toFixed(2)) : '',
  );
  const [isSaving, setIsSaving] = useState(false);
  // Leaving mid-save would lose the result (and goBack would then pop Bid Details instead).
  useBlockBackWhile(isSaving);

  const handleSave = async (): Promise<void> => {
    if (!description.trim()) {
      Alert.alert('Missing description', 'Please enter a description for this line item.');
      return;
    }
    const amount = parseCurrencyInput(amountText);
    if (amount === null) {
      Alert.alert(
        'Invalid amount',
        `Please enter an amount greater than $0 and no more than ${formatCurrency(MAX_CURRENCY_AMOUNT, true)}.`,
      );
      return;
    }
    if (!accountId) {
      Alert.alert('Unable to save line item', 'Your account could not be found. Please log in again.');
      return;
    }

    setIsSaving(true);
    try {
      const item = { description: description.trim(), amount };
      if (lineItem) {
        await updateBidLineItem(accountId, bidId, lineItem.id, item);
      } else {
        await addBidLineItem(accountId, bidId, item);
      }
      // Bid Details reloads when it's shown again, so the change appears there.
      navigation.goBack();
    } catch (error) {
      setIsSaving(false);
      Alert.alert('Unable to save line item', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader />
      <KeyboardAwareScrollView contentContainerStyle={styles.container}>
        <Pressable
          onPress={() => navigation.goBack()}
          disabled={isSaving}
          hitSlop={10}
          style={[styles.backButton, isSaving && styles.backDisabled]}
          accessibilityRole="button"
          accessibilityLabel="Back to Bid Details"
          accessibilityState={{ disabled: isSaving }}
        >
          <ArrowLeftIcon size={18} color={welcomeColors.textPrimary} />
          <Text style={styles.backText}>Bid Details</Text>
        </Pressable>
        <AuthCard style={styles.card}>
          <Text style={styles.bidNumber}>{bidNumber}</Text>
          <Text style={styles.title} accessibilityRole="header">
            {isEditing ? 'Edit Line Item' : 'Add Line Item'}
          </Text>
          <LoginInput
            label="Description"
            required
            placeholder="Enter description"
            value={description}
            onChangeText={setDescription}
            autoCapitalize="sentences"
            maxLength={DESCRIPTION_MAX_LENGTH}
            editable={!isSaving}
          />
          <LoginInput
            label="Amount (Price)"
            required
            placeholder="Enter amount"
            value={amountText}
            onChangeText={(text) => setAmountText(sanitizeCurrencyInput(text))}
            keyboardType="decimal-pad"
            leftIcon={<Text style={styles.currencySymbol}>$</Text>}
            maxLength={AMOUNT_MAX_LENGTH}
            editable={!isSaving}
          />
          <AuthPrimaryButton
            title={isSaving ? 'Saving…' : isEditing ? 'Update Line Item' : 'Save Line Item'}
            onPress={handleSave}
            disabled={isSaving}
            style={styles.saveButton}
          />
        </AuthCard>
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
  // Same as the Upload Document screen's back button.
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
  },
  backDisabled: {
    opacity: 0.5,
  },
  backText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 15,
    color: welcomeColors.textPrimary,
  },
  card: {
    paddingTop: 12,
  },
  // Room between the title bar and the first field.
  // A plain heading, not the filled title bar, so it doesn't read as a button.
  title: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 16,
    color: welcomeColors.textPrimary,
    marginBottom: 16,
  },
  bidNumber: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 12,
    color: welcomeColors.textSecondary,
    marginBottom: 12,
  },
  currencySymbol: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 14,
    color: welcomeColors.textPrimary,
  },
  saveButton: {
    marginTop: 10,
  },
});
