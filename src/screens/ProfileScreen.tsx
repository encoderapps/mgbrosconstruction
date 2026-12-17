import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthPrimaryButton } from '../components/AuthPrimaryButton';
import { getContactDisplayName } from '../components/ContactsSection';
import { DeleteAccountModal } from '../components/DeleteAccountModal';
import { HomeHeader } from '../components/HomeHeader';
import { ChevronRightIcon } from '../assets/icons';
import { fontFamily, portalColors, radius, shadows, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { EMPTY_VALUE } from '../constants/display';
import { useContacts } from '../context/ContactsContext';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { useLogout } from '../hooks/useLogout';
import { useRefreshOnReturn } from '../hooks/useRefreshOnReturn';
import { deleteSubcontractorAccount } from '../services/deleteAccountService';
import { fetchProfile } from '../services/profileService';
import { formatPhoneNumber } from '../utils/formatPhoneNumber';
import { getInitials } from '../utils/signature';

type Props = NativeStackScreenProps<AuthStackParamList, 'Profile'>;


/** The user icon in the header opens this: the logged-in subcontractor's details. */
export function ProfileScreen({ navigation }: Props): React.JSX.Element {
  const { company } = useSubcontractorSession();
  const { contacts } = useContacts();
  const { confirmLogout, logout } = useLogout();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const accountId = company?.accountId;
  // The profile API (GET /getprofile/{accountId}); reloaded when coming back from Update Profile.
  const loadProfile = useCallback(() => fetchProfile(accountId ?? ''), [accountId]);
  const { data: profile, status, reload, refresh } = useAsyncResource(accountId ? loadProfile : null);
  useRefreshOnReturn(refresh);
  // The login response has no contact id: the user's own contact is the one with their login email.
  const loginEmail = company?.email?.trim().toLowerCase() ?? '';
  const ownContact = loginEmail ? contacts.find((contact) => contact.email.toLowerCase() === loginEmail) : undefined;
  // The profile API has no person's name: the contact's name when found, else the company's.
  const companyName = profile?.company || company?.name || '';
  const name = (ownContact && getContactDisplayName(ownContact)) || companyName;
  const phone = profile?.phone || company?.phone;

  // The profile API's values; the login response's until it loads (or if it fails).
  const infoRows = [
    { label: 'Email', value: profile?.email || company?.email },
    { label: 'Phone', value: phone && formatPhoneNumber(phone) },
    { label: 'Company', value: companyName },
    { label: 'Address', value: profile?.companyAddress || company?.address },
  ];

  // Saved with the update profile API (PATCH /updateprofile/{accountId}).
  const handleUpdateProfile = (): void => {
    if (profile) {
      navigation.navigate('UpdateProfile', { profile });
      return;
    }
    Alert.alert(
      'Unable to update profile',
      status === 'error' || !accountId
        ? 'Your profile could not be loaded. Please try again.'
        : 'Your profile is still loading. Please try again in a moment.',
    );
    if (status === 'error') {
      reload();
    }
  };

  const handleLogout = (): void => confirmLogout();

  const handleDeleteProfile = (): void => {
    if (!company?.email) {
      Alert.alert('Unable to delete account', 'Your account could not be found. Please log in again.');
      return;
    }
    setIsDeleteOpen(true);
  };

  // The API checks the password; a wrong one rejects and the modal shows its message.
  const deleteAccount = async (password: string): Promise<void> => {
    const message = await deleteSubcontractorAccount(company?.email ?? '', password);
    setIsDeleteOpen(false);
    // The account is gone, so OK logs the user out (the alert can't be dismissed any other way).
    Alert.alert('Account Deleted', message, [{ text: 'OK', onPress: logout }], { cancelable: false });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader active="profile" />
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.titleRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={10}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <ChevronRightIcon size={16} color={welcomeColors.textPrimary} />
          </Pressable>
          <Text style={styles.title}>Profile</Text>
        </View>

        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(name) || '?'}</Text>
          </View>
          <Text style={styles.name}>{name || EMPTY_VALUE}</Text>
          <Text style={styles.role}>Subcontractor</Text>
        </View>

        {status === 'loading' && !profile && (
          <ActivityIndicator style={styles.loading} color={welcomeColors.loginButton} />
        )}
        {status === 'error' && !profile && (
          <Pressable onPress={reload} accessibilityRole="button" style={styles.errorRow}>
            <Text style={styles.errorText}>Unable to load your latest profile. Tap to retry.</Text>
          </Pressable>
        )}

        <View style={styles.infoCard}>
          {infoRows.map((row, index) => (
            <View key={row.label} style={[styles.infoRow, index > 0 && styles.infoRowDivider]}>
              <Text style={styles.infoLabel}>{row.label}</Text>
              <Text style={styles.infoValue}>{row.value || EMPTY_VALUE}</Text>
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          <AuthPrimaryButton title="Update Profile" onPress={handleUpdateProfile} />
          <Pressable
            onPress={handleLogout}
            style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.logoutText}>Logout</Text>
          </Pressable>
          <Pressable
            onPress={handleDeleteProfile}
            style={({ pressed }) => [styles.outlineButton, styles.deleteButton, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.deleteText}>Delete Profile</Text>
          </Pressable>
        </View>
        <DeleteAccountModal
          visible={isDeleteOpen}
          email={company?.email ?? ''}
          onConfirm={deleteAccount}
          onClose={() => setIsDeleteOpen(false)}
        />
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
    paddingTop: 16,
    paddingBottom: 24,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backButton: {
    transform: [{ rotate: '180deg' }],
  },
  title: {
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    fontSize: 18,
    color: welcomeColors.textPrimary,
  },
  profile: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 18,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: welcomeColors.loginButton,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 26,
    color: welcomeColors.cardBackground,
  },
  name: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 17,
    color: welcomeColors.textPrimary,
  },
  role: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 13,
    color: welcomeColors.textSecondary,
    marginTop: 2,
  },
  loading: {
    marginBottom: 12,
  },
  errorRow: {
    marginBottom: 12,
    alignItems: 'center',
  },
  errorText: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 13,
    color: portalColors.danger,
    textAlign: 'center',
  },
  infoCard: {
    backgroundColor: welcomeColors.cardBackground,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    ...shadows.sm,
  },
  infoRow: {
    paddingVertical: 10,
    gap: 3,
  },
  infoRowDivider: {
    borderTopWidth: 1,
    borderTopColor: welcomeColors.cardBorder,
  },
  infoLabel: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 11,
    color: welcomeColors.textSecondary,
  },
  infoValue: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 13,
    color: welcomeColors.textPrimary,
  },
  actions: {
    gap: 12,
    marginTop: 32,
  },
  outlineButton: {
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: welcomeColors.loginButton,
    backgroundColor: welcomeColors.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 15,
    color: welcomeColors.loginButton,
  },
  deleteButton: {
    borderColor: portalColors.danger,
  },
  deleteText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 15,
    color: portalColors.danger,
  },
  pressed: {
    opacity: 0.85,
  },
});
