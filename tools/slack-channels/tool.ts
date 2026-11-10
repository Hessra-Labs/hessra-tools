// slack_channels -- Hessra external tool entry (derived by `hessra-agent tool new`).
//
// Do not edit: the handler lives in handler.ts. The SDK verifies the
// capability token from stdin against HESSRA_PUBLIC_KEY at anchor = objectId
// BEFORE the handler runs, and speaks the one-line JSON protocol.
// Log to stderr (console.error) only; stdout belongs to the protocol.

import { runTool } from "jsr:@hessra/tool@^0.3.0";
import { type Args, handler } from "./handler.ts";

await runTool<Args>({
  objectId: "tool:slack-channels",
  operation: "list",
  handler,
});
