export type ChatKeyEvent = Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey">;

/**
 * The PTY cannot distinguish a plain Return from Shift+Return: xterm encodes
 * both as CR by default. The dashboard intercepts the browser chord and pastes
 * one newline so the TUI composer receives bracketed-paste input instead of a
 * submit event.
 */
export function shouldInsertChatNewline(event: ChatKeyEvent): boolean {
  return (
    event.key === "Enter" &&
    event.shiftKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  );
}
