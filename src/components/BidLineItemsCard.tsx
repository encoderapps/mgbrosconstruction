import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PencilIcon, PlusIcon, TrashIcon } from '../assets/icons';
import { fontFamily, portalColors, welcomeColors } from '../theme';
import { BidLineItem } from '../types/bid';
import { formatCurrency } from '../utils/formatCurrency';
import { AuthCard } from './AuthCard';

type BidLineItemsCardProps = {
  lineItems: BidLineItem[];
  total: number;
  /** False once the bid is closed: no adding. */
  editable: boolean;
  /** Shows the Add Line Item button (on an editable bid); left out, the button is hidden. */
  onAddPress?: () => void;
  /** Shows each item's edit button (on an editable bid). */
  onEditPress?: (item: BidLineItem) => void;
  /** Shows each item's delete button (on an editable bid). */
  onDeletePress?: (item: BidLineItem) => void;
  /** The item being deleted: its buttons are disabled meanwhile. */
  deletingItemId?: string | null;
};

/** Bid Details' line items: # · description · amount (· edit · delete), with the bid total underneath. */
export function BidLineItemsCard({
  lineItems,
  total,
  editable,
  onAddPress,
  onEditPress,
  onDeletePress,
  deletingItemId = null,
}: BidLineItemsCardProps): React.JSX.Element {
  const showActions = editable && (!!onEditPress || !!onDeletePress);
  return (
    <AuthCard style={styles.card}>
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">
          Line Items
        </Text>
        {editable && onAddPress && (
          <Pressable
            onPress={onAddPress}
            hitSlop={8}
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Add Line Item"
          >
            <PlusIcon size={18} color={welcomeColors.accent} />
          </Pressable>
        )}
      </View>

      <View style={[styles.row, styles.headerRow]}>
        <Text style={[styles.headerText, styles.indexColumn]}>#</Text>
        <Text style={[styles.headerText, styles.descriptionColumn]}>Description</Text>
        <Text style={[styles.headerText, styles.amountColumn]}>Amount</Text>
        {showActions && <View style={styles.actionsColumn} />}
      </View>

      {lineItems.length === 0 ? (
        <Text style={styles.emptyText}>No line items yet.</Text>
      ) : (
        lineItems.map((item, index) => {
          const isDeleting = deletingItemId === item.id;
          const isBusy = deletingItemId !== null;
          return (
            <View key={item.id} style={[styles.row, styles.itemRow, isDeleting && styles.deleting]}>
              <Text style={[styles.cellText, styles.indexColumn]}>{index + 1}</Text>
              <Text style={[styles.cellText, styles.descriptionColumn]} numberOfLines={2}>
                {item.description}
              </Text>
              <Text style={[styles.cellText, styles.amountColumn]} numberOfLines={1}>
                {formatCurrency(item.amount, true)}
              </Text>
              {showActions && (
                <View style={[styles.actionsColumn, styles.actions]}>
                  {onEditPress && (
                    <Pressable
                      onPress={() => onEditPress(item)}
                      disabled={isBusy}
                      hitSlop={6}
                      style={({ pressed }) => [styles.actionButton, (pressed || isBusy) && styles.pressed]}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit line item ${index + 1}`}
                      accessibilityState={{ disabled: isBusy }}
                    >
                      <PencilIcon size={16} color={welcomeColors.accent} />
                    </Pressable>
                  )}
                  {onDeletePress && (
                    <Pressable
                      onPress={() => onDeletePress(item)}
                      disabled={isBusy}
                      hitSlop={6}
                      style={({ pressed }) => [styles.actionButton, (pressed || isBusy) && styles.pressed]}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete line item ${index + 1}`}
                      accessibilityState={{ disabled: isBusy, busy: isDeleting }}
                    >
                      <TrashIcon size={16} color={portalColors.danger} />
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          );
        })
      )}

      <View style={[styles.row, styles.totalRow]}>
        <View style={styles.indexColumn} />
        <Text style={[styles.totalLabel, styles.descriptionColumn]}>Total Bid Amount</Text>
        <Text style={[styles.totalValue, styles.amountColumn]} numberOfLines={1} adjustsFontSizeToFit>
          {formatCurrency(total, true)}
        </Text>
        {showActions && <View style={styles.actionsColumn} />}
      </View>
    </AuthCard>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 14,
    color: welcomeColors.textPrimary,
  },
  addButton: {
    padding: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerRow: {
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: welcomeColors.cardBorder,
  },
  itemRow: {
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: welcomeColors.cardBorder,
  },
  totalRow: {
    paddingTop: 12,
  },
  indexColumn: {
    width: 16,
  },
  descriptionColumn: {
    flex: 1,
  },
  amountColumn: {
    width: 92,
  },
  // Room for the edit and delete buttons.
  actionsColumn: {
    width: 52,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 4,
  },
  actionButton: {
    padding: 4,
  },
  deleting: {
    opacity: 0.5,
  },
  headerText: {
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    fontSize: 11,
    color: welcomeColors.textSecondary,
  },
  cellText: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 12,
    color: welcomeColors.textPrimary,
  },
  emptyText: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 12,
    color: welcomeColors.textSecondary,
    paddingVertical: 14,
    textAlign: 'center',
  },
  totalLabel: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 12,
    color: welcomeColors.textPrimary,
  },
  totalValue: {
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    fontSize: 15,
    color: welcomeColors.textPrimary,
  },
  pressed: {
    opacity: 0.7,
  },
});
