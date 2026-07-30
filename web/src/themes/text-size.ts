export const TEXT_SIZE_STORAGE_KEY = "hermes-dashboard-text-size-v1";
export const TEXT_SIZE_STORAGE_VERSION = 1;

export const CONTENT_TEXT_SIZES = ["small", "default", "large", "extra-large"] as const;
export const SIDEBAR_TEXT_SIZES = ["compact", "default", "large"] as const;

export type ContentTextSize = (typeof CONTENT_TEXT_SIZES)[number];
export type SidebarTextSize = (typeof SIDEBAR_TEXT_SIZES)[number];

export interface TextSizePreferences {
  content: ContentTextSize;
  sidebar: SidebarTextSize;
}

export const DEFAULT_TEXT_SIZE_PREFERENCES: TextSizePreferences = {
  content: "default",
  sidebar: "default",
};

const CONTENT_SCALE: Record<ContentTextSize, number> = {
  small: 0.9,
  default: 1,
  large: 1.15,
  "extra-large": 1.3,
};

const SIDEBAR_SCALE: Record<SidebarTextSize, number> = {
  compact: 0.9,
  default: 1,
  large: 1.15,
};

const CSS_LENGTH_UNITS = new Set([
  "cap",
  "ch",
  "cm",
  "cqb",
  "cqh",
  "cqi",
  "cqmax",
  "cqmin",
  "cqw",
  "dvb",
  "dvh",
  "dvi",
  "dvmax",
  "dvmin",
  "dvw",
  "em",
  "ex",
  "ic",
  "in",
  "lh",
  "lvb",
  "lvh",
  "lvi",
  "lvmax",
  "lvmin",
  "lvw",
  "mm",
  "pc",
  "pt",
  "px",
  "q",
  "rcap",
  "rch",
  "rem",
  "rex",
  "ric",
  "rlh",
  "svb",
  "svh",
  "svi",
  "svmax",
  "svmin",
  "svw",
  "vb",
  "vh",
  "vi",
  "vmax",
  "vmin",
  "vw",
]);

export function readBrowserTextSizePreferences(
  browser: Pick<Window, "localStorage">,
): TextSizePreferences {
  try {
    return readTextSizePreferences(browser.localStorage);
  } catch {
    return DEFAULT_TEXT_SIZE_PREFERENCES;
  }
}

export function readTextSizePreferences(storage: Pick<Storage, "getItem">): TextSizePreferences {
  try {
    const raw = storage.getItem(TEXT_SIZE_STORAGE_KEY);
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (typeof value !== "object" || value === null) {
      return DEFAULT_TEXT_SIZE_PREFERENCES;
    }
    const record = value as Record<string, unknown>;
    if (record.version !== TEXT_SIZE_STORAGE_VERSION) {
      return DEFAULT_TEXT_SIZE_PREFERENCES;
    }

    return {
      content: isContentTextSize(record.content)
        ? record.content
        : DEFAULT_TEXT_SIZE_PREFERENCES.content,
      sidebar: isSidebarTextSize(record.sidebar)
        ? record.sidebar
        : DEFAULT_TEXT_SIZE_PREFERENCES.sidebar,
    };
  } catch {
    return DEFAULT_TEXT_SIZE_PREFERENCES;
  }
}

export function writeTextSizePreferences(
  storage: Pick<Storage, "setItem">,
  preferences: TextSizePreferences,
): void {
  storage.setItem(
    TEXT_SIZE_STORAGE_KEY,
    JSON.stringify({ version: TEXT_SIZE_STORAGE_VERSION, ...preferences }),
  );
}

export function applyTextSizePreferences(
  root: HTMLElement,
  themeBaseSize: string,
  preferences: TextSizePreferences,
): void {
  root.dataset.contentTextSize = preferences.content;
  root.dataset.sidebarTextSize = preferences.sidebar;
  for (const [name, value] of Object.entries(textSizeVars(themeBaseSize, preferences))) {
    root.style.setProperty(name, value);
  }
}

export function textSizeVars(
  themeBaseSize: string,
  preferences: TextSizePreferences,
): Record<string, string> {
  const contentFloorScale =
    preferences.content === "small" ? CONTENT_SCALE.small : 1;
  const sidebarScale = SIDEBAR_SCALE[preferences.sidebar];
  return {
    "--theme-base-size": scaleCssLength(
      themeBaseSize,
      CONTENT_SCALE[preferences.content],
    ),
    "--dashboard-content-main-min-size": px(16 * contentFloorScale),
    "--dashboard-content-micro-min-size": px(13 * contentFloorScale),
    "--dashboard-content-xs-min-size": px(14 * contentFloorScale),
    "--dashboard-content-sm-min-size": px(15 * contentFloorScale),
    "--dashboard-sidebar-base-size": px(15 * sidebarScale),
    "--dashboard-sidebar-xs-size": px(Math.max(12, 13.125 * sidebarScale)),
    "--dashboard-sidebar-sm-size": px(Math.max(12, 13.125 * sidebarScale)),
    "--dashboard-sidebar-micro-size": px(Math.max(9, 9.75 * sidebarScale)),
    "--dashboard-sidebar-label-size": px(13.125 * sidebarScale),
    "--dashboard-sidebar-secondary-size": px(14.25 * sidebarScale),
    "--dashboard-sidebar-brand-size": px(16.875 * sidebarScale),
  };
}

function isContentTextSize(value: unknown): value is ContentTextSize {
  return (
    typeof value === "string" &&
    (CONTENT_TEXT_SIZES as readonly string[]).includes(value)
  );
}

function isSidebarTextSize(value: unknown): value is SidebarTextSize {
  return (
    typeof value === "string" &&
    (SIDEBAR_TEXT_SIZES as readonly string[]).includes(value)
  );
}

function scaleCssLength(value: string, scale: number): string {
  if (scale === 1) return value;

  const parsed = /^\s*((?:\d+(?:\.\d*)?|\.\d+))([a-z]+)\s*$/i.exec(value);
  if (!parsed || !CSS_LENGTH_UNITS.has(parsed[2].toLowerCase())) return value;

  const scaled = Number(parsed[1]) * scale;
  if (!Number.isFinite(scaled)) return value;

  return `${formatNumber(scaled)}${parsed[2]}`;
}

function px(value: number): string {
  return `${formatNumber(value)}px`;
}

function formatNumber(value: number): number {
  return Number(value.toFixed(4));
}
