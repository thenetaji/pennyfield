/** @jest-environment node */
import { createElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Dimensions, Keyboard, Platform } from "react-native";
import { useKeyboardState } from "./use-keyboard-inset";

let mockHeight = 800;
let mockKeyboardVisible = false;
const mockKeyboardListeners: Record<string, (event?: unknown) => void> = {};
let mockDimensionsListener:
  ((event: { window: { height: number } }) => void) | undefined;

jest
  .spyOn(Dimensions, "get")
  .mockImplementation(() => ({
    width: 390,
    height: mockHeight,
    scale: 1,
    fontScale: 1,
  }));
jest
  .spyOn(Dimensions, "addEventListener")
  .mockImplementation((_name, callback) => {
    mockDimensionsListener = callback as typeof mockDimensionsListener;
    return {
      remove: () => {
        mockDimensionsListener = undefined;
      },
    } as ReturnType<typeof Dimensions.addEventListener>;
  });
jest.spyOn(Keyboard, "metrics").mockReturnValue(undefined);
jest.spyOn(Keyboard, "isVisible").mockImplementation(() => mockKeyboardVisible);
jest.spyOn(Keyboard, "addListener").mockImplementation((name, callback) => {
  mockKeyboardListeners[name] = callback as (event?: unknown) => void;
  return {
    remove: () => {
      delete mockKeyboardListeners[name];
    },
  } as ReturnType<typeof Keyboard.addListener>;
});

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function renderKeyboard() {
  let value: ReturnType<typeof useKeyboardState>;
  function Probe() {
    value = useKeyboardState();
    return null;
  }
  let renderer: ReactTestRenderer;
  act(() => {
    renderer = create(createElement(Probe));
  });
  return {
    get value() {
      return value!;
    },
    unmount: () => act(() => renderer.unmount()),
  };
}

function resize(height: number) {
  mockHeight = height;
  mockDimensionsListener?.({ window: { height } });
}

beforeEach(() => {
  mockHeight = 800;
  mockKeyboardVisible = false;
  Platform.OS = "android";
});

it("does not pad Android twice when the window resizes before the keyboard event", () => {
  const keyboard = renderKeyboard();
  act(() => {
    resize(500);
    mockKeyboardVisible = true;
    mockKeyboardListeners.keyboardDidShow({ endCoordinates: { height: 300 } });
  });
  expect(keyboard.value).toEqual({ inset: 0, visible: true });
  act(() => {
    mockKeyboardVisible = false;
    mockKeyboardListeners.keyboardDidHide();
    resize(800);
  });
  expect(keyboard.value).toEqual({ inset: 0, visible: false });
  keyboard.unmount();
  expect(mockDimensionsListener).toBeUndefined();
  expect(Object.keys(mockKeyboardListeners)).toHaveLength(0);
});

it("keeps Android fields above an overlaid keyboard, then removes only the space the OS supplies", () => {
  const keyboard = renderKeyboard();
  act(() => {
    mockKeyboardVisible = true;
    mockKeyboardListeners.keyboardDidShow({ endCoordinates: { height: 300 } });
  });
  expect(keyboard.value).toEqual({ inset: 300, visible: true });
  act(() => resize(600));
  expect(keyboard.value).toEqual({ inset: 100, visible: true });
  act(() => resize(500));
  expect(keyboard.value).toEqual({ inset: 0, visible: true });
  keyboard.unmount();
});

it("preserves iOS form-sheet padding including the accessory bar and clears it on dismissal", () => {
  Platform.OS = "ios";
  const keyboard = renderKeyboard();
  act(() => {
    mockKeyboardVisible = true;
    mockKeyboardListeners.keyboardWillChangeFrame({
      endCoordinates: { height: 344 },
    });
    resize(500);
  });
  expect(keyboard.value).toEqual({ inset: 344, visible: true });
  act(() => {
    mockKeyboardVisible = false;
    mockKeyboardListeners.keyboardWillHide();
  });
  expect(keyboard.value).toEqual({ inset: 0, visible: true });
  act(() => mockKeyboardListeners.keyboardDidHide());
  expect(keyboard.value).toEqual({ inset: 0, visible: false });
  keyboard.unmount();
});

it("keeps web entry independent of native-only keyboard APIs", () => {
  Platform.OS = "web";
  jest.mocked(Keyboard.metrics).mockClear();
  jest.mocked(Keyboard.isVisible).mockClear();
  const keyboard = renderKeyboard();
  expect(keyboard.value).toEqual({ inset: 0, visible: false });
  expect(Keyboard.metrics).not.toHaveBeenCalled();
  expect(Keyboard.isVisible).not.toHaveBeenCalled();
  keyboard.unmount();
});
