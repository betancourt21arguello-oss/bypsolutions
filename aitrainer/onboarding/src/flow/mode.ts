import { sandboxAPI } from "./sandbox";
import { realAPI } from "./api";
import type { API } from "./types";

export const SANDBOX =
  typeof window !== "undefined" &&
  (new URLSearchParams(window.location.search).get("sandbox") === "1" ||
    /\/sandbox\/?$/.test(window.location.pathname));

export const ONBOARDING_API: API = SANDBOX ? sandboxAPI : realAPI;
