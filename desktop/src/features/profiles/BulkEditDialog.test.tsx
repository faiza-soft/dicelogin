// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const service = vi.hoisted(() => ({ bulkEditProfiles: vi.fn() }));
vi.mock("@/services/template.service", () => service);
vi.mock("@/services/proxy.service", () => ({ listProxies: vi.fn().mockResolvedValue([]) }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: toast }));
// a plain <select> in place of the app's list: jsdom can't open that one
vi.mock("@/features/dashboard/components/newProfile/fields", () => ({
  Select: ({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) => (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));

const { default: BulkEditDialog } = await import("./BulkEditDialog");

describe("bulk edit: extra protection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    service.bulkEditProfiles.mockResolvedValue({ updated: 2 });
  });
  afterEach(cleanup);

  const open = () => render(<BulkEditDialog ids={["a", "b"]} onClose={() => {}} onDone={() => {}} />);
  const field = () => screen.getByText("Extra protection").parentElement!.querySelector("select")!;

  it("is kept unless chosen: nothing is sent", async () => {
    const user = userEvent.setup();
    open();
    expect(screen.queryByRole("note")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Apply to 2 profiles" }));
    expect(service.bulkEditProfiles).not.toHaveBeenCalled();
  });

  it.each([
    ["on", true, /DiceCore profiles only\. Their fingerprint changes/],
    ["off", false, /changes back to this computer's real values/],
  ] as const)("%s: warns that the fingerprint changes, then sends only that", async (value, sent, warning) => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(field(), value);
    expect(screen.getByRole("note").textContent).toMatch(warning);
    await user.click(screen.getByRole("button", { name: "Apply to 2 profiles" }));
    await waitFor(() => expect(service.bulkEditProfiles).toHaveBeenCalledWith({ ids: ["a", "b"], protection: sent }));
  });
});
