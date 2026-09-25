var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// ../aitrainer/apply/assistant/bridge.ts
var BRIDGE_CHANNEL = "byp-assist";
var BRIDGE_SOURCE = String.raw`
(function () {
  if (window.__bypBridge) return;
  window.__bypBridge = true;

  var CH = '${BRIDGE_CHANNEL}';
  function post(msg) {
    try { parent.postMessage(Object.assign({ channel: CH }, msg), location.origin); } catch (e) {}
  }

  // --- Utilidades de DOM -----------------------------------------------
  function $(id) { return document.getElementById(id); }
  function visible(node) {
    if (!node) return false;
    if (node.hidden) return false;
    var s = getComputedStyle(node);
    return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
  }
  function fire(el, type) {
    try { el.dispatchEvent(new Event(type, { bubbles: true })); } catch (e) {}
  }
  // Rellena solo si el campo existe y esta vacio: nunca pisamos lo que el
  // usuario ya escribio, y si el ID desaparecio en un rediseño no pasa nada.
  function fill(id, value) {
    if (value === null || value === undefined || value === '') return;
    var el = $(id);
    if (!el) return;
    if (String(el.value || '').trim() !== '') return;
    el.value = String(value);
    fire(el, 'input');
    fire(el, 'change');
  }

  // --- Mapeo de datos de ByP a campos de registro.html -----------------
  function prefill(v) {
    if (!v) return;
    fill('pnom', v.pnom);
    fill('pape', v.pape);
    fill('sape', v.sape);
    fill('email', v.email);
    fill('cedula', v.cedula);
    fill('telefono', v.telefono);
    fill('direccion', v.direccion);
    fill('unidad', v.unidad);
    fill('referencia', v.referencia);
    fill('parroquia', v.parroquia);
    fill('ciudad', v.ciudad);
    fill('departamento', v.departamento);
    fill('nacDia', v.nacDia);
    fill('nacMes', v.nacMes);
    fill('nacAnio', v.nacAnio);
    if (!String(($('pais') || {}).value || '')) fill('pais', 'VE');
    if ($('entorno')) fill('entorno', 'residencial');
    post({ kind: 'prefilled' });
  }
  // --- Deteccion de pantalla / step ------------------------------------
  var STEP_LABELS = {
    screenDevice: 'Elige tu equipo',
    screenConfirm: 'Confirma el modelo',
    verdictOk: 'Equipo verificado',
    verdictNo: 'Equipo no compatible',
    verdictAmbar: 'Equipo distinto al elegido',
    verdictBloqueo: 'Equipo bloqueado',
    'data-paso=1': 'Paso 1 de 2 - Tu cuenta',
    'data-paso=2': 'Paso 2 de 2 - Contacto y envio',
    gateCk: 'Acepta la politica de datos'
  };
  function detectStep() {
    // registro.html marca el paso con [data-paso] hidden.
    var p1 = document.querySelector('[data-paso="1"]');
    var p2 = document.querySelector('[data-paso="2"]');
    if (p1 && p2) {
      if (visible(p2)) return { step: 'data-paso=2', label: STEP_LABELS['data-paso=2'] };
      if (visible(p1)) return { step: 'data-paso=1', label: STEP_LABELS['data-paso=1'] };
    }
    var gate = $('gateCk');
    if (gate && visible(gate)) return { step: 'gateCk', label: STEP_LABELS.gateCk };
    var keys = ['verdictOk', 'verdictAmbar', 'verdictNo', 'verdictBloqueo', 'screenConfirm', 'screenDevice'];
    for (var i = 0; i < keys.length; i++) {
      var n = $(keys[i]);
      if (n && visible(n)) return { step: keys[i], label: STEP_LABELS[keys[i]] };
    }
    return null;
  }
  var lastStep = null;
  function pollStep() {
    var s = detectStep();
    if (s && s.step !== lastStep) {
      lastStep = s.step;
      post({ kind: 'step', step: s.step, label: s.label });
    }
  }

  // --- Observacion de #msg (exito / error del registro) ----------------
  // mostrar(tipo, texto) hace: m.className = 'msg show ' + tipo.
  // 'ok'  -> la cuenta se creo (o el correo de confirmacion salio).
  // 'err' -> fallo de validacion, con el texto que ya sabe explicar el coach.
  function observeMsg() {
    var m = $('msg');
    if (!m || !window.MutationObserver) return;
    var mo = new MutationObserver(function () {
      var cls = String(m.className || '');
      var text = String(m.textContent || '').trim();
      if (cls.indexOf('show') === -1) { post({ kind: 'status', state: 'idle', text: '' }); return; }
      if (cls.indexOf('ok') !== -1) { post({ kind: 'status', state: 'ok', text: text }); return; }
      if (cls.indexOf('err') !== -1) { post({ kind: 'status', state: 'error', text: text }); }
    });
    mo.observe(m, { attributes: true, attributeFilter: ['class'], childList: true, characterData: true, subtree: true });
  }

  // --- Boton de envio: solo avisamos, nunca pulsamos --------------------
  function watchSubmit() {
    var b = $('btn');
    if (!b) return;
    b.addEventListener('click', function () { post({ kind: 'submitted' }); }, true);
  }

  // --- Arranque -------------------------------------------------------
  function boot() {
    post({ kind: 'ready', page: location.pathname });
    observeMsg();
    watchSubmit();
    pollStep();
    // El portal reescribe el DOM al validar el equipo; sondeamos un poco
    // para que el coach siga la pantalla sin un observer por cada pantalla.
    var ticks = 0;
    var iv = setInterval(function () {
      pollStep();
      if (++ticks > 40) clearInterval(iv); // ~10s a 250ms
    }, 250);

    window.addEventListener('message', function (ev) {
      if (ev.origin !== location.origin) return;
      var d = ev.data;
      if (!d || d.channel !== CH) return;
      if (d.kind === 'prefill') prefill(d.values);
      if (d.kind === 'ping') { post({ kind: 'ready', page: location.pathname }); pollStep(); }
    });
    // Ping para que el padre responda con los datos aunque ya hubiéramos
    // enviado 'ready' antes de que registrara su listener.
    parent.postMessage({ channel: CH, kind: 'ping' }, location.origin);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  // __APPEND__
})();
`;

