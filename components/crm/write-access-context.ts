import { createContext, useContext } from "react";
import type { CrmWrite } from "@/lib/crm/permissions";

/** Which changes the signed-in user's role allows here; without a provider, none. */
export const WriteAccess = createContext<(what: CrmWrite) => boolean>(() => false);

export const useCanWrite = (what: CrmWrite) => useContext(WriteAccess)(what);
