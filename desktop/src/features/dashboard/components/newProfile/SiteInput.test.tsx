// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SiteInput, { matchSites } from "./SiteInput";

// The account's website field: its own list of popular sites under the field, by mouse or keyboard.

afterEach(cleanup);

function Field({ start = "" }: { start?: string }) {
  const [v, setV] = useState(start);
  return (
    <>
      <SiteInput aria-label="Website" value={v} onChange={setV} />
      <button>elsewhere</button>
    </>
  );
}

describe("SiteInput", () => {
  it("matches what's typed, and hides the list once a site is chosen", () => {
    expect(matchSites("")).toHaveLength(18);
    expect(matchSites("fa")).toEqual(["facebook.com"]);
    expect(matchSites(" Facebook.com ")).toEqual([]);
    expect(matchSites("nothing-like-it")).toEqual([]);
  });

  it("opens on focus, narrows as you type, and a click fills the field", async () => {
    const user = userEvent.setup();
    render(<Field />);
    const box = screen.getByRole("combobox", { name: "Website" });
    await user.click(box);
    expect(screen.getAllByRole("option")).toHaveLength(18);

    await user.type(box, "pay");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["paypal.com"]);
    await user.click(screen.getByRole("option"));
    expect((box as HTMLInputElement).value).toBe("paypal.com");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("works from the keyboard: arrows, Enter, Escape", async () => {
    const user = userEvent.setup();
    render(<Field />);
    const box = screen.getByRole("combobox", { name: "Website" });
    await user.click(box);
    await user.type(box, "o");
    await user.keyboard("{ArrowDown}{ArrowDown}");
    const second = screen.getAllByRole("option")[1];
    expect(second.getAttribute("aria-selected")).toBe("true");
    expect(box.getAttribute("aria-activedescendant")).toBe(second.id);
    await user.keyboard("{Enter}");
    expect((box as HTMLInputElement).value).toBe(second.textContent);

    await user.clear(box);
    expect(screen.getByRole("listbox")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("any other domain can be typed, and the list closes when the field loses focus", async () => {
    const user = userEvent.setup();
    render(<Field />);
    const box = screen.getByRole("combobox", { name: "Website" });
    await user.type(box, "my-shop.example");
    expect((box as HTMLInputElement).value).toBe("my-shop.example");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.clear(box);
    expect(screen.getByRole("listbox")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "elsewhere" }));
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