// empowerlink/[[path]].js
var UPSTREAM = "https://app.empowerlinkbpo.com";
var PREFIX = "/empowerlink";
var ALLOWED_PAGES = /* @__PURE__ */ new Set([
  "validacion.html",
  "registro.html",
  "app.html",
  "capacitacion.html",
  "examen.html",
  "firma.html",
  "cita.html",
  "pago.html"
]);
var STRIP_REQUEST_HEADERS = ["cookie", "authorization", "host"];
var STRIP_RESPONSE_HEADERS = [
  "x-frame-options",
  "content-security-policy",
  "content-security-policy-report-only",
  "set-cookie",
  "set-cookie2",
  "strict-transport-security",
  "report-to",
  "nel",
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "cache-control",
  "etag",
  "age",
  "x-nf-request-id"
];
var CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co",
  "media-src 'self' blob: https://*.supabase.co",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co"
].join("; ");
function isAllowed(pathname) {
  if (pathname.startsWith("/assets/")) {
    return !pathname.includes("..") && !pathname.includes("//");
  }
  return ALLOWED_PAGES.has(pathname);
}
__name(isAllowed, "isAllowed");
function rewriteHtml(html) {
  let out = html;
  out = out.split("window.location.origin").join(JSON.stringify(UPSTREAM));
  out = out.replace(/(["'])assets\//g, "$1" + PREFIX + "/assets/");
  for (const page of ALLOWED_PAGES) {
    out = out.replace(new RegExp(`(['"])` + page + "\\b", "g"), "$1" + PREFIX + "/" + page);
  }
  const tag = "<script data-byp-bridge>\n" + BRIDGE_SOURCE + "\n<\/script>";
  if (out.includes("</body>")) {
    out = out.replace("</body>", tag + "\n</body>");
  } else {
    out += tag;
  }
  return out;
}
__name(rewriteHtml, "rewriteHtml");
async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const url = new URL(request.url);
  let rel = url.pathname.startsWith(PREFIX + "/") ? url.pathname.slice(PREFIX.length + 1) : url.pathname.slice(PREFIX.length);
  rel = rel.replace(/^\/+/, "");
  if (rel === "" || rel === "/") rel = "validacion.html";
  let decoded;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    return new Response("Bad Request", { status: 400 });
  }
  if (decoded.includes("..") || decoded.includes("\\")) {
    return new Response("Bad Request", { status: 400 });
  }
  if (!isAllowed(decoded)) {
    return new Response("Not Found", { status: 404 });
  }
  const upstreamUrl = UPSTREAM + "/" + decoded + url.search;
  const headers = new Headers();
  for (const [k, v] of request.headers) {
    if (!STRIP_REQUEST_HEADERS.includes(k.toLowerCase())) headers.set(k, v);
  }
  headers.set("accept-encoding", "identity");
  let upstream;
  try {
    upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      redirect: "manual",
      cf: { cacheEverything: false, cacheTtl: 0 }
    });
  } catch {
    return new Response("Upstream unreachable", { status: 502 });
  }
  const outHeaders = new Headers();
  for (const [k, v] of upstream.headers) {
    if (!STRIP_RESPONSE_HEADERS.includes(k.toLowerCase())) outHeaders.set(k, v);
  }
  outHeaders.set("Content-Security-Policy", CSP);
  outHeaders.set("X-Content-Type-Options", "nosniff");
  outHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
  const contentType = upstream.headers.get("content-type") || "";
  const isHtml = contentType.includes("text/html");
  if (isHtml) {
    const html = await upstream.text();
    const rewritten = rewriteHtml(html);
    outHeaders.set("Content-Type", "text/html; charset=UTF-8");
    outHeaders.set("Cache-Control", "no-store");
    return new Response(rewritten, { status: upstream.status, headers: outHeaders });
  }
  if (decoded.startsWith("assets/")) {
    outHeaders.set(
      "Cache-Control",
      upstream.headers.get("cache-control") || "public, max-age=3600"
    );
  } else {
    outHeaders.set("Cache-Control", "no-store");
  }
  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}
