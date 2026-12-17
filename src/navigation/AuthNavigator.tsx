import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthStackParamList } from './types';
import { ScreenBackground } from '../components/ScreenBackground';
import { WelcomeScreen } from '../screens/WelcomeScreen';
import { SubcontractorLoginScreen } from '../screens/SubcontractorLoginScreen';
import { RegisterSubcontractorScreen } from '../screens/RegisterSubcontractorScreen';
import { WhyVerifyIdentityScreen } from '../screens/WhyVerifyIdentityScreen';
import { EmailAlreadyInUseScreen } from '../screens/EmailAlreadyInUseScreen';
import { IdentityVerificationCompleteScreen } from '../screens/IdentityVerificationCompleteScreen';
import { CompanyDetailsScreen } from '../screens/CompanyDetailsScreen';
import { W9Screen } from '../screens/W9Screen';
import { GeneralLiabilityScreen } from '../screens/GeneralLiabilityScreen';
import { WorkersCompScreen } from '../screens/WorkersCompScreen';
import { MasterSubcontractorAgreementScreen } from '../screens/MasterSubcontractorAgreementScreen';
import { AcceptPolicyTermsScreen } from '../screens/AcceptPolicyTermsScreen';
import { CreatePasswordScreen } from '../screens/CreatePasswordScreen';
import { RegistrationCompleteScreen } from '../screens/RegistrationCompleteScreen';
import { LoginScreen } from '../screens/Auth/LoginScreen';
import { RegisterScreen } from '../screens/Auth/RegisterScreen';
import { ForgotPasswordScreen } from '../screens/Auth/ForgotPasswordScreen';
import { CheckYourEmailScreen } from '../screens/Auth/CheckYourEmailScreen';
import { VerifyResetCodeScreen } from '../screens/Auth/VerifyResetCodeScreen';
import { ChangePasswordScreen } from '../screens/Auth/ChangePasswordScreen';
import { PasswordResetSuccessScreen } from '../screens/Auth/PasswordResetSuccessScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { ContactFormScreen } from '../screens/ContactFormScreen';
import { ContactDetailsScreen } from '../screens/ContactDetailsScreen';
import { PurchaseOrdersScreen } from '../screens/PurchaseOrdersScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { UpdateProfileScreen } from '../screens/UpdateProfileScreen';
import { PurchaseOrderDetailsScreen } from '../screens/PurchaseOrderDetailsScreen';
import { PurchaseOrderSigningScreen } from '../screens/PurchaseOrderSigningScreen';
import { AddPurchaseOrderInvoiceScreen } from '../screens/AddPurchaseOrderInvoiceScreen';
import { AddChangeOrderScreen } from '../screens/AddChangeOrderScreen';
import { ChangeOrderDetailsScreen } from '../screens/ChangeOrderDetailsScreen';
import { ChangeOrderApprovalScreen } from '../screens/ChangeOrderApprovalScreen';
import { ChangeOrderSigningScreen } from '../screens/ChangeOrderSigningScreen';
import { AddChangeOrderItemScreen } from '../screens/AddChangeOrderItemScreen';
import { ModifyPaymentTermsScreen } from '../screens/ModifyPaymentTermsScreen';
import { InvoicesScreen } from '../screens/InvoicesScreen';
import { BidsScreen } from '../screens/BidsScreen';
import { BidDetailsScreen } from '../screens/BidDetailsScreen';
import { AddBidLineItemScreen } from '../screens/AddBidLineItemScreen';
import { CompleteBidScreen } from '../screens/CompleteBidScreen';
import { ProjectsScreen } from '../screens/ProjectsScreen';
import { DocumentsScreen } from '../screens/DocumentsScreen';
import { DocumentDetailsScreen } from '../screens/DocumentDetailsScreen';
import { AddComplianceDocumentScreen } from '../screens/AddComplianceDocumentScreen';
import { SignMasterSubcontractAgreementScreen } from '../screens/SignMasterSubcontractAgreementScreen';
import { DocumentViewerScreen } from '../screens/DocumentViewerScreen';
import { PaymentSettingsScreen } from '../screens/PaymentSettingsScreen';
import { AchInformationScreen } from '../screens/AchInformationScreen';
import { AchFormGeneratedScreen } from '../screens/AchFormGeneratedScreen';
import { AchFormPreviewScreen } from '../screens/AchFormPreviewScreen';
import { ApprovalNeededScreen } from '../screens/ApprovalNeededScreen';
import { TemplatePreviewScreen } from '../screens/TemplatePreviewScreen';

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthNavigator(): React.JSX.Element {
  return (
    <Stack.Navigator
      initialRouteName="Welcome"
      screenOptions={{ headerShown: false }}
      screenLayout={ScreenBackground}
    >
      <Stack.Screen name="Welcome" component={WelcomeScreen} />
      <Stack.Screen name="SubcontractorLogin" component={SubcontractorLoginScreen} />
      <Stack.Screen name="RegisterSubcontractor" component={RegisterSubcontractorScreen} />
      <Stack.Screen name="WhyVerifyIdentity" component={WhyVerifyIdentityScreen} />
      <Stack.Screen name="EmailAlreadyInUse" component={EmailAlreadyInUseScreen} />
      <Stack.Screen name="IdentityVerificationComplete" component={IdentityVerificationCompleteScreen} />
      <Stack.Screen name="CompanyDetails" component={CompanyDetailsScreen} />
      <Stack.Screen name="W9" component={W9Screen} />
      <Stack.Screen name="GeneralLiability" component={GeneralLiabilityScreen} />
      <Stack.Screen name="WorkersComp" component={WorkersCompScreen} />
      <Stack.Screen name="MasterSubcontractorAgreement" component={MasterSubcontractorAgreementScreen} />
      <Stack.Screen name="AcceptPolicyTerms" component={AcceptPolicyTermsScreen} />
      <Stack.Screen name="CreatePassword" component={CreatePasswordScreen} />
      <Stack.Screen name="RegistrationComplete" component={RegistrationCompleteScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="CheckYourEmail" component={CheckYourEmailScreen} />
      <Stack.Screen name="VerifyResetCode" component={VerifyResetCodeScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="PasswordResetSuccess" component={PasswordResetSuccessScreen} />
      <Stack.Screen name="Home" component={HomeScreen} />
      <Stack.Screen name="AddContact" component={ContactFormScreen} />
      <Stack.Screen name="EditContact" component={ContactFormScreen} />
      <Stack.Screen name="ContactDetails" component={ContactDetailsScreen} />
      <Stack.Screen name="PurchaseOrders" component={PurchaseOrdersScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="UpdateProfile" component={UpdateProfileScreen} />
      <Stack.Screen name="PurchaseOrderDetails" component={PurchaseOrderDetailsScreen} />
      <Stack.Screen name="PurchaseOrderSigning" component={PurchaseOrderSigningScreen} />
      <Stack.Screen name="AddPurchaseOrderInvoice" component={AddPurchaseOrderInvoiceScreen} />
      <Stack.Screen name="AddChangeOrder" component={AddChangeOrderScreen} />
      <Stack.Screen name="ChangeOrderDetails" component={ChangeOrderDetailsScreen} />
      <Stack.Screen name="ChangeOrderApproval" component={ChangeOrderApprovalScreen} />
      <Stack.Screen name="ChangeOrderSigning" component={ChangeOrderSigningScreen} />
      <Stack.Screen name="AddChangeOrderItem" component={AddChangeOrderItemScreen} />
      <Stack.Screen name="ModifyPaymentTerms" component={ModifyPaymentTermsScreen} />
      <Stack.Screen name="Invoices" component={InvoicesScreen} />
      <Stack.Screen name="Bids" component={BidsScreen} />
      <Stack.Screen name="BidDetails" component={BidDetailsScreen} />
      <Stack.Screen name="AddBidLineItem" component={AddBidLineItemScreen} />
      <Stack.Screen name="CompleteBid" component={CompleteBidScreen} />
      <Stack.Screen name="Projects" component={ProjectsScreen} />
      <Stack.Screen name="Documents" component={DocumentsScreen} />
      <Stack.Screen name="DocumentDetails" component={DocumentDetailsScreen} />
      <Stack.Screen name="AddComplianceDocument" component={AddComplianceDocumentScreen} />
      <Stack.Screen name="SignMasterSubcontractAgreement" component={SignMasterSubcontractAgreementScreen} />
      <Stack.Screen name="DocumentViewer" component={DocumentViewerScreen} />
      <Stack.Screen name="PaymentSettings" component={PaymentSettingsScreen} />
      <Stack.Screen name="AchInformation" component={AchInformationScreen} />
      <Stack.Screen name="AchFormGenerated" component={AchFormGeneratedScreen} />
      <Stack.Screen name="AchFormPreview" component={AchFormPreviewScreen} />
      <Stack.Screen name="ApprovalNeeded" component={ApprovalNeededScreen} />
      <Stack.Screen name="TemplatePreview" component={TemplatePreviewScreen} />
    </Stack.Navigator>
  );
}
