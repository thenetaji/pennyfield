import { DatabaseContext, useDb as useDbBase } from "@pennyfield/data";

import type { Db } from "./types";

export { DatabaseContext };

export function useDb(): Db {
  return useDbBase<Db>();
}
