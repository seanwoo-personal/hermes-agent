import { resolve } from "node:path";

import { chromium } from "@playwright/test";
import { describe, expect, it } from "vitest";

const builtStylesheet = resolve(
  import.meta.dirname,
  "../plugins/kanban/dashboard/dist/style.css",
);

const longToken = "workspace/" + "unbroken-segment-".repeat(40);

describe("Kanban task drawer mobile containment", () => {
  it("renders long task metadata and prose without horizontal overflow at 360x800", async () => {
    const browser = await chromium.launch({ headless: true });

    try {
      const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
      await page.setContent(`
        <!doctype html>
        <html>
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1" />
            <style>
              *, *::before, *::after { box-sizing: border-box; }
              html, body { margin: 0; width: 100%; }
            </style>
          </head>
          <body>
            <div class="hermes-kanban-drawer-shade">
              <aside class="hermes-kanban-drawer" aria-label="Task detail">
                <header class="hermes-kanban-drawer-head">
                  <span>t_mobile_regression</span><button type="button">×</button>
                </header>
                <main class="hermes-kanban-drawer-body">
                  <div class="hermes-kanban-drawer-title">
                    <span class="hermes-kanban-drawer-title-text">${longToken}</span>
                  </div>
                  <div class="hermes-kanban-drawer-meta">
                    <div class="hermes-kanban-meta-row">
                      <span class="hermes-kanban-meta-label">Workspace</span>
                      <span class="hermes-kanban-meta-value">${longToken}</span>
                    </div>
                  </div>
                  <section class="hermes-kanban-md">${longToken}</section>
                </main>
              </aside>
            </div>
          </body>
        </html>
      `);
      await page.addStyleTag({ path: builtStylesheet });
      await page.locator(".hermes-kanban-drawer").evaluate((element) =>
        element.getAnimations().map((animation) => animation.finish()),
      );

      const layout = await page.evaluate(() => {
        const drawer = document.querySelector<HTMLElement>(".hermes-kanban-drawer");
        const body = document.querySelector<HTMLElement>(".hermes-kanban-drawer-body");
        const title = document.querySelector<HTMLElement>(".hermes-kanban-drawer-title-text");
        const metaValue = document.querySelector<HTMLElement>(".hermes-kanban-meta-value");
        const prose = document.querySelector<HTMLElement>(".hermes-kanban-md");

        if (!drawer || !body || !title || !metaValue || !prose) {
          throw new Error("mounted drawer fixture is incomplete");
        }

        const drawerRect = drawer.getBoundingClientRect();

        return {
          viewportWidth: window.innerWidth,
          documentScrollWidth: document.documentElement.scrollWidth,
          drawerLeft: drawerRect.left,
          drawerRight: drawerRect.right,
          drawerWidth: drawerRect.width,
          bodyClientWidth: body.clientWidth,
          bodyScrollWidth: body.scrollWidth,
          bodyOverflowX: getComputedStyle(body).overflowX,
          titleOverflowWrap: getComputedStyle(title).overflowWrap,
          metaClientWidth: metaValue.clientWidth,
          metaScrollWidth: metaValue.scrollWidth,
          metaMinWidth: getComputedStyle(metaValue).minWidth,
          metaOverflowWrap: getComputedStyle(metaValue).overflowWrap,
          proseOverflowWrap: getComputedStyle(prose).overflowWrap,
        };
      });

      expect(layout.viewportWidth).toBe(360);
      expect(layout.documentScrollWidth).toBe(layout.viewportWidth);
      expect(layout.drawerLeft).toBeGreaterThanOrEqual(0);
      expect(layout.drawerRight).toBeLessThanOrEqual(layout.viewportWidth);
      expect(layout.drawerWidth).toBeLessThanOrEqual(layout.viewportWidth);
      expect(layout.bodyScrollWidth).toBeLessThanOrEqual(layout.bodyClientWidth);
      expect(layout.bodyOverflowX).toBe("hidden");
      expect(layout.titleOverflowWrap).toBe("anywhere");
      expect(layout.metaScrollWidth).toBeLessThanOrEqual(layout.metaClientWidth);
      expect(layout.metaMinWidth).toBe("0px");
      expect(layout.metaOverflowWrap).toBe("anywhere");
      expect(layout.proseOverflowWrap).toBe("anywhere");
    } finally {
      await browser.close();
    }
  }, 30_000);
});
