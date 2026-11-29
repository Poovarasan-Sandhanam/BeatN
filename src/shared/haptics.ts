import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * The app's four touches, named for what they mean rather than how hard they are.
 *
 * Haptics are a courtesy, never a signal: the OS silences them in Low Power
 * Mode, during dictation and when the user turns them off, so nothing may
 * depend on one firing. Every call is fire-and-forget and swallows failure.
 */

const ignore = () => {};
const android = Platform.OS === 'android';

export const haptic = {
  /** A choice changed — another prompt, a tab. */
  tick() {
    void (android
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick)
      : Haptics.selectionAsync()
    ).catch(ignore);
  },
  /** Something soft began or turned — a breath, a pause. */
  soft() {
    void (android
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Clock_Tick)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)
    ).catch(ignore);
  },
  /** A deliberate action took hold — recording started or stopped. */
  firm() {
    void (android
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    ).catch(ignore);
  },
  /** Something is safely done — an entry saved. */
  success() {
    void (android
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
      : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    ).catch(ignore);
  },
};
