import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import ChildHomeScreen from '../../app/(child)/home';

interface ChildViewOverlayProps {
  childId: string;
  onExit: () => void;
}

/**
 * Full-screen preview of a child's exact kid experience. Parent-only viewing
 * mode: no parent controls are rendered inside. Exiting returns to the
 * underlying parent screen without touching either account.
 */
export function ChildViewOverlay({ childId, onExit }: ChildViewOverlayProps) {
  function handleDismiss(): void {
    onExit();
    if (router.canDismiss?.() === true) {
      try {
        router.dismiss();
        return;
      } catch {
        // fall through to push
      }
    }
    router.push({ pathname: '/(tabs)/kids/[id]', params: { id: childId, kind: 'child' } });
  }

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={handleDismiss}>
      <Pressable style={styles.root} onPress={() => {}}>
        <View style={styles.screen} pointerEvents="box-none">
          <ChildHomeScreen embedded onExitToParent={handleDismiss} />
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  screen: { flex: 1 },
});
