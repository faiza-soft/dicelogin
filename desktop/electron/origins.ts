import type { IpcMainEvent, IpcMainInvokeEvent } from "electron";
import { PROD_ORIGIN } from "./staticServer";

export const DEV_ORIGIN = "http://localhost:8000";

/** IPC শুধু আমাদের নিজের UI (dev বা production) থেকে গ্রহণ করা হয় */
export const isTrustedSender = (event: IpcMainInvokeEvent | IpcMainEvent) => {
  const url = event.senderFrame?.url ?? "";
  return url.startsWith(`${DEV_ORIGIN}/`) || url.startsWith(`${PROD_ORIGIN}/`);
};