__name(onRequest, "onRequest");

// ../.wrangler/tmp/pages-B7SNUf/functionsRoutes-0.8365931778599925.mjs
var routes = [
  {
    routePath: "/empowerlink/:path*",
    mountPath: "/empowerlink",
    method: "",
    middlewares: [],
    modules: [onRequest]
  }
];

// ../node_modules/path-to-regexp/dist.es2015/index.js
function lexer(str) {
  var tokens = [];
  var i = 0;
  while (i < str.length) {
    var char = str[i];
    if (char === "*" || char === "+" || char === "?") {
      tokens.push({ type: "MODIFIER", index: i, value: str[i++] });
      continue;
    }
    if (char === "\\") {
      tokens.push({ type: "ESCAPED_CHAR", index: i++, value: str[i++] });
      continue;
    }
    if (char === "{") {
      tokens.push({ type: "OPEN", index: i, value: str[i++] });
      continue;
    }
    if (char === "}") {
      tokens.push({ type: "CLOSE", index: i, value: str[i++] });
      continue;
    }
    if (char === ":") {
      var name = "";
      var j = i + 1;
      while (j < str.length) {
        var code = str.charCodeAt(j);
        if (
          // `0-9`
          code >= 48 && code <= 57 || // `A-Z`
          code >= 65 && code <= 90 || // `a-z`
          code >= 97 && code <= 122 || // `_`
          code === 95
        ) {
          name += str[j++];
          continue;
        }
        break;
      }
      if (!name)
        throw new TypeError("Missing parameter name at ".concat(i));
      tokens.push({ type: "NAME", index: i, value: name });
      i = j;
      continue;
    }
    if (char === "(") {
      var count = 1;
      var pattern = "";
      var j = i + 1;
      if (str[j] === "?") {
        throw new TypeError('Pattern cannot start with "?" at '.concat(j));
      }
      while (j < str.length) {
        if (str[j] === "\\") {
          pattern += str[j++] + str[j++];
          continue;
        }
        if (str[j] === ")") {
          count--;
          if (count === 0) {
            j++;
            break;
          }
        } else if (str[j] === "(") {
          count++;
          if (str[j + 1] !== "?") {
            throw new TypeError("Capturing groups are not allowed at ".concat(j));
          }
        }
        pattern += str[j++];
      }
      if (count)
        throw new TypeError("Unbalanced pattern at ".concat(i));
      if (!pattern)
        throw new TypeError("Missing pattern at ".concat(i));
      tokens.push({ type: "PATTERN", index: i, value: pattern });
      i = j;
      continue;
    }
    tokens.push({ type: "CHAR", index: i, value: str[i++] });
  }
  tokens.push({ type: "END", index: i, value: "" });
  return tokens;
}
__name(lexer, "lexer");
function parse(str, options) {
  if (options === void 0) {
    options = {};
  }
  var tokens = lexer(str);
  var _a = options.prefixes, prefixes = _a === void 0 ? "./" : _a, _b = options.delimiter, delimiter = _b === void 0 ? "/#?" : _b;
  var result = [];
  var key = 0;
  var i = 0;
  var path = "";
  var tryConsume = /* @__PURE__ */ __name(function(type) {
    if (i < tokens.length && tokens[i].type === type)
      return tokens[i++].value;
  }, "tryConsume");
  var mustConsume = /* @__PURE__ */ __name(function(type) {
    var value2 = tryConsume(type);
    if (value2 !== void 0)
      return value2;
    var _a2 = tokens[i], nextType = _a2.type, index = _a2.index;
    throw new TypeError("Unexpected ".concat(nextType, " at ").concat(index, ", expected ").concat(type));
  }, "mustConsume");
  var consumeText = /* @__PURE__ */ __name(function() {
    var result2 = "";
    var value2;
    while (value2 = tryConsume("CHAR") || tryConsume("ESCAPED_CHAR")) {
      result2 += value2;
    }
    return result2;
  }, "consumeText");
  var isSafe = /* @__PURE__ */ __name(function(value2) {
    for (var _i = 0, delimiter_1 = delimiter; _i < delimiter_1.length; _i++) {
      var char2 = delimiter_1[_i];
      if (value2.indexOf(char2) > -1)
        return true;
    }
    return false;
  }, "isSafe");
  var safePattern = /* @__PURE__ */ __name(function(prefix2) {
    var prev = result[result.length - 1];
    var prevText = prefix2 || (prev && typeof prev === "string" ? prev : "");
    if (prev && !prevText) {
      throw new TypeError('Must have text between two parameters, missing text after "'.concat(prev.name, '"'));
    }
    if (!prevText || isSafe(prevText))
      return "[^".concat(escapeString(delimiter), "]+?");
    return "(?:(?!".concat(escapeString(prevText), ")[^").concat(escapeString(delimiter), "])+?");
  }, "safePattern");
  while (i < tokens.length) {
    var char = tryConsume("CHAR");
    var name = tryConsume("NAME");
    var pattern = tryConsume("PATTERN");
    if (name || pattern) {
      var prefix = char || "";
      if (prefixes.indexOf(prefix) === -1) {
        path += prefix;
        prefix = "";
      }
      if (path) {
        result.push(path);
        path = "";
      }
      result.push({
        name: name || key++,
        prefix,
        suffix: "",
        pattern: pattern || safePattern(prefix),
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    var value = char || tryConsume("ESCAPED_CHAR");
    if (value) {
      path += value;
      continue;
    }
    if (path) {
      result.push(path);
      path = "";
    }
    var open = tryConsume("OPEN");
    if (open) {
      var prefix = consumeText();
      var name_1 = tryConsume("NAME") || "";
      var pattern_1 = tryConsume("PATTERN") || "";
      var suffix = consumeText();
      mustConsume("CLOSE");
      result.push({
        name: name_1 || (pattern_1 ? key++ : ""),
        pattern: name_1 && !pattern_1 ? safePattern(prefix) : pattern_1,
        prefix,
        suffix,
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    mustConsume("END");
  }
  return result;
}
__name(parse, "parse");
function match(str, options) {
  var keys = [];
  var re = pathToRegexp(str, keys, options);
  return regexpToFunction(re, keys, options);
}
__name(match, "match");
function regexpToFunction(re, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.decode, decode = _a === void 0 ? function(x) {
    return x;
  } : _a;
  return function(pathname) {
    var m = re.exec(pathname);
    if (!m)
      return false;
    var path = m[0], index = m.index;
    var params = /* @__PURE__ */ Object.create(null);
    var _loop_1 = /* @__PURE__ */ __name(function(i2) {
      if (m[i2] === void 0)
        return "continue";
      var key = keys[i2 - 1];
      if (key.modifier === "*" || key.modifier === "+") {
        params[key.name] = m[i2].split(key.prefix + key.suffix).map(function(value) {
          return decode(value, key);
        });
      } else {
        params[key.name] = decode(m[i2], key);
      }
    }, "_loop_1");
    for (var i = 1; i < m.length; i++) {
      _loop_1(i);
    }
    return { path, index, params };
  };
}
__name(regexpToFunction, "regexpToFunction");
function escapeString(str) {
  return str.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
}
__name(escapeString, "escapeString");
function flags(options) {
  return options && options.sensitive ? "" : "i";
}
__name(flags, "flags");
function regexpToRegexp(path, keys) {
  if (!keys)
    return path;
  var groupsRegex = /\((?:\?<(.*?)>)?(?!\?)/g;
  var index = 0;
  var execResult = groupsRegex.exec(path.source);
  while (execResult) {
    keys.push({
      // Use parenthesized substring match if available, index otherwise
      name: execResult[1] || index++,
      prefix: "",
      suffix: "",
      modifier: "",
      pattern: ""
    });
    execResult = groupsRegex.exec(path.source);
  }
  return path;
}
__name(regexpToRegexp, "regexpToRegexp");
function arrayToRegexp(paths, keys, options) {
  var parts = paths.map(function(path) {
    return pathToRegexp(path, keys, options).source;
  });
  return new RegExp("(?:".concat(parts.join("|"), ")"), flags(options));
}
__name(arrayToRegexp, "arrayToRegexp");
function stringToRegexp(path, keys, options) {
  return tokensToRegexp(parse(path, options), keys, options);
}
__name(stringToRegexp, "stringToRegexp");
function tokensToRegexp(tokens, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.strict, strict = _a === void 0 ? false : _a, _b = options.start, start = _b === void 0 ? true : _b, _c = options.end, end = _c === void 0 ? true : _c, _d = options.encode, encode = _d === void 0 ? function(x) {
    return x;
  } : _d, _e = options.delimiter, delimiter = _e === void 0 ? "/#?" : _e, _f = options.endsWith, endsWith = _f === void 0 ? "" : _f;
  var endsWithRe = "[".concat(escapeString(endsWith), "]|$");
  var delimiterRe = "[".concat(escapeString(delimiter), "]");
  var route = start ? "^" : "";
  for (var _i = 0, tokens_1 = tokens; _i < tokens_1.length; _i++) {
    var token = tokens_1[_i];
    if (typeof token === "string") {
      route += escapeString(encode(token));
    } else {
      var prefix = escapeString(encode(token.prefix));
      var suffix = escapeString(encode(token.suffix));
      if (token.pattern) {
        if (keys)
          keys.push(token);
        if (prefix || suffix) {
          if (token.modifier === "+" || token.modifier === "*") {
            var mod = token.modifier === "*" ? "?" : "";
            route += "(?:".concat(prefix, "((?:").concat(token.pattern, ")(?:").concat(suffix).concat(prefix, "(?:").concat(token.pattern, "))*)").concat(suffix, ")").concat(mod);
          } else {
            route += "(?:".concat(prefix, "(").concat(token.pattern, ")").concat(suffix, ")").concat(token.modifier);
          }
        } else {
          if (token.modifier === "+" || token.modifier === "*") {
            throw new TypeError('Can not repeat "'.concat(token.name, '" without a prefix and suffix'));
          }
          route += "(".concat(token.pattern, ")").concat(token.modifier);
        }
      } else {
        route += "(?:".concat(prefix).concat(suffix, ")").concat(token.modifier);
      }
    }
  }
  if (end) {
    if (!strict)
      route += "".concat(delimiterRe, "?");
    route += !options.endsWith ? "$" : "(?=".concat(endsWithRe, ")");
  } else {
    var endToken = tokens[tokens.length - 1];
    var isEndDelimited = typeof endToken === "string" ? delimiterRe.indexOf(endToken[endToken.length - 1]) > -1 : endToken === void 0;
    if (!strict) {
      route += "(?:".concat(delimiterRe, "(?=").concat(endsWithRe, "))?");
    }
    if (!isEndDelimited) {
      route += "(?=".concat(delimiterRe, "|").concat(endsWithRe, ")");
    }
  }
  return new RegExp(route, flags(options));
}
__name(tokensToRegexp, "tokensToRegexp");
function pathToRegexp(path, keys, options) {
  if (path instanceof RegExp)
    return regexpToRegexp(path, keys);
  if (Array.isArray(path))
    return arrayToRegexp(path, keys, options);
  return stringToRegexp(path, keys, options);
}
__name(pathToRegexp, "pathToRegexp");

// ../node_modules/wrangler/templates/pages-template-worker.ts
var escapeRegex = /[.+?^${}()|[\]\\]/g;
function* executeRequest(request) {
  const requestPath = new URL(request.url).pathname;
  for (const route of [...routes].reverse()) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult) {
      for (const handler of route.middlewares.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: mountMatchResult.path
        };
      }
    }
  }
  for (const route of routes) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: true
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult && route.modules.length) {
      for (const handler of route.modules.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: matchResult.path
        };
      }
      break;
    }
  }
}
__name(executeRequest, "executeRequest");
var pages_template_worker_default = {
  async fetch(originalRequest, env, workerContext) {
    let request = originalRequest;
    const handlerIterator = executeRequest(request);
    let data = {};
    let isFailOpen = false;
    const next = /* @__PURE__ */ __name(async (input, init) => {
      if (input !== void 0) {
        let url = input;
        if (typeof input === "string") {
          url = new URL(input, request.url).toString();
        }
        request = new Request(url, init);
      }
      const result = handlerIterator.next();
      if (result.done === false) {
        const { handler, params, path } = result.value;
        const context = {
          request: new Request(request.clone()),
          functionPath: path,
          next,
          params,
          get data() {
            return data;
          },
          set data(value) {
            if (typeof value !== "object" || value === null) {
              throw new Error("context.data must be an object");
            }
            data = value;
          },
          env,
          waitUntil: workerContext.waitUntil.bind(workerContext),
          passThroughOnException: /* @__PURE__ */ __name(() => {
            isFailOpen = true;
          }, "passThroughOnException")
        };
        const response = await handler(context);
        if (!(response instanceof Response)) {
          throw new Error("Your Pages function should return a Response");
        }
        return cloneResponse(response);
      } else if ("ASSETS") {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      } else {
        const response = await fetch(request);
        return cloneResponse(response);
      }
    }, "next");
    try {
      return await next();
    } catch (error) {
      if (isFailOpen) {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      }
      throw error;
    }
  }
};
var cloneResponse = /* @__PURE__ */ __name((response) => (
  // https://fetch.spec.whatwg.org/#null-body-status
  new Response(
    [101, 204, 205, 304].includes(response.status) ? null : response.body,
    response
  )
), "cloneResponse");
export {
  pages_template_worker_default as default
};
