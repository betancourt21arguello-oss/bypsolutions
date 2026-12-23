// POST /aitrainer/create-account/api/minute-account-create
// Respaldo same-origin del portal create-account (ver _shared/minuteProxy.js).
import { minuteProxy, minuteProxyOptions } from "../../_shared/minuteProxy.js";

export const onRequestPost = minuteProxy;
export const onRequestOptions = minuteProxyOptions;
