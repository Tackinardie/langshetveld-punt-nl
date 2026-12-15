import { z } from "zod";

export const clubParams = z.object({ clubId: z.uuid() });
