import { z } from "zod";
import type { Requests } from "../shared/types";
import { configSchema, pathSchema, portSchema } from "./services/projects";
import { prefsSchema } from "./services/settings";

const id = z.uuid(),
  key = z.string().regex(/^[\d:]+$/);
export const schemas: { [K in keyof Requests]: z.ZodType<Requests[K][0]> } = {
  snapshot: z.null(),
  refresh: z.null(),
  folder: z.null(),
  browser: z.null(),
  detect: pathSchema,
  save: z.strictObject({
    id: id.optional(),
    config: configSchema,
    restart: z.boolean(),
  }),
  remove: id,
  settings: prefsSchema.partial(),
  port: z.strictObject({ id: id.optional(), port: portSchema }),
  action: z.strictObject({
    id,
    op: z.enum(["start", "stop", "restart", "kill"]),
  }),
  watch: id.nullable(),
  logs: id,
  clear: id,
  open: z.strictObject({ id: id.optional(), key: key.optional() }),
  stopExternal: key,
  associate: z.strictObject({ key, id }),
};
