import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react-native';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { COLORS } from '@/lib/theme';

export function AppNavigationToolbar() {
  const { canGoBack, canGoForward, goBack, goForward, refresh } = useAppNavigation();

  return (
    <View style={styles.toolbar}>
      <View style={styles.inner}>
        <TouchableOpacity
          style={styles.button}
          onPress={goBack}
          disabled={!canGoBack}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          accessibilityState={{ disabled: !canGoBack }}
          hitSlop={4}
        >
          <ArrowLeft size={16} color={canGoBack ? COLORS.blueDark : COLORS.lightMuted} strokeWidth={2.1} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.button}
          onPress={goForward}
          disabled={!canGoForward}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel="Go forward"
          accessibilityState={{ disabled: !canGoForward }}
          hitSlop={4}
        >
          <ArrowRight size={16} color={canGoForward ? COLORS.blueDark : COLORS.lightMuted} strokeWidth={2.1} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.button}
          onPress={refresh}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel="Refresh current screen"
          hitSlop={4}
        >
          <RefreshCw size={15} color={COLORS.blueDark} strokeWidth={2.1} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    width: '100%',
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  inner: {
    width: '100%',
    maxWidth: 792,
    alignSelf: 'center',
    height: 32,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  button: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
});
