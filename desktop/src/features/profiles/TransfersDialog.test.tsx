// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Transfer } from "@/services/transfer.service";

// Profiles → Transfers: offers to me (accept / decline) and from this workspace (cancel), clicked through.

const service = vi.hoisted(() => ({
  listTransfers: vi.fn(),
  answerTransfer: vi.fn(),
  STATUS_LABEL: { pending: "Waiting", moving: "Moving…", done: "Done", declined: "Declined", cancelled: "Cancelled", expired: "Expired", failed: "Failed" },
}));
vi.mock("@/services/transfer.service", () => service);
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: toast }));

const { default: TransfersDialog } = await import("./TransfersDialog");
const { useTransfers } = await import("@/store/transferStore");

const transfer = (over: Partial<Transfer>): Transfer => ({
  id: "t1",
  createdAt: new Date().toISOString(),
  fromUserId: "u-alice",
  fromEmail: "alice@example.com",
  createdBy: "alice@example.com",
  toEmail: "bob@example.com",
  status: "pending",
  withData: true,
  profileIds: ["p1"],
  profiles: [{ id: "p1", name: "Shop", number: 3 }],
  expiresAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
  finishedAt: null,
  error: "",
  ...over,
});
const lists = (incoming: Transfer[], outgoing: Transfer[]) => ({
  incoming,
  outgoing,
  waiting: incoming.filter((t) => t.status === "pending").length,
  inTransfer: [],
  movedAway: [],
});

describe("transfers panel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useTransfers.setState({ loaded: false, incoming: [], outgoing: [], waiting: 0, inTransfer: [], movedAway: [] });
    service.answerTransfer.mockResolvedValue({});
  });
  afterEach(cleanup);

  it("an offer to me: accept moves it and refreshes the profiles", async () => {
    service.listTransfers.mockResolvedValue(lists([transfer({})], []));
    const onChanged = vi.fn();
    const user = userEvent.setup();
    render(<TransfersDialog open onClose={() => {}} onChanged={onChanged} />);
    const offer = (await screen.findByText("From alice@example.com")).closest("li")!;
    expect(within(offer).getByText(/1 profile with browser data/)).toBeTruthy();
    expect(within(offer).getByText("#3 Shop")).toBeTruthy();
    expect(within(offer).getByText(/5 days left/)).toBeTruthy();
    expect(within(offer).getByText("Waiting")).toBeTruthy();

    await user.click(within(offer).getByRole("button", { name: /accept/i }));
    await waitFor(() => expect(service.answerTransfer).toHaveBeenCalledWith("t1", "accept"));
    expect(onChanged).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining("moving to your account"));
  });

  it("an offer to me can be declined", async () => {
    service.listTransfers.mockResolvedValue(lists([transfer({ withData: false })], []));
    const user = userEvent.setup();
    render(<TransfersDialog open onClose={() => {}} onChanged={() => {}} />);
    const offer = (await screen.findByText("From alice@example.com")).closest("li")!;
    expect(within(offer).getByText(/settings only/)).toBeTruthy();
    await user.click(within(offer).getByRole("button", { name: /decline/i }));
    await waitFor(() => expect(service.answerTransfer).toHaveBeenCalledWith("t1", "decline"));
  });

  it("one I sent: only Cancel, and who sent it when it wasn't the owner", async () => {
    service.listTransfers.mockResolvedValue(lists([], [transfer({ id: "t9", createdBy: "admin@example.com" })]));
    const user = userEvent.setup();
    render(<TransfersDialog open onClose={() => {}} onChanged={() => {}} />);
    const sent = (await screen.findByText("To bob@example.com")).closest("li")!;
    expect(within(sent).getByText(/sent by admin@example.com/)).toBeTruthy();
    expect(within(sent).queryByRole("button", { name: /accept/i })).toBeNull();
    await user.click(within(sent).getByRole("button", { name: /cancel transfer/i }));
    await waitFor(() => expect(service.answerTransfer).toHaveBeenCalledWith("t9", "cancel"));
  });

  it("finished ones have no buttons; a failed one says why", async () => {
    service.listTransfers.mockResolvedValue(
      lists([transfer({ id: "a", status: "done" })], [transfer({ id: "b", status: "failed", error: "The move didn't finish." })]),
    );
    render(<TransfersDialog open onClose={() => {}} onChanged={() => {}} />);
    expect(await screen.findByText("Done")).toBeTruthy();
    expect(screen.getByText("Failed")).toBeTruthy();
    expect(screen.getByText("The move didn't finish.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /accept|decline|cancel transfer/i })).toBeNull();
  });

  it("the server's message when an answer fails (e.g. no room in the plan)", async () => {
    service.listTransfers.mockResolvedValue(lists([transfer({})], []));
    service.answerTransfer.mockRejectedValueOnce({ response: { data: { message: "The Solo plan allows 10 profiles." } } });
    const user = userEvent.setup();
    render(<TransfersDialog open onClose={() => {}} onChanged={() => {}} />);
    await user.click(await screen.findByRole("button", { name: /accept/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The Solo plan allows 10 profiles."));
  });

  it("empty lists explain themselves", async () => {
    service.listTransfers.mockResolvedValue(lists([], []));
    render(<TransfersDialog open onClose={() => {}} onChanged={() => {}} />);
    expect(await screen.findByText(/When someone sends you profiles/)).toBeTruthy();
    expect(screen.getByText(/Select profiles and choose Transfer/)).toBeTruthy();
  });
});
