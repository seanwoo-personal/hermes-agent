import { describe, expect, it } from "vitest";

import { shouldInsertChatNewline } from "./chat-keyboard";

const key = (overrides: Partial<KeyboardEvent> = {}) =>
  ({
    key: "Enter",
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...overrides,
  }) as KeyboardEvent;

describe("shouldInsertChatNewline", () => {
  it("maps Shift+Enter to a composer newline", () => {
    expect(shouldInsertChatNewline(key({ shiftKey: true }))).toBe(true);
  });

  it("leaves plain Enter available for explicit send", () => {
    expect(shouldInsertChatNewline(key())).toBe(false);
  });

  it("does not consume other modified Enter chords", () => {
    expect(shouldInsertChatNewline(key({ shiftKey: true, ctrlKey: true }))).toBe(false);
    expect(shouldInsertChatNewline(key({ shiftKey: true, metaKey: true }))).toBe(false);
    expect(shouldInsertChatNewline(key({ shiftKey: true, altKey: true }))).toBe(false);
  });
});
