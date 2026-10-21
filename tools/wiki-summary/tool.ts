// wiki_summary -- Hessra external tool entry (derived by `hessra-agent tool new`).
//
// Do not edit: the handler lives in handler.ts. The SDK verifies the
// capability token from stdin against HESSRA_PUBLIC_KEY at anchor = objectId
// BEFORE the handler runs, and speaks the one-line JSON protocol.
// Log to stderr (console.error) only; stdout belongs to the protocol.

import { runTool } from "jsr:@hessra/tool@^0.2.0";
import { handler } from "./handler.ts";

await runTool({
  objectId: "tool:wiki-summary",
  operation: "invoke",
  handler,
});
