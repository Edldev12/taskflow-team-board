import { describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import {
  rememberOriginalWindowMatchMedia,
  setupAppTestLifecycle,
} from "../test-utils/testHelpers";

vi.mock("../api/taskApi", async () => import("../test-utils/taskApiMocks.js"));

describe("theme and application preferences", () => {
  setupAppTestLifecycle();
  it("supports saved theme choices and follows device changes in system mode", async () => {
    let handleSystemThemeChange;
    const mediaQuery = {
      matches: true,
      addEventListener: vi.fn((eventName, listener) => {
        handleSystemThemeChange = listener;
      }),
      removeEventListener: vi.fn(),
    };
    rememberOriginalWindowMatchMedia();
    vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery));
    window.matchMedia = vi.fn(() => mediaQuery);

    const user = userEvent.setup();
    const { container } = render(<App />);
    const appLayout = container.querySelector(".app-layout");

    expect(appLayout.getAttribute("data-theme")).toBe("dark");

    await user.click(screen.getByRole("link", { name: /Settings/ }));
    const appearanceSection = screen.getByRole("region", {
      name: "Appearance",
    });
    expect(
      screen.getByRole("heading", { name: "Appearance" })
    ).toBeTruthy();
    expect(within(appearanceSection).getByRole("status").textContent).toContain(
      "Currently active: Dark Mode"
    );

    await user.click(screen.getByRole("button", { name: /Light Mode/ }));
    expect(appLayout.getAttribute("data-theme")).toBe("light");
    expect(localStorage.getItem("taskflow-team-board.theme")).toBe("light");

    act(() => handleSystemThemeChange({ matches: false }));
    expect(appLayout.getAttribute("data-theme")).toBe("light");

    await user.click(
      screen.getByRole("button", { name: /Use device preference/ })
    );
    expect(localStorage.getItem("taskflow-team-board.theme")).toBeNull();
    act(() => handleSystemThemeChange({ matches: true }));
    expect(appLayout.getAttribute("data-theme")).toBe("dark");
    expect(
      within(appearanceSection).getByRole("status").textContent
    ).toContain("following your device preference");
  });

  it("switches the shared theme from the header icon controls", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    const header = screen.getByRole("banner");
    const darkModeButton = within(header).getByRole("button", {
      name: "Dark mode",
    });

    await user.click(darkModeButton);
    expect(container.querySelector(".app-layout").dataset.theme).toBe("dark");
    expect(darkModeButton.getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("taskflow-team-board.theme")).toBe("dark");

    await user.click(within(header).getByRole("button", { name: "Light mode" }));
    expect(container.querySelector(".app-layout").dataset.theme).toBe("light");
    expect(localStorage.getItem("taskflow-team-board.theme")).toBe("light");
  });

  it("restores manual themes after refresh and keeps them across navigation", async () => {
    const user = userEvent.setup();
    const firstRender = render(<App />);
    await user.click(screen.getByRole("link", { name: /Settings/ }));
    await user.click(screen.getByRole("button", { name: /Dark Mode/ }));

    expect(
      firstRender.container.querySelector(".app-layout").dataset.theme
    ).toBe("dark");
    expect(localStorage.getItem("taskflow-team-board.theme")).toBe("dark");

    const sidebarPages = [
      /Dashboard/,
      /My Tasks/,
      /Calendar/,
      /Help/,
      /Your Progress/,
      /Settings/,
    ];
    for (const pageName of sidebarPages) {
      await user.click(screen.getByRole("link", { name: pageName }));
      expect(
        firstRender.container.querySelector(".app-layout").dataset.theme
      ).toBe("dark");
    }

    firstRender.unmount();
    const darkRefresh = render(<App />);
    expect(
      darkRefresh.container.querySelector(".app-layout").dataset.theme
    ).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.click(screen.getByRole("link", { name: /Settings/ }));
    await user.click(screen.getByRole("button", { name: /Light Mode/ }));
    expect(localStorage.getItem("taskflow-team-board.theme")).toBe("light");
    darkRefresh.unmount();

    const lightRefresh = render(<App />);
    expect(
      lightRefresh.container.querySelector(".app-layout").dataset.theme
    ).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("falls back to the device theme when the stored theme is invalid", () => {
    localStorage.setItem("taskflow-team-board.theme", "violet");
    rememberOriginalWindowMatchMedia();
    const mediaQuery = {
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery));
    window.matchMedia = vi.fn(() => mediaQuery);

    const { container } = render(<App />);

    expect(container.querySelector(".app-layout").dataset.theme).toBe("dark");
    expect(localStorage.getItem("taskflow-team-board.theme")).toBeNull();
  });

  it("applies and restores application preferences", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(<App />);
    await user.click(screen.getByRole("link", { name: /Settings/ }));

    const preferencesSection = screen.getByRole("region", {
      name: "Application Preferences",
    });
    const compactTaskCards = within(preferencesSection).getByRole("checkbox", {
      name: "Compact task cards",
    });

    expect(compactTaskCards.checked).toBe(false);
    await user.click(within(preferencesSection).getByText("Compact task cards"));
    expect(compactTaskCards.checked).toBe(true);
    expect(container.querySelector(".app-layout").dataset.taskDensity).toBe(
      "compact"
    );

    await user.click(
      within(preferencesSection).getByRole("radio", {
        name: /Always reduce motion/,
      })
    );
    expect(
      container.querySelector(".app-layout").dataset.motionPreference
    ).toBe("reduced");
    expect(document.documentElement.dataset.appMotion).toBe("reduced");
    expect(
      JSON.parse(
        localStorage.getItem("taskflow-team-board.application-preferences")
      )
    ).toEqual({
      compactTaskCards: true,
      motionPreference: "reduced",
    });

    unmount();
    expect(document.documentElement.dataset.appMotion).toBeUndefined();
    const { container: restoredContainer } = render(<App />);
    await user.click(screen.getByRole("link", { name: /Settings/ }));
    expect(
      restoredContainer.querySelector(".app-layout").dataset.taskDensity
    ).toBe("compact");
    expect(
      restoredContainer.querySelector(".app-layout").dataset.motionPreference
    ).toBe("reduced");
  });
});
