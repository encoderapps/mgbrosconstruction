import React, { useMemo, useState } from 'react';
import { ActivityIndicator, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Pdf from 'react-native-pdf';
import { fontFamily, radius, welcomeColors } from '../theme';

/** Gap between PDF pages, in the viewer's points. */
const PAGE_SPACING = 8;
/** US Letter (612 × 792 pt), used until the viewer reports the real page size. */
const DEFAULT_PAGE_ASPECT_RATIO = 792 / 612;

type FullHeightPdfProps = {
  /** The PDF file on the device; null while it's being prepared. */
  path: string | null;
  /** Shown instead of the PDF when it couldn't be prepared or displayed. */
  hasError: boolean;
  /** Called when the PDF fails to display (it then shows the error and Try again). */
  onError: () => void;
  onRetry: () => void;
  /** e.g. "Unable to display the purchase order." */
  errorMessage: string;
};

/**
 * A PDF drawn at its full height in a bordered card: every page is laid out at
 * full size and the viewer itself never scrolls or zooms, so the screen's
 * scroll moves through the whole document.
 */
export function FullHeightPdf({ path, hasError, onError, onRetry, errorMessage }: FullHeightPdfProps): React.JSX.Element {
  // Drawing it at full height needs its width on screen and its page count and shape.
  const [width, setWidth] = useState(0);
  const [layout, setLayout] = useState({ pageCount: 1, pageAspectRatio: DEFAULT_PAGE_ASPECT_RATIO });
  const height = width * layout.pageAspectRatio * layout.pageCount + PAGE_SPACING * (layout.pageCount - 1);
  const source = useMemo(() => (path ? { uri: `file://${path}` } : null), [path]);

  const handleLayout = (event: LayoutChangeEvent): void => {
    // The wrapper's 1pt border on each side isn't room for the PDF.
    const next = Math.floor(event.nativeEvent.layout.width - 2);
    setWidth((current) => (current === next ? current : next));
  };

  const renderContent = (): React.JSX.Element => {
    if (hasError) {
      return (
        <View style={styles.messageBox}>
          <Text style={styles.messageText}>{errorMessage}</Text>
          <Pressable onPress={onRetry} hitSlop={8} accessibilityRole="button">
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      );
    }
    if (!source || width === 0) {
      return <ActivityIndicator style={styles.loading} color={welcomeColors.accent} />;
    }
    return (
      <Pdf
        source={source}
        style={[styles.pdf, { width, height }]}
        fitPolicy={0}
        minScale={1}
        maxScale={1}
        scrollEnabled={false}
        spacing={PAGE_SPACING}
        trustAllCerts={false}
        onLoadComplete={(pageCount, _path, size) => {
          setLayout({
            pageCount: Math.max(1, pageCount),
            pageAspectRatio: size.width > 0 ? size.height / size.width : DEFAULT_PAGE_ASPECT_RATIO,
          });
        }}
        renderActivityIndicator={() => <ActivityIndicator color={welcomeColors.accent} />}
        onError={(error) => {
          console.error('Failed to render the PDF:', error);
          onError();
        }}
      />
    );
  };

  return (
    <View style={styles.wrapper} onLayout={handleLayout}>
      {renderContent()}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    minHeight: 160,
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: welcomeColors.cardBorder,
    backgroundColor: welcomeColors.cardBackground,
    overflow: 'hidden',
  },
  pdf: {
    backgroundColor: welcomeColors.cardBackground,
  },
  loading: {
    paddingVertical: 32,
  },
  messageBox: {
    alignItems: 'center',
    gap: 6,
    marginTop: 32,
  },
  messageText: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 13,
    color: welcomeColors.textSecondary,
    textAlign: 'center',
  },
  retryText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 13,
    color: welcomeColors.link,
  },
});
