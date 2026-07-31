// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getAuthMe, logout } = vi.hoisted(() => ({
  getAuthMe: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  api: { getAuthMe, logout },
}));

import { AuthWidget } from "./AuthWidget";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLDivElement | undefined;

function render(node: React.ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root?.render(node));
  return container;
}

beforeEach(() => {
  getAuthMe.mockReset();
  logout.mockReset();
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container = undefined;
  document.body.innerHTML = "";
});

describe("AuthWidget auth discovery", () => {
  it("does not probe the protected identity endpoint when auth is disabled", async () => {
    const view = render(<AuthWidget authRequired={false} />);
    await act(async () => Promise.resolve());

    expect(getAuthMe).not.toHaveBeenCalled();
    expect(view.textContent).toBe("");
  });

  it("probes identity only after the public status contract says auth is required", async () => {
    getAuthMe.mockResolvedValue({
      user_id: "authenticated-user",
      email: "",
      display_name: "",
      provider: "stub",
    });
    const view = render(<AuthWidget authRequired={true} />);
    await act(async () => Promise.resolve());

    expect(getAuthMe).toHaveBeenCalledTimes(1);
    expect(view.textContent).toContain("authenticated-…");
    expect(view.textContent).toContain("via stub");
  });
});
