import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthCard } from '../components/AuthCard';
import { HomeHeader } from '../components/HomeHeader';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { LoginInput } from '../components/LoginInput';
import { SelectInput } from '../components/SelectInput';
import { ChevronRightIcon } from '../assets/icons';
import { fontFamily, radius, welcomeColors } from '../theme';
import { AuthStackParamList } from '../navigation/types';
// SERVICE_ITEM_CATEGORIES and SERVICE_ITEM_OPTIONS were used by the Service Item and
// Category fields; Service Item is hidden and Category now comes from GET /accountcategories.
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { useBlockBackWhile } from '../hooks/useBlockBackWhile';
import { addJobChangeOrderItem, addMyJobChangeOrderItem, fetchAccountCategories } from '../services/changeOrderService';
import { AccountCategory, ChangeOrderSummary } from '../types/changeOrder';
import { changeOrderKind } from '../utils/changeOrder';
import { MAX_CURRENCY_AMOUNT, parseCurrencyInput, sanitizeCurrencyInput } from '../utils/currencyInput';
import { formatCurrency } from '../utils/formatCurrency';

type Props = NativeStackScreenProps<AuthStackParamList, 'AddChangeOrderItem'>;

const DESCRIPTION_MAX_LENGTH = 255;
/** Room for MAX_CURRENCY_AMOUNT as typed: "99999999.99". */
const NUMBER_MAX_LENGTH = 11;

const INVALID_AMOUNT_MESSAGE = `greater than $0 and no more than ${formatCurrency(MAX_CURRENCY_AMOUNT, true)}`;

// Used by the Markup field, which is hidden for now.
// /** Like parseCurrencyInput, but 0 (and empty) is allowed: a markup can be nothing. */
// function parseMarkupInput(text: string): number | null {
//   const trimmed = text.trim();
//   if (!trimmed || /^0*(\.0*)?$/.test(trimmed)) {
//     return 0;
//   }
//   return parseCurrencyInput(trimmed);
// }

// The Product picklist on a "Job Change Order" line item. Hidden for now: every item is sent as "Service".
// const PRODUCT_OPTIONS = ['Product', 'Service'];
const DEFAULT_PRODUCT = 'Service';

interface FormProps {
  accountId: string | undefined;
  poId: string;
  changeOrder: ChangeOrderSummary;
  isSaving: boolean;
  setIsSaving: (isSaving: boolean) => void;
  onDone: () => void;
  onCancel: () => void;
}

/** Runs a save: blocks the form meanwhile, goes back when done, shows any error. */
async function submit(props: FormProps, save: (accountId: string) => Promise<unknown>): Promise<void> {
  if (!props.accountId) {
    Alert.alert('Unable to save line item', 'Your account could not be found. Please log in again.');
    return;
  }
  props.setIsSaving(true);
  try {
    await save(props.accountId);
    // The change order screen reloads when it's shown again, so the new item appears there.
    props.onDone();
  } catch (error) {
    props.setIsSaving(false);
    Alert.alert('Unable to save line item', error instanceof Error ? error.message : 'Please try again.');
  }
}

/**
 * "+ Add Line Item" on a change order. The form depends on the change order's
 * source: a "Change Order" (from the job) takes a service item, category,
 * product, description, markup, cost and PO cost; a "My Change Order" a
 * description and an amount. Back on save.
 */
