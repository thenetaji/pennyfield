import * as React from "react";
import {
  Dimensions,
  Keyboard,
  Platform,
  type KeyboardEvent,
} from "react-native";

/** Android may already shrink the app window above the keyboard. */
function remainingKeyboardInset(
  height: number,
  fullHeight: number,
  windowHeight: number,
): number {
  return Math.max(0, height - Math.max(0, fullHeight - windowHeight));
}

export function useKeyboardState(): { inset: number; visible: boolean } {
  const [keyboard, setKeyboard] = React.useState(() => ({
    height: Platform.OS === "web" ? 0 : Keyboard.metrics?.()?.height ?? 0,
    visible: Platform.OS === "web" ? false : Keyboard.isVisible?.() ?? false,
  }));
  const [windowSize, setWindowSize] = React.useState(() => {
    const height = Dimensions.get("window").height;
    return { full: height, current: height };
  });

  React.useEffect(() => {
    if (Platform.OS === "web") return;
    const show = (event: KeyboardEvent) => {
      setKeyboard({
        height: Math.max(0, event.endCoordinates.height),
        visible: true,
      });
    };
    const hide = () => setKeyboard({ height: 0, visible: false });
    const subs = [
      Keyboard.addListener(
        Platform.OS === "ios" ? "keyboardWillChangeFrame" : "keyboardDidShow",
        show,
      ),
      Keyboard.addListener("keyboardDidHide", hide),
      ...(Platform.OS === "ios"
        ? [
            Keyboard.addListener("keyboardWillHide", () =>
              setKeyboard((current) => ({ ...current, height: 0 })),
            ),
          ]
        : []),
      Dimensions.addEventListener("change", ({ window }) => {
        setWindowSize((current) => ({
          full: Math.max(current.full, window.height),
          current: window.height,
        }));
      }),
    ];
    return () => subs.forEach((sub) => sub.remove());
  }, []);

  return {
    // iOS form sheets need explicit padding; KeyboardAvoidingView measures them incorrectly.
    inset:
      Platform.OS === "android"
        ? remainingKeyboardInset(
            keyboard.height,
            windowSize.full,
            windowSize.current,
          )
        : keyboard.height,
    visible: keyboard.visible,
  };
}

export function useKeyboardInset(): number {
  return useKeyboardState().inset;
}
