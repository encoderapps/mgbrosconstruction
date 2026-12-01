import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthCard } from '../components/AuthCard';
import { AuthCardHeader } from '../components/AuthCardHeader';
import { AuthPrimaryButton } from '../components/AuthPrimaryButton';
import { RegistrationProgress } from '../components/RegistrationProgress';
import { DocumentIcon } from '../assets/icons';
import { fontFamily, radius, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
import { ACCEPT_POLICY_TERMS_SECTIONS } from '../constants/legalContent';
import { buildRegistrationData, findMissingRegistrationFields } from '../utils/registrationData';

type Props = NativeStackScreenProps<AuthStackParamList, 'AcceptPolicyTerms'>;

const TOTAL_STEPS = 6;

export function AcceptPolicyTermsScreen({ navigation, route }: Props): React.JSX.Element {
  const handleAccept = (): void => {
    const registrationData = buildRegistrationData(route.params);
    const missingFields = findMissingRegistrationFields(registrationData);
    if (missingFields.length > 0) {
      console.warn('Registration data is incomplete:', missingFields);
    }

    console.log('========== COMPLETE REGISTRATION DATA ==========');
    console.log(JSON.stringify(registrationData, null, 2));
    console.log('================================================');

    navigation.navigate('CreatePassword', route.params);
  };

  return (
    // Like the agreement step: no logo, and the terms fill the screen (they scroll; the screen doesn't).
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <RegistrationProgress totalSteps={TOTAL_STEPS} currentStep={6} />

        <AuthCard style={styles.card}>
          <AuthCardHeader
            icon={<DocumentIcon size={18} color={welcomeColors.accent} />}
            title="Accept Policy Terms"
            subtitle="Please read and accept the terms below."
          />

          <ScrollView
            style={styles.termsBox}
            contentContainerStyle={styles.termsContent}
            nestedScrollEnabled
          >
            {ACCEPT_POLICY_TERMS_SECTIONS.map((section) => (
              <React.Fragment key={section.title}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <Text style={styles.sectionBody}>{section.body}</Text>
              </React.Fragment>
            ))}
          </ScrollView>

          <AuthPrimaryButton title="Accept" onPress={handleAccept} style={styles.acceptButton} />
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
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 12,
  },
  card: {
    flex: 1,
    padding: 10,
  },
  termsBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: welcomeColors.inputBorder,
    borderRadius: radius.md,
    backgroundColor: welcomeColors.inputBackground,
    marginBottom: 14,
  },
  termsContent: {
    padding: 14,
  },
  sectionTitle: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 12,
    color: welcomeColors.textPrimary,
    marginBottom: 4,
  },
  sectionBody: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 11,
    lineHeight: 16,
    color: welcomeColors.textSecondary,
    marginBottom: 12,
  },
  acceptButton: {
    marginTop: 4,
  },
});
