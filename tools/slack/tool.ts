// slack -- Hessra app package entry (derived by `hessra-agent tool new`).
//
// Do not edit: the handlers live in handlers/. The harness names the operation
// on the request line; the SDK picks that operation's handler, verifies the
// capability token for it at anchor = objectId BEFORE the handler runs, and
// speaks the one-line JSON protocol. Log to stderr (console.error) only;
// stdout belongs to the protocol.

import { runApp } from "jsr:@hessra/tool@^0.4.0";
import { type Args as ReadArgs, handler as op_read } from "./handlers/read.ts";
import { type Args as PostArgs, handler as op_post } from "./handlers/post.ts";
import { type Args as ListArgs, handler as op_list } from "./handlers/list.ts";
await runApp<{
  read: ReadArgs;
  post: PostArgs;
  list: ListArgs;
}>({
  objectId: "tool:slack",
  operations: {
    read: {
      resource: "slack:channel",
      designations: (args) => [{ label: "channel", value: String(args.channel) }],
      handler: op_read,
    },
    post: {
      resource: "slack:channel",
      designations: (args) => [{ label: "channel", value: String(args.channel) }],
      handler: op_post,
    },
    list: { handler: op_list },
  },
});
