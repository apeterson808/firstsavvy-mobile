import { Modal, StyleSheet, View } from 'react-native';
import { ChildKidScreen } from '@/components/profiles/ChildKidScreen';

interface ChildViewOverlayProps {
  childId: string;
  onExit: () => void;
}

/**
 * Full-screen preview of the child's exact kid experience — a phone port of the
 * web app's BeginnerProfileView (Tasks / Goals / Activity tabs, star economy).
 * Parent-only viewing mode: no parent controls are rendered inside. Exiting
 * returns to the underlying parent screen without touching either account.
 */
export function ChildViewOverlay({ childId, onExit }: ChildViewOverlayProps) {
  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onExit}>
      <View style={styles.screen}>
        <ChildKidScreen childProfileId={childId} onExit={onExit} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f0f9ff' },
});
