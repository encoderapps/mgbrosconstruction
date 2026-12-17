import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthCard } from '../components/AuthCard';
import { AuthPrimaryButton } from '../components/AuthPrimaryButton';
import { HomeHeader } from '../components/HomeHeader';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { LoginInput } from '../components/LoginInput';
import { SelectInput } from '../components/SelectInput';
import { ChevronRightIcon } from '../assets/icons';
import { fontFamily, radius, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { US_STATE_CODES, formatUsStateOption } from '../constants/usStates';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { useBlockBackWhile } from '../hooks/useBlockBackWhile';
import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { updateProfile } from '../services/profileService';
import { isValidZipCode, splitCompanyAddress, toUsStateName } from '../utils/address';
import { findMissingRequiredField, isValidEmail } from '../utils/formValidation';

type Props = NativeStackScreenProps<AuthStackParamList, 'UpdateProfile'>;

const DEFAULT_COUNTRY = 'United States';

/** Profile → Update Profile: the company's email, phone, name and address (PATCH /updateprofile). */
export function UpdateProfileScreen({ navigation, route }: Props): React.JSX.Element {
  const { profile } = route.params;
  const { company, setCompany } = useSubcontractorSession();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const [initialAddress] = useState(() => splitCompanyAddress(profile.companyAddress));
  const [companyName, setCompanyName] = useState(profile.company);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [street, setStreet] = useState(initialAddress.street);
  const [city, setCity] = useState(initialAddress.city);
  const [addressState, setAddressState] = useState(initialAddress.state);
  const [zipCode, setZipCode] = useState(initialAddress.zipCode);
  const [country, setCountry] = useState(initialAddress.country || DEFAULT_COUNTRY);
  const [isSaving, setIsSaving] = useState(false);
  useBlockBackWhile(isSaving);

  const handleSave = async (): Promise<void> => {
    const missingField = findMissingRequiredField([
      { value: companyName, title: 'Missing company name', message: 'Please enter the company name.' },
      { value: email, title: 'Missing email', message: 'Please enter the email address.' },
    ]);
    if (missingField) {
      Alert.alert(missingField.title, missingField.message);
      return;
    }
    if (!isValidEmail(email)) {
      Alert.alert('Invalid email', 'Please enter a valid email address.');
      return;
    }
    if (zipCode.trim() && !isValidZipCode(zipCode)) {
      Alert.alert('Invalid zip code', 'Please enter a valid 5-digit zip code.');
      return;
    }

    setIsSaving(true);
    try {
      const { profile: saved, message } = await updateProfile(profile.accountId, {
        email: email.trim(),
        phone: phone.trim(),
        company: companyName.trim(),
        companyAddress: {
          street: street.trim(),
          city: city.trim(),
          state: addressState ? toUsStateName(addressState) : '',
          postalCode: zipCode.trim(),
          country: country.trim(),
        },
      });
      // Keep the session (header, PDFs, contact matching) in step with what was saved.
      if (company) {
        setCompany({
          ...company,
          name: saved.company || company.name,
          email: saved.email || company.email,
          phone: saved.phone || company.phone,
          address: saved.companyAddress || company.address,
        });
      }
      // Profile reloads from the API when it's shown again.
      Alert.alert('Profile Updated', message, [{ text: 'OK', onPress: () => navigation.goBack() }], {
        cancelable: false,
      });
    } catch (error) {
      Alert.alert('Unable to update profile', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Like Edit Contact: the form scrolls inside the card, lifted above the keyboard.
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader active="profile" />
      <View
        style={[
          styles.container,
          keyboardHeight > 0 && { paddingBottom: 16 + Math.max(0, keyboardHeight - insets.bottom) },
        ]}
      >
        <View style={styles.titleRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            disabled={isSaving}
            hitSlop={10}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <ChevronRightIcon size={18} color={welcomeColors.textPrimary} />
          </Pressable>
          <Text style={styles.title}>Update Profile</Text>
        </View>

        <AuthCard style={styles.card}>
          <KeyboardAwareScrollView
            style={styles.form}
            contentContainerStyle={styles.formContent}
            showsVerticalScrollIndicator
            padForKeyboard={false}
          >
            <LoginInput
              label="Company Name"
              placeholder="Enter company name"
              value={companyName}
              onChangeText={setCompanyName}
              autoCapitalize="words"
            />
            <LoginInput
              label="Email"
              placeholder="Enter email address"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <LoginInput
              label="Phone"
              placeholder="Enter phone number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />
            <LoginInput
              label="Street Address"
              placeholder="Enter street address"
              value={street}
              onChangeText={setStreet}
              autoCapitalize="words"
            />
            <LoginInput
              label="City"
              placeholder="Enter city"
              value={city}
              onChangeText={setCity}
              autoCapitalize="words"
            />
            <SelectInput
              label="State"
              placeholder="Select state"
              value={addressState}
              options={US_STATE_CODES}
              formatOption={formatUsStateOption}
              onSelect={setAddressState}
            />
            <LoginInput
              label="Zip Code"
              placeholder="Enter zip code"
              value={zipCode}
              onChangeText={(text) => setZipCode(text.replace(/\D/g, ''))}
              keyboardType="number-pad"
              maxLength={5}
            />
            <LoginInput
              label="Country"
              placeholder="Enter country"
              value={country}
              onChangeText={setCountry}
              autoCapitalize="words"
            />
          </KeyboardAwareScrollView>

          <View style={styles.buttonRow}>
            <Pressable
              onPress={() => navigation.goBack()}
              disabled={isSaving}
              style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>
            <AuthPrimaryButton
              title={isSaving ? 'Saving...' : 'Update Profile'}
              onPress={handleSave}
              disabled={isSaving}
              style={styles.saveButton}
            />
          </View>
        </AuthCard>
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
    paddingBottom: 24,
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    transform: [{ rotate: '180deg' }],
  },
  title: {
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    fontSize: 20,
    color: welcomeColors.textPrimary,
  },
  card: {
    flex: 1,
  },
  form: {
    flex: 1,
  },
  formContent: {
    paddingBottom: 4,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  cancelButton: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: welcomeColors.loginButton,
    backgroundColor: welcomeColors.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 22.5,
    color: welcomeColors.loginButton,
  },
  pressed: {
    opacity: 0.85,
  },
  saveButton: {
    flex: 1,
  },
});