export function AddChangeOrderItemScreen({ navigation, route }: Props): React.JSX.Element {
  const { poId, changeOrder } = route.params;
  const accountId = useSubcontractorSession().company?.accountId;
  const [isSaving, setIsSaving] = useState(false);
  // Leaving mid-save would lose the result (and goBack would then pop the change order instead).
  useBlockBackWhile(isSaving);

  const formProps: FormProps = {
    accountId,
    poId,
    changeOrder,
    isSaving,
    setIsSaving,
    onDone: () => navigation.goBack(),
    onCancel: () => navigation.goBack(),
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HomeHeader />
      <KeyboardAwareScrollView contentContainerStyle={styles.container}>
        <View style={styles.titleRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            disabled={isSaving}
            hitSlop={10}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
            accessibilityState={{ disabled: isSaving }}
          >
            <ChevronRightIcon size={18} color={welcomeColors.textPrimary} />
          </Pressable>
          <Text style={styles.title} accessibilityRole="header">
            Add Line Item
          </Text>
          <Text style={styles.subtitle}>{changeOrder.name}</Text>
        </View>

        <AuthCard>
          {changeOrderKind(changeOrder.source) === 'jobChangeOrder' ? (
            <JobChangeOrderItemForm {...formProps} />
          ) : (
            <MyChangeOrderItemForm {...formProps} />
          )}
        </AuthCard>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

/**
 * Category, Description and Amount (sent as the PO cost). The categories
 * come from GET /accountcategories for this change order, and the chosen one's
 * service item is sent with it. Service Item, Product, Markup and Cost are
 * hidden for now: Product is always "Service", and Markup and Cost are 0.
 */
function JobChangeOrderItemForm(props: FormProps): React.JSX.Element {
  const { poId, changeOrder, isSaving } = props;
  // Product is hidden for now; it keeps this value. The service item is the chosen category's.
  const categoryField = useCategoryField(changeOrder.id);
  const { category, isCategoryRequired } = categoryField;
  const product = DEFAULT_PRODUCT;
  const [description, setDescription] = useState('');
  // Markup and Cost are hidden for now; 0 is sent for both.
  // const [markupText, setMarkupText] = useState('');
  // const [costText, setCostText] = useState('');
  const [poCostText, setPoCostText] = useState('');

  const serviceItem = categoryField.selected?.serviceItem ?? '';

  // Used by the Service Item field, which is hidden for now.
  // const handleSelectServiceItem = (value: string): void => {
  //   setServiceItem(value);
  //   // A category picked for the previous service item may not belong to the new one.
  //   if (!SERVICE_ITEM_CATEGORIES[value]?.includes(category)) {
  //     setCategory('');
  //   }
  // };

  const handleSave = (): void => {
    if (isSaving) {
      return;
    }
    if (isCategoryRequired && !category) {
      Alert.alert('Missing category', 'Please select a category.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Missing description', 'Please enter a description for this line item.');
      return;
    }
    // const markup = parseMarkupInput(markupText);
    // if (markup === null) {
    //   Alert.alert('Invalid markup', `Please enter a markup of 0 or more, up to ${formatCurrency(MAX_CURRENCY_AMOUNT, true)}.`);
    //   return;
    // }
    // const cost = parseCurrencyInput(costText);
    // if (cost === null) {
    //   Alert.alert('Invalid cost', `Please enter a cost ${INVALID_AMOUNT_MESSAGE}.`);
    //   return;
    // }
    const markup = 0;
    const cost = 0;
    const poCost = parseCurrencyInput(poCostText);
    if (poCost === null) {
      Alert.alert('Invalid amount', `Please enter an amount ${INVALID_AMOUNT_MESSAGE}.`);
      return;
    }
    // if (cost + markup > MAX_CURRENCY_AMOUNT) {
    //   Alert.alert('Amount too large', `Cost plus markup can't be more than ${formatCurrency(MAX_CURRENCY_AMOUNT, true)}.`);
    //   return;
    // }
    submit(props, (accountId) =>
      addJobChangeOrderItem(accountId, poId, changeOrder, {
        serviceItem,
        category,
        product,
        description,
        markup,
        cost,
        poCost,
      }),
    );
  };

  return (
    <>
      {/* Service Item is hidden for now.
      <SelectInput
        label="Service Item"
        placeholder="Select service item"
        value={serviceItem}
        options={SERVICE_ITEM_OPTIONS}
        onSelect={handleSelectServiceItem}
        disabled={isSaving}
      /> */}
      <CategorySelect field={categoryField} isSaving={isSaving} />
      {/* Product is hidden for now; every item is sent as DEFAULT_PRODUCT.
      <SelectInput
        label="Product"
        placeholder="Select product"
        value={product}
        options={PRODUCT_OPTIONS}
        onSelect={setProduct}
        disabled={isSaving}
      /> */}
      <LoginInput
        label="Description"
        required
        placeholder="Enter description"
        value={description}
        onChangeText={setDescription}
        autoCapitalize="sentences"
        maxLength={DESCRIPTION_MAX_LENGTH}
        multiline
        editable={!isSaving}
      />
      {/* <CurrencyInput label="Markup" placeholder="0.00" value={markupText} onChange={setMarkupText} editable={!isSaving} /> */}
      {/* <CurrencyInput label="Cost" required placeholder="0.00" value={costText} onChange={setCostText} editable={!isSaving} /> */}
      <CurrencyInput
        label="Amount"
        required
        placeholder="0.00"
        value={poCostText}
        onChange={setPoCostText}
        editable={!isSaving}
      />
      <FormButtons isSaving={isSaving} onCancel={props.onCancel} onSave={handleSave} />
    </>
  );
}

/**
 * Category, Description and Amount, like the Job Change Order form. The
 * category comes from GET /accountcategories and is sent by its account
 * category Id. The Job Purchase Order Item is hidden (none is sent), and the
 * one Amount is sent as both the item cost and the item price.
 */
function MyChangeOrderItemForm(props: FormProps): React.JSX.Element {
  const { poId, changeOrder, isSaving } = props;
  const categoryField = useCategoryField(changeOrder.id);
  const [description, setDescription] = useState('');
  const [amountText, setAmountText] = useState('');

  const handleSave = (): void => {
    if (isSaving) {
      return;
    }
    if (categoryField.isCategoryRequired && !categoryField.category) {
      Alert.alert('Missing category', 'Please select a category.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Missing description', 'Please enter a description for this line item.');
      return;
    }
    const amount = parseCurrencyInput(amountText);
    if (amount === null) {
      Alert.alert('Invalid amount', `Please enter an amount ${INVALID_AMOUNT_MESSAGE}.`);
      return;
    }
    submit(props, (accountId) =>
      addMyJobChangeOrderItem(accountId, poId, changeOrder, {
        purchaseOrderItemId: null,
        accountCategoryId: categoryField.selected?.accountCategoryId ?? null,
        description,
        itemCost: amount,
        itemPrice: amount,
      }),
    );
  };

  return (
    <>
      <CategorySelect field={categoryField} isSaving={isSaving} />
      <LoginInput
        label="Description"
        required
        placeholder="Enter description"
        value={description}
        onChangeText={setDescription}
        autoCapitalize="sentences"
        maxLength={DESCRIPTION_MAX_LENGTH}
        multiline
        editable={!isSaving}
      />
      <CurrencyInput
        label="Amount"
        required
        placeholder="0.00"
        value={amountText}
        onChange={setAmountText}
        editable={!isSaving}
      />
      <FormButtons isSaving={isSaving} onCancel={props.onCancel} onSave={handleSave} />
    </>
  );
}

interface CategoryField {
  /** The chosen category's name; empty until one is picked. */
  category: string;
  setCategory: (category: string) => void;
  /** The chosen category, with its service item and Ids. */
  selected: AccountCategory | undefined;
  options: string[];
  /** Only when there's one to pick: the form can still be saved if none load. */
  isCategoryRequired: boolean;
  placeholder: string;
}

/** The Category field's state: the change order's categories (GET /accountcategories) and the one picked. */
function useCategoryField(changeOrderId: string): CategoryField {
  const [category, setCategory] = useState('');
  const [accountCategories, setAccountCategories] = useState<AccountCategory[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'loaded' | 'error'>('loading');

  useEffect(() => {
    let isCurrent = true;
    fetchAccountCategories(changeOrderId)
      .then((loaded) => {
        if (isCurrent) {
          setAccountCategories(loaded);
          setLoadState('loaded');
        }
      })
      .catch(() => {
        if (isCurrent) {
          setLoadState('error');
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [changeOrderId]);

  const options = accountCategories.map((option) => option.category);
  const isCategoryRequired = options.length > 0;
  return {
    category,
    setCategory,
    selected: accountCategories.find((option) => option.category === category),
    options,
    isCategoryRequired,
    placeholder:
      loadState === 'loading'
        ? 'Loading categories…'
        : loadState === 'error'
          ? 'Unable to load categories'
          : isCategoryRequired
            ? 'Select category'
            : 'No categories available',
  };
}

function CategorySelect({ field, isSaving }: { field: CategoryField; isSaving: boolean }): React.JSX.Element {
  return (
    <SelectInput
      label="Category"
      required={field.isCategoryRequired}
      placeholder={field.placeholder}
      value={field.category}
      options={field.options}
      onSelect={field.setCategory}
      disabled={isSaving || !field.isCategoryRequired}
    />
  );
}

function FormButtons({
  isSaving,
  onCancel,
  onSave,
}: {
  isSaving: boolean;
  onCancel: () => void;
  onSave: () => void;
}): React.JSX.Element {
  return (
    // collapsable={false}: see LoginInput.
    <View style={styles.buttons} collapsable={false}>
      <Pressable
        onPress={onCancel}
        disabled={isSaving}
        style={({ pressed }) => [styles.button, styles.cancelButton, (pressed || isSaving) && styles.pressed]}
        accessibilityRole="button"
        accessibilityState={{ disabled: isSaving }}
      >
        <Text style={styles.cancelText}>Cancel</Text>
      </Pressable>
      <Pressable
        onPress={onSave}
        disabled={isSaving}
        style={({ pressed }) => [styles.button, styles.saveButton, (pressed || isSaving) && styles.pressed]}
        accessibilityRole="button"
        accessibilityState={{ disabled: isSaving, busy: isSaving }}
      >
        <Text style={styles.saveText}>{isSaving ? 'Saving…' : 'Save'}</Text>
      </Pressable>
    </View>
  );
}

function CurrencyInput({
  label,
  required = false,
  placeholder,
  value,
  onChange,
  editable,
}: {
  label: string;
  required?: boolean;
  placeholder: string;
  value: string;
  onChange: (text: string) => void;
  editable: boolean;
}): React.JSX.Element {
  return (
    <LoginInput
      label={label}
      required={required}
      placeholder={placeholder}
      value={value}
      onChangeText={(text) => onChange(sanitizeCurrencyInput(text))}
      keyboardType="decimal-pad"
      leftIcon={<Text style={styles.currencySymbol}>$</Text>}
      maxLength={NUMBER_MAX_LENGTH}
      editable={editable}
    />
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
    gap: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // The chevron points right; turned around it's a back arrow.
  backButton: {
    transform: [{ rotate: '180deg' }],
  },
  title: {
    flex: 1,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    fontSize: 18,
    color: welcomeColors.textPrimary,
  },
  subtitle: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 13,
    color: welcomeColors.accent,
  },
  currencySymbol: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 14,
    color: welcomeColors.textPrimary,
  },
  // Same as Add Change Order's buttons.
  buttons: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: welcomeColors.loginButton,
    backgroundColor: welcomeColors.cardBackground,
  },
  saveButton: {
    backgroundColor: welcomeColors.loginButton,
  },
  cancelText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 14,
    color: welcomeColors.textPrimary,
  },
  saveText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 14,
    color: welcomeColors.cardBackground,
  },
  pressed: {
    opacity: 0.85,
  },
});
