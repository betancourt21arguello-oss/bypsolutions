// POST /aitrainer/colaboradores/vincular/api/minute-account-create
// Respaldo same-origin del portal vincular (ver _shared/minuteProxy.js).
import { minuteProxy, minuteProxyOptions } from "../../../_shared/minuteProxy.js";

export const onRequestPost = minuteProxy;
export const onRequestOptions = minuteProxyOptions;
