import { useId, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { RotateCcw, Type } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CONTENT_TEXT_SIZES,
  DEFAULT_TEXT_SIZE_PREFERENCES,
  SIDEBAR_TEXT_SIZES,
  type ContentTextSize,
  type SidebarTextSize,
  type TextSizePreferences,
} from "@/themes/text-size";

export function TextSizeControls({
  labels,
  onContentChange,
  onReset,
  onSidebarChange,
  preferences,
}: TextSizeControlsProps) {
  const isDefault =
    preferences.content === DEFAULT_TEXT_SIZE_PREFERENCES.content &&
    preferences.sidebar === DEFAULT_TEXT_SIZE_PREFERENCES.sidebar;

  return (
    <section className="border-t border-current/20 px-3 py-2.5" aria-labelledby="text-size-title">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3
            className="flex items-center gap-1.5 text-xs font-bold tracking-[0.08em] text-text-tertiary uppercase"
            id="text-size-title"
          >
            <Type aria-hidden className="h-3 w-3" />
            {labels.title}
          </h3>
          <p className="mt-1 text-xs leading-snug text-text-tertiary">{labels.hint}</p>
        </div>
        <button
          aria-label={labels.reset}
          className={cn(
            "shrink-0 p-1 text-text-tertiary transition-colors",
            "hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2",
            isDefault && "cursor-not-allowed opacity-40",
          )}
          disabled={isDefault}
          onClick={onReset}
          title={labels.reset}
          type="button"
        >
          <RotateCcw aria-hidden className="h-3.5 w-3.5" />
        </button>
      </div>

      <TextSizeGroup
        label={labels.content}
        onChange={onContentChange}
        options={CONTENT_TEXT_SIZES}
        optionLabels={labels.contentOptions}
        selected={preferences.content}
      />
      <TextSizeGroup
        label={labels.sidebar}
        onChange={onSidebarChange}
        options={SIDEBAR_TEXT_SIZES}
        optionLabels={labels.sidebarOptions}
        selected={preferences.sidebar}
      />
    </section>
  );
}

function TextSizeGroup<T extends string>({
  label,
  onChange,
  optionLabels,
  options,
  selected,
}: TextSizeGroupProps<T>) {
  const groupId = useId();
  const groupName = `text-size-${groupId}`;

  const moveSelection = (
    event: ReactKeyboardEvent<HTMLInputElement>,
    currentIndex: number,
  ) => {
    const direction =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (direction === 0) return;

    event.preventDefault();
    const nextIndex = (currentIndex + direction + options.length) % options.length;
    const radios = event.currentTarget
      .closest('[role="radiogroup"]')
      ?.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    radios?.[nextIndex]?.focus();
    onChange(options[nextIndex]);
  };

  return (
    <div className="mt-2">
      <span className="text-xs font-bold text-text-secondary" id={`${groupId}-label`}>
        {label}
      </span>
      <div
        aria-labelledby={`${groupId}-label`}
        className={cn(
          "mt-1 grid overflow-hidden border border-current/20",
          options.length === 4 ? "grid-cols-2" : "grid-cols-3",
        )}
        role="radiogroup"
      >
        {options.map((option, index) => {
          const active = option === selected;
          return (
            <label
              className={cn(
                "border-r border-b border-current/10 last:border-r-0",
              )}
              key={option}
            >
              <input
                checked={active}
                className="peer sr-only"
                name={groupName}
                onChange={() => onChange(option)}
                onKeyDown={(event) => moveSelection(event, index)}
                tabIndex={active ? 0 : -1}
                type="radio"
                value={option}
              />
              <span
                className={cn(
                  "flex min-h-7 items-center justify-center px-1.5 py-1 text-xs transition-colors",
                  "peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2",
                  active
                    ? "bg-midground text-background-base"
                    : "bg-transparent text-text-secondary hover:bg-midground/10 hover:text-foreground",
                )}
              >
                {optionLabels[option]}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export interface TextSizeControlLabels {
  title: string;
  hint: string;
  content: string;
  sidebar: string;
  reset: string;
  contentOptions: Record<ContentTextSize, string>;
  sidebarOptions: Record<SidebarTextSize, string>;
}

interface TextSizeControlsProps {
  labels: TextSizeControlLabels;
  onContentChange: (size: ContentTextSize) => void;
  onReset: () => void;
  onSidebarChange: (size: SidebarTextSize) => void;
  preferences: TextSizePreferences;
}

interface TextSizeGroupProps<T extends string> {
  label: string;
  onChange: (value: T) => void;
  optionLabels: Record<T, string>;
  options: readonly T[];
  selected: T;
}
