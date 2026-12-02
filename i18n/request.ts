import { getRequestConfig } from "next-intl/server";
import messages from "../messages/en.json";
import { LOCALE } from "./config";

/** next-intl's request config: English, whatever a cookie or the user's profile says (FR-110). */
export default getRequestConfig(async () => ({ locale: LOCALE, messages }));
