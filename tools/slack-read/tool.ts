// slack_read -- Hessra external tool entry (derived by `hessra-agent tool new`).
//
// Do not edit: the handler lives in handler.ts. The SDK verifies the
// capability token from stdin against HESSRA_PUBLIC_KEY at anchor = objectId
// BEFORE the handler runs, and speaks the one-line JSON protocol.
// Log to stderr (console.error) only; stdout belongs to the protocol.

import { runTool } from "jsr:@hessra/tool@^0.3.0";
import { type Args, handler } from "./handler.ts";

await runTool<Args>({
  objectId: "tool:slack-read",
  operation: "read",
  // The class this tool fronts and the member each call is about, both
  // verified with the anchor before the handler runs ([tool.resource]).
  resource: "slack:channel",
  designations: (args) => [{ label: "channel", value: String(args.channel) }],
  handler,
});
