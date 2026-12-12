// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// The "Transfer to another account" dialog, clicked through like a person would.

const service = vi.hoisted(() => ({
  checkTransfer: vi.fn(),
  sendTransfer: vi.fn(),
  listTransfers: vi.fn(),
}));
vi.mock("@/services/transfer.service", () => service);
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: toast }));

const { default: SendToAccountDialog } = await import("./SendToAccountDialog");

const two = [
  { id: "shop0000000001", name: "Shop" },
  { id: "mail0000000001", name: "Mail" },
];

const fill = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByPlaceholderText("name@example.com"), "bob@example.com");
  await user.type(screen.getByLabelText("Your password"), "secret-pass");
};

describe("send dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    service.listTransfers.mockResolvedValue({ incoming: [], outgoing: [], waiting: 0, inTransfer: [], movedAway: [] });
    service.checkTransfer.mockResolvedValue([]);
    service.sendTransfer.mockResolvedValue({ transfer: { toEmail: "bob@example.com" }, noCloudCopy: [] });
  });
  afterEach(cleanup);

  it("names the profiles without a cloud backup before sending, and hides that with browser data off", async () => {
    service.checkTransfer.mockResolvedValue(["mail0000000001"]);
    const user = userEvent.setup();
    render(<SendToAccountDialog profiles={two} onClose={() => {}} onSent={() => {}} />);
    expect(screen.getByText("Transfer 2 profiles to another account")).toBeTruthy();
    expect(service.checkTransfer).toHaveBeenCalledWith(["shop0000000001", "mail0000000001"]);
    expect(await screen.findByText(/1 of these profiles have no cloud backup yet/)).toBeTruthy();
    expect(screen.getByText("(Mail)")).toBeTruthy();

    await user.click(screen.getByRole("checkbox"));
    expect(screen.queryByText(/no cloud backup yet/)).toBeNull();
  });

  it("says nothing when every profile has a backup", async () => {
    render(<SendToAccountDialog profiles={two} onClose={() => {}} onSent={() => {}} />);
    await waitFor(() => expect(service.checkTransfer).toHaveBeenCalled());
    expect(screen.queryByText(/no cloud backup yet/)).toBeNull();
  });

  it("Send stays off until email and password are in, then sends everything", async () => {
    const onSent = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<SendToAccountDialog profiles={two} onClose={onClose} onSent={onSent} />);
    const send = screen.getByRole("button", { name: /send/i }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    await fill(user);
    expect(send.disabled).toBe(false);
    await user.click(send);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(service.sendTransfer).toHaveBeenCalledWith({
      email: "bob@example.com",
      profileIds: ["shop0000000001", "mail0000000001"],
      withData: true,
      password: "secret-pass",
      code: undefined,
    });
    expect(onSent).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining("bob@example.com"));
  });

  it("asks for the two-step code when the account has it on, then sends it", async () => {
    service.sendTransfer.mockRejectedValueOnce({ response: { data: { message: "Enter the code", error: { code: "TWO_FACTOR_REQUIRED" } } } });
    const user = userEvent.setup();
    render(<SendToAccountDialog profiles={[two[0]]} onClose={() => {}} onSent={() => {}} />);
    expect(screen.getByText("Transfer “Shop” to another account")).toBeTruthy();
    expect(screen.queryByLabelText("Two-step code")).toBeNull();
    await fill(user);
    await user.click(screen.getByRole("button", { name: /send/i }));
    const code = await screen.findByLabelText("Two-step code");
    await user.type(code, "123456");
    await user.click(screen.getByRole("button", { name: /send/i }));
    await waitFor(() => expect(service.sendTransfer).toHaveBeenCalledTimes(2));
    expect(service.sendTransfer.mock.calls[1][0]).toMatchObject({ code: "123456", profileIds: ["shop0000000001"] });
  });

  it("shows the server's message when sending fails", async () => {
    service.sendTransfer.mockRejectedValueOnce({ response: { data: { message: "No DiceLogin account uses this email." } } });
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<SendToAccountDialog profiles={two} onClose={onClose} onSent={() => {}} />);
    await fill(user);
    await user.click(screen.getByRole("button", { name: /send/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No DiceLogin account uses this email."));
    expect(onClose).not.toHaveBeenCalled();
  });
});
