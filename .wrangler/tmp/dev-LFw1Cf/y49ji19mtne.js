var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// .wrangler/tmp/pages-w0jBM0/functionsWorker-0.9841035020367148.mjs
import { Writable } from "node:stream";
import { EventEmitter } from "node:events";
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
// @__NO_SIDE_EFFECTS__
function createNotImplementedError(name) {
  return new Error(`[unenv] ${name} is not implemented yet!`);
}
__name(createNotImplementedError, "createNotImplementedError");
__name2(createNotImplementedError, "createNotImplementedError");
// @__NO_SIDE_EFFECTS__
function notImplemented(name) {
  const fn = /* @__PURE__ */ __name2(() => {
    throw /* @__PURE__ */ createNotImplementedError(name);
  }, "fn");
  return Object.assign(fn, { __unenv__: true });
}
__name(notImplemented, "notImplemented");
__name2(notImplemented, "notImplemented");
// @__NO_SIDE_EFFECTS__
function notImplementedClass(name) {
  return class {
    __unenv__ = true;
    constructor() {
      throw new Error(`[unenv] ${name} is not implemented yet!`);
    }
  };
}
__name(notImplementedClass, "notImplementedClass");
__name2(notImplementedClass, "notImplementedClass");
var _timeOrigin = globalThis.performance?.timeOrigin ?? Date.now();
var _performanceNow = globalThis.performance?.now ? globalThis.performance.now.bind(globalThis.performance) : () => Date.now() - _timeOrigin;
var nodeTiming = {
  name: "node",
  entryType: "node",
  startTime: 0,
  duration: 0,
  nodeStart: 0,
  v8Start: 0,
  bootstrapComplete: 0,
  environment: 0,
  loopStart: 0,
  loopExit: 0,
  idleTime: 0,
  uvMetricsInfo: {
    loopCount: 0,
    events: 0,
    eventsWaiting: 0
  },
  detail: void 0,
  toJSON() {
    return this;
  }
};
var PerformanceEntry = class {
  static {
    __name(this, "PerformanceEntry");
  }
  static {
    __name2(this, "PerformanceEntry");
  }
  __unenv__ = true;
  detail;
  entryType = "event";
  name;
  startTime;
  constructor(name, options) {
    this.name = name;
    this.startTime = options?.startTime || _performanceNow();
    this.detail = options?.detail;
  }
  get duration() {
    return _performanceNow() - this.startTime;
  }
  toJSON() {
    return {
      name: this.name,
      entryType: this.entryType,
      startTime: this.startTime,
      duration: this.duration,
      detail: this.detail
    };
  }
};
var PerformanceMark = class PerformanceMark2 extends PerformanceEntry {
  static {
    __name(this, "PerformanceMark2");
  }
  static {
    __name2(this, "PerformanceMark");
  }
  entryType = "mark";
  constructor() {
    super(...arguments);
  }
  get duration() {
    return 0;
  }
};
var PerformanceMeasure = class extends PerformanceEntry {
  static {
    __name(this, "PerformanceMeasure");
  }
  static {
    __name2(this, "PerformanceMeasure");
  }
  entryType = "measure";
};
var PerformanceResourceTiming = class extends PerformanceEntry {
  static {
    __name(this, "PerformanceResourceTiming");
  }
  static {
    __name2(this, "PerformanceResourceTiming");
  }
  entryType = "resource";
  serverTiming = [];
  connectEnd = 0;
  connectStart = 0;
  decodedBodySize = 0;
  domainLookupEnd = 0;
  domainLookupStart = 0;
  encodedBodySize = 0;
  fetchStart = 0;
  initiatorType = "";
  name = "";
  nextHopProtocol = "";
  redirectEnd = 0;
  redirectStart = 0;
  requestStart = 0;
  responseEnd = 0;
  responseStart = 0;
  secureConnectionStart = 0;
  startTime = 0;
  transferSize = 0;
  workerStart = 0;
  responseStatus = 0;
};
var PerformanceObserverEntryList = class {
  static {
    __name(this, "PerformanceObserverEntryList");
  }
  static {
    __name2(this, "PerformanceObserverEntryList");
  }
  __unenv__ = true;
  getEntries() {
    return [];
  }
  getEntriesByName(_name, _type) {
    return [];
  }
  getEntriesByType(type) {
    return [];
  }
};
var Performance = class {
  static {
    __name(this, "Performance");
  }
  static {
    __name2(this, "Performance");
  }
  __unenv__ = true;
  timeOrigin = _timeOrigin;
  eventCounts = /* @__PURE__ */ new Map();
  _entries = [];
  _resourceTimingBufferSize = 0;
  navigation = void 0;
  timing = void 0;
  timerify(_fn, _options) {
    throw /* @__PURE__ */ createNotImplementedError("Performance.timerify");
  }
  get nodeTiming() {
    return nodeTiming;
  }
  eventLoopUtilization() {
    return {};
  }
  markResourceTiming() {
    return new PerformanceResourceTiming("");
  }
  onresourcetimingbufferfull = null;
  now() {
    if (this.timeOrigin === _timeOrigin) {
      return _performanceNow();
    }
    return Date.now() - this.timeOrigin;
  }
  clearMarks(markName) {
    this._entries = markName ? this._entries.filter((e) => e.name !== markName) : this._entries.filter((e) => e.entryType !== "mark");
  }
  clearMeasures(measureName) {
    this._entries = measureName ? this._entries.filter((e) => e.name !== measureName) : this._entries.filter((e) => e.entryType !== "measure");
  }
  clearResourceTimings() {
    this._entries = this._entries.filter((e) => e.entryType !== "resource" || e.entryType !== "navigation");
  }
  getEntries() {
    return this._entries;
  }
  getEntriesByName(name, type) {
    return this._entries.filter((e) => e.name === name && (!type || e.entryType === type));
  }
  getEntriesByType(type) {
    return this._entries.filter((e) => e.entryType === type);
  }
  mark(name, options) {
    const entry = new PerformanceMark(name, options);
    this._entries.push(entry);
    return entry;
  }
  measure(measureName, startOrMeasureOptions, endMark) {
    let start;
    let end;
    if (typeof startOrMeasureOptions === "string") {
      start = this.getEntriesByName(startOrMeasureOptions, "mark")[0]?.startTime;
      end = this.getEntriesByName(endMark, "mark")[0]?.startTime;
    } else {
      start = Number.parseFloat(startOrMeasureOptions?.start) || this.now();
      end = Number.parseFloat(startOrMeasureOptions?.end) || this.now();
    }
    const entry = new PerformanceMeasure(measureName, {
      startTime: start,
      detail: {
        start,
        end
      }
    });
    this._entries.push(entry);
    return entry;
  }
  setResourceTimingBufferSize(maxSize) {
    this._resourceTimingBufferSize = maxSize;
  }
  addEventListener(type, listener, options) {
    throw /* @__PURE__ */ createNotImplementedError("Performance.addEventListener");
  }
  removeEventListener(type, listener, options) {
    throw /* @__PURE__ */ createNotImplementedError("Performance.removeEventListener");
  }
  dispatchEvent(event) {
    throw /* @__PURE__ */ createNotImplementedError("Performance.dispatchEvent");
  }
  toJSON() {
    return this;
  }
};
var PerformanceObserver = class {
  static {
    __name(this, "PerformanceObserver");
  }
  static {
    __name2(this, "PerformanceObserver");
  }
  __unenv__ = true;
  static supportedEntryTypes = [];
  _callback = null;
  constructor(callback) {
    this._callback = callback;
  }
  takeRecords() {
    return [];
  }
  disconnect() {
    throw /* @__PURE__ */ createNotImplementedError("PerformanceObserver.disconnect");
  }
  observe(options) {
    throw /* @__PURE__ */ createNotImplementedError("PerformanceObserver.observe");
  }
  bind(fn) {
    return fn;
  }
  runInAsyncScope(fn, thisArg, ...args) {
    return fn.call(thisArg, ...args);
  }
  asyncId() {
    return 0;
  }
  triggerAsyncId() {
    return 0;
  }
  emitDestroy() {
    return this;
  }
};
var performance = globalThis.performance && "addEventListener" in globalThis.performance ? globalThis.performance : new Performance();
if (!("__unenv__" in performance)) {
  const proto = Performance.prototype;
  for (const key of Object.getOwnPropertyNames(proto)) {
    if (key !== "constructor" && !(key in performance)) {
      const desc = Object.getOwnPropertyDescriptor(proto, key);
      if (desc) {
        Object.defineProperty(performance, key, desc);
      }
    }
  }
}
globalThis.performance = performance;
globalThis.Performance = Performance;
globalThis.PerformanceEntry = PerformanceEntry;
globalThis.PerformanceMark = PerformanceMark;
globalThis.PerformanceMeasure = PerformanceMeasure;
globalThis.PerformanceObserver = PerformanceObserver;
globalThis.PerformanceObserverEntryList = PerformanceObserverEntryList;
globalThis.PerformanceResourceTiming = PerformanceResourceTiming;
var noop_default = Object.assign(() => {
}, { __unenv__: true });
var _console = globalThis.console;
var _ignoreErrors = true;
var _stderr = new Writable();
var _stdout = new Writable();
var log = _console?.log ?? noop_default;
var info = _console?.info ?? log;
var trace = _console?.trace ?? info;
var debug = _console?.debug ?? log;
var table = _console?.table ?? log;
var error = _console?.error ?? log;
var warn = _console?.warn ?? error;
var createTask = _console?.createTask ?? /* @__PURE__ */ notImplemented("console.createTask");
var clear = _console?.clear ?? noop_default;
var count = _console?.count ?? noop_default;
var countReset = _console?.countReset ?? noop_default;
var dir = _console?.dir ?? noop_default;
var dirxml = _console?.dirxml ?? noop_default;
var group = _console?.group ?? noop_default;
var groupEnd = _console?.groupEnd ?? noop_default;
var groupCollapsed = _console?.groupCollapsed ?? noop_default;
var profile = _console?.profile ?? noop_default;
var profileEnd = _console?.profileEnd ?? noop_default;
var time = _console?.time ?? noop_default;
var timeEnd = _console?.timeEnd ?? noop_default;
var timeLog = _console?.timeLog ?? noop_default;
var timeStamp = _console?.timeStamp ?? noop_default;
var Console = _console?.Console ?? /* @__PURE__ */ notImplementedClass("console.Console");
var _times = /* @__PURE__ */ new Map();
var _stdoutErrorHandler = noop_default;
var _stderrErrorHandler = noop_default;
var workerdConsole = globalThis["console"];
var {
  assert,
  clear: clear2,
  // @ts-expect-error undocumented public API
  context,
  count: count2,
  countReset: countReset2,
  // @ts-expect-error undocumented public API
  createTask: createTask2,
  debug: debug2,
  dir: dir2,
  dirxml: dirxml2,
  error: error2,
  group: group2,
  groupCollapsed: groupCollapsed2,
  groupEnd: groupEnd2,
  info: info2,
  log: log2,
  profile: profile2,
  profileEnd: profileEnd2,
  table: table2,
  time: time2,
  timeEnd: timeEnd2,
  timeLog: timeLog2,
  timeStamp: timeStamp2,
  trace: trace2,
  warn: warn2
} = workerdConsole;
Object.assign(workerdConsole, {
  Console,
  _ignoreErrors,
  _stderr,
  _stderrErrorHandler,
  _stdout,
  _stdoutErrorHandler,
  _times
});
var console_default = workerdConsole;
globalThis.console = console_default;
var hrtime = /* @__PURE__ */ Object.assign(/* @__PURE__ */ __name2(/* @__PURE__ */ __name(function hrtime2(startTime) {
  const now = Date.now();
  const seconds = Math.trunc(now / 1e3);
  const nanos = now % 1e3 * 1e6;
  if (startTime) {
    let diffSeconds = seconds - startTime[0];
    let diffNanos = nanos - startTime[0];
    if (diffNanos < 0) {
      diffSeconds = diffSeconds - 1;
      diffNanos = 1e9 + diffNanos;
    }
    return [diffSeconds, diffNanos];
  }
  return [seconds, nanos];
}, "hrtime2"), "hrtime"), { bigint: /* @__PURE__ */ __name2(/* @__PURE__ */ __name(function bigint() {
  return BigInt(Date.now() * 1e6);
}, "bigint"), "bigint") });
var ReadStream = class {
  static {
    __name(this, "ReadStream");
  }
  static {
    __name2(this, "ReadStream");
  }
  fd;
  isRaw = false;
  isTTY = false;
  constructor(fd) {
    this.fd = fd;
  }
  setRawMode(mode) {
    this.isRaw = mode;
    return this;
  }
};
var WriteStream = class {
  static {
    __name(this, "WriteStream");
  }
  static {
    __name2(this, "WriteStream");
  }
  fd;
  columns = 80;
  rows = 24;
  isTTY = false;
  constructor(fd) {
    this.fd = fd;
  }
  clearLine(dir3, callback) {
    callback && callback();
    return false;
  }
  clearScreenDown(callback) {
    callback && callback();
    return false;
  }
  cursorTo(x, y, callback) {
    callback && typeof callback === "function" && callback();
    return false;
  }
  moveCursor(dx, dy, callback) {
    callback && callback();
    return false;
  }
  getColorDepth(env2) {
    return 1;
  }
  hasColors(count3, env2) {
    return false;
  }
  getWindowSize() {
    return [this.columns, this.rows];
  }
  write(str, encoding, cb) {
    if (str instanceof Uint8Array) {
      str = new TextDecoder().decode(str);
    }
    try {
      console.log(str);
    } catch {
    }
    cb && typeof cb === "function" && cb();
    return false;
  }
};
var NODE_VERSION = "22.14.0";
var Process = class _Process extends EventEmitter {
  static {
    __name(this, "_Process");
  }
  static {
    __name2(this, "Process");
  }
  env;
  hrtime;
  nextTick;
  constructor(impl) {
    super();
    this.env = impl.env;
    this.hrtime = impl.hrtime;
    this.nextTick = impl.nextTick;
    for (const prop of [...Object.getOwnPropertyNames(_Process.prototype), ...Object.getOwnPropertyNames(EventEmitter.prototype)]) {
      const value = this[prop];
      if (typeof value === "function") {
        this[prop] = value.bind(this);
      }
    }
  }
  // --- event emitter ---
  emitWarning(warning, type, code) {
    console.warn(`${code ? `[${code}] ` : ""}${type ? `${type}: ` : ""}${warning}`);
  }
  emit(...args) {
    return super.emit(...args);
  }
  listeners(eventName) {
    return super.listeners(eventName);
  }
  // --- stdio (lazy initializers) ---
  #stdin;
  #stdout;
  #stderr;
  get stdin() {
    return this.#stdin ??= new ReadStream(0);
  }
  get stdout() {
    return this.#stdout ??= new WriteStream(1);
  }
  get stderr() {
    return this.#stderr ??= new WriteStream(2);
  }
  // --- cwd ---
  #cwd = "/";
  chdir(cwd2) {
    this.#cwd = cwd2;
  }
  cwd() {
    return this.#cwd;
  }
  // --- dummy props and getters ---
  arch = "";
  platform = "";
  argv = [];
  argv0 = "";
  execArgv = [];
  execPath = "";
  title = "";
  pid = 200;
  ppid = 100;
  get version() {
    return `v${NODE_VERSION}`;
  }
  get versions() {
    return { node: NODE_VERSION };
  }
  get allowedNodeEnvironmentFlags() {
    return /* @__PURE__ */ new Set();
  }
  get sourceMapsEnabled() {
    return false;
  }
  get debugPort() {
    return 0;
  }
  get throwDeprecation() {
    return false;
  }
  get traceDeprecation() {
    return false;
  }
  get features() {
    return {};
  }
  get release() {
    return {};
  }
  get connected() {
    return false;
  }
  get config() {
    return {};
  }
  get moduleLoadList() {
    return [];
  }
  constrainedMemory() {
    return 0;
  }
  availableMemory() {
    return 0;
  }
  uptime() {
    return 0;
  }
  resourceUsage() {
    return {};
  }
  // --- noop methods ---
  ref() {
  }
  unref() {
  }
  // --- unimplemented methods ---
  umask() {
    throw /* @__PURE__ */ createNotImplementedError("process.umask");
  }
  getBuiltinModule() {
    return void 0;
  }
  getActiveResourcesInfo() {
    throw /* @__PURE__ */ createNotImplementedError("process.getActiveResourcesInfo");
  }
  exit() {
    throw /* @__PURE__ */ createNotImplementedError("process.exit");
  }
  reallyExit() {
    throw /* @__PURE__ */ createNotImplementedError("process.reallyExit");
  }
  kill() {
    throw /* @__PURE__ */ createNotImplementedError("process.kill");
  }
  abort() {
    throw /* @__PURE__ */ createNotImplementedError("process.abort");
  }
  dlopen() {
    throw /* @__PURE__ */ createNotImplementedError("process.dlopen");
  }
  setSourceMapsEnabled() {
    throw /* @__PURE__ */ createNotImplementedError("process.setSourceMapsEnabled");
  }
  loadEnvFile() {
    throw /* @__PURE__ */ createNotImplementedError("process.loadEnvFile");
  }
  disconnect() {
    throw /* @__PURE__ */ createNotImplementedError("process.disconnect");
  }
  cpuUsage() {
    throw /* @__PURE__ */ createNotImplementedError("process.cpuUsage");
  }
  setUncaughtExceptionCaptureCallback() {
    throw /* @__PURE__ */ createNotImplementedError("process.setUncaughtExceptionCaptureCallback");
  }
  hasUncaughtExceptionCaptureCallback() {
    throw /* @__PURE__ */ createNotImplementedError("process.hasUncaughtExceptionCaptureCallback");
  }
  initgroups() {
    throw /* @__PURE__ */ createNotImplementedError("process.initgroups");
  }
  openStdin() {
    throw /* @__PURE__ */ createNotImplementedError("process.openStdin");
  }
  assert() {
    throw /* @__PURE__ */ createNotImplementedError("process.assert");
  }
  binding() {
    throw /* @__PURE__ */ createNotImplementedError("process.binding");
  }
  // --- attached interfaces ---
  permission = { has: /* @__PURE__ */ notImplemented("process.permission.has") };
  report = {
    directory: "",
    filename: "",
    signal: "SIGUSR2",
    compact: false,
    reportOnFatalError: false,
    reportOnSignal: false,
    reportOnUncaughtException: false,
    getReport: /* @__PURE__ */ notImplemented("process.report.getReport"),
    writeReport: /* @__PURE__ */ notImplemented("process.report.writeReport")
  };
  finalization = {
    register: /* @__PURE__ */ notImplemented("process.finalization.register"),
    unregister: /* @__PURE__ */ notImplemented("process.finalization.unregister"),
    registerBeforeExit: /* @__PURE__ */ notImplemented("process.finalization.registerBeforeExit")
  };
  memoryUsage = Object.assign(() => ({
    arrayBuffers: 0,
    rss: 0,
    external: 0,
    heapTotal: 0,
    heapUsed: 0
  }), { rss: /* @__PURE__ */ __name2(() => 0, "rss") });
  // --- undefined props ---
  mainModule = void 0;
  domain = void 0;
  // optional
  send = void 0;
  exitCode = void 0;
  channel = void 0;
  getegid = void 0;
  geteuid = void 0;
  getgid = void 0;
  getgroups = void 0;
  getuid = void 0;
  setegid = void 0;
  seteuid = void 0;
  setgid = void 0;
  setgroups = void 0;
  setuid = void 0;
  // internals
  _events = void 0;
  _eventsCount = void 0;
  _exiting = void 0;
  _maxListeners = void 0;
  _debugEnd = void 0;
  _debugProcess = void 0;
  _fatalException = void 0;
  _getActiveHandles = void 0;
  _getActiveRequests = void 0;
  _kill = void 0;
  _preload_modules = void 0;
  _rawDebug = void 0;
  _startProfilerIdleNotifier = void 0;
  _stopProfilerIdleNotifier = void 0;
  _tickCallback = void 0;
  _disconnect = void 0;
  _handleQueue = void 0;
  _pendingMessage = void 0;
  _channel = void 0;
  _send = void 0;
  _linkedBinding = void 0;
};
var globalProcess = globalThis["process"];
var getBuiltinModule = globalProcess.getBuiltinModule;
var workerdProcess = getBuiltinModule("node:process");
var unenvProcess = new Process({
  env: globalProcess.env,
  hrtime,
  // `nextTick` is available from workerd process v1
  nextTick: workerdProcess.nextTick
});
var { exit, features, platform } = workerdProcess;
var {
  _channel,
  _debugEnd,
  _debugProcess,
  _disconnect,
  _events,
  _eventsCount,
  _exiting,
  _fatalException,
  _getActiveHandles,
  _getActiveRequests,
  _handleQueue,
  _kill,
  _linkedBinding,
  _maxListeners,
  _pendingMessage,
  _preload_modules,
  _rawDebug,
  _send,
  _startProfilerIdleNotifier,
  _stopProfilerIdleNotifier,
  _tickCallback,
  abort,
  addListener,
  allowedNodeEnvironmentFlags,
  arch,
  argv,
  argv0,
  assert: assert2,
  availableMemory,
  binding,
  channel,
  chdir,
  config,
  connected,
  constrainedMemory,
  cpuUsage,
  cwd,
  debugPort,
  disconnect,
  dlopen,
  domain,
  emit,
  emitWarning,
  env,
  eventNames,
  execArgv,
  execPath,
  exitCode,
  finalization,
  getActiveResourcesInfo,
  getegid,
  geteuid,
  getgid,
  getgroups,
  getMaxListeners,
  getuid,
  hasUncaughtExceptionCaptureCallback,
  hrtime: hrtime3,
  initgroups,
  kill,
  listenerCount,
  listeners,
  loadEnvFile,
  mainModule,
  memoryUsage,
  moduleLoadList,
  nextTick,
  off,
  on,
  once,
  openStdin,
  permission,
  pid,
  ppid,
  prependListener,
  prependOnceListener,
  rawListeners,
  reallyExit,
  ref,
  release,
  removeAllListeners,
  removeListener,
  report,
  resourceUsage,
  send,
  setegid,
  seteuid,
  setgid,
  setgroups,
  setMaxListeners,
  setSourceMapsEnabled,
  setuid,
  setUncaughtExceptionCaptureCallback,
  sourceMapsEnabled,
  stderr,
  stdin,
  stdout,
  throwDeprecation,
  title,
  traceDeprecation,
  umask,
  unref,
  uptime,
  version,
  versions
} = unenvProcess;
var _process = {
  abort,
  addListener,
  allowedNodeEnvironmentFlags,
  hasUncaughtExceptionCaptureCallback,
  setUncaughtExceptionCaptureCallback,
  loadEnvFile,
  sourceMapsEnabled,
  arch,
  argv,
  argv0,
  chdir,
  config,
  connected,
  constrainedMemory,
  availableMemory,
  cpuUsage,
  cwd,
  debugPort,
  dlopen,
  disconnect,
  emit,
  emitWarning,
  env,
  eventNames,
  execArgv,
  execPath,
  exit,
  finalization,
  features,
  getBuiltinModule,
  getActiveResourcesInfo,
  getMaxListeners,
  hrtime: hrtime3,
  kill,
  listeners,
  listenerCount,
  memoryUsage,
  nextTick,
  on,
  off,
  once,
  pid,
  platform,
  ppid,
  prependListener,
  prependOnceListener,
  rawListeners,
  release,
  removeAllListeners,
  removeListener,
  report,
  resourceUsage,
  setMaxListeners,
  setSourceMapsEnabled,
  stderr,
  stdin,
  stdout,
  title,
  throwDeprecation,
  traceDeprecation,
  umask,
  uptime,
  version,
  versions,
  // @ts-expect-error old API
  domain,
  initgroups,
  moduleLoadList,
  reallyExit,
  openStdin,
  assert: assert2,
  binding,
  send,
  exitCode,
  channel,
  getegid,
  geteuid,
  getgid,
  getgroups,
  getuid,
  setegid,
  seteuid,
  setgid,
  setgroups,
  setuid,
  permission,
  mainModule,
  _events,
  _eventsCount,
  _exiting,
  _maxListeners,
  _debugEnd,
  _debugProcess,
  _fatalException,
  _getActiveHandles,
  _getActiveRequests,
  _kill,
  _preload_modules,
  _rawDebug,
  _startProfilerIdleNotifier,
  _stopProfilerIdleNotifier,
  _tickCallback,
  _disconnect,
  _handleQueue,
  _pendingMessage,
  _channel,
  _send,
  _linkedBinding
};
var process_default = _process;
globalThis.process = process_default;
var LONGITUD_MINIMA = 8;
var REGLAS_CONTRASENA = [
  { id: "largo", texto: `Al menos ${LONGITUD_MINIMA} caracteres`, patron: `^.{${LONGITUD_MINIMA},}$` },
  { id: "mayus", texto: "Una may\xFAscula", patron: "[A-Z\xC1\xC9\xCD\xD3\xDA\xD1]" },
  { id: "minus", texto: "Una min\xFAscula", patron: "[a-z\xE1\xE9\xED\xF3\xFA\xF1]" },
  { id: "numero", texto: "Un n\xFAmero", patron: "[0-9]" },
  { id: "simbolo", texto: "Un s\xEDmbolo (por ejemplo *)", patron: "[^A-Za-z0-9\\s]" }
];
var EJEMPLO_CONTRASENA = "entrenar.AI2026*";
var AVISO_CONTRASENA = "Evita secuencias muy conocidas (123456, password, tu nombre): el portal las rechaza por ser f\xE1ciles de adivinar.";
var RESUMEN_REGLAS = `${LONGITUD_MINIMA}+ caracteres, 1 may\xFAscula, 1 min\xFAscula, 1 n\xFAmero y 1 s\xEDmbolo`;
var REGLAS_PARA_BRIDGE = {
  reglas: REGLAS_CONTRASENA,
  ejemplo: EJEMPLO_CONTRASENA,
  aviso: AVISO_CONTRASENA,
  resumen: RESUMEN_REGLAS
};
var BRIDGE_CHANNEL = "byp-assist";
var BRIDGE_SOURCE = String.raw`
(function () {
  if (window.__bypBridge) return;
  window.__bypBridge = true;

  var CH = '${BRIDGE_CHANNEL}';
  // Requisitos de la contrasena, desde portalCoach.ts. Solo datos: el codigo de
  // abajo los pinta y los marca, y NO publica el valor que el usuario escribe.
  var REGLAS = ${JSON.stringify(REGLAS_PARA_BRIDGE)};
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
  function norm(s) {
    // Normaliza para comparar: quita tildes, pasa a minusculas y colapsa
    // espacios. Necesario porque el portal escribe 'Merida' donde nosotros
    // tenemos 'Merida' con tilde, o 'La Guaira' frente a 'Vargas'.
    return String(s == null ? '' : s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }
  // Marca la opcion de un <select> que coincida con value, probando primero
  // el atributo value y luego el texto visible.
  //
  // Hay que mirar los dos porque el portal no es homogeneo:
  //   - pais usa <option value="VE">Venezuela (+58)</option>: ahi el valor
  //     util es el CODIGO y el texto visible es otra cosa.
  //   - departamento y ciudadSel se generan como <option>Nombre</option>,
  //     sin atributo value: ahi el texto ES el valor.
  function selectByText(el, value) {
    var want = String(value == null ? "" : value);
    if (!want.trim()) return false;
    var wantNorm = norm(want);
    var opts = el.options;
    var i;
    for (i = 0; i < opts.length; i++) {
      if (String(opts[i].value).trim() === want) { el.selectedIndex = i; return true; }
    }
    for (i = 0; i < opts.length; i++) {
      if (norm(opts[i].textContent || opts[i].text) === wantNorm) { el.selectedIndex = i; return true; }
    }
    return false;
  }

  // Rellena un campo. En <select> busca la opcion por texto; en el resto no
  // toca nada si ya hay algo escrito (nunca pisamos al usuario) y dispara
  // input+change para que la cascada del portal reaccione.
  function fill(id, value) {
    if (value === null || value === undefined || value === '') return;
    var el = $(id);
    if (!el) return;
    var tag = (el.tagName || '').toLowerCase();
    if (tag === 'select') {
      // No respetamos el "solo si vacio": el valor por defecto del portal es
      // Colombia, asi que hay que forzar el cambio aunque haya algo puesto.
      if (selectByText(el, value)) fire(el, 'change');
      return;
    }
    if (String(el.value || '').trim() !== '') return;
    el.value = String(value);
    fire(el, 'input');
    fire(el, 'change');
  }

  // --- Mapeo de datos de ByP a campos de registro.html -----------------
  // El portal encadena los selects: cambiar 'pais' dispara cargarDeptos(),
  // que repuebla 'departamento'; cambiar 'departamento' dispara
  // cargarCiudades(), que a su vez decide si 'ciudad' es un select
  // ('ciudadSel') o un input de texto. Por eso el orden NO es libre: hay que
  // rellenar de arriba abajo y disparar el change de cada uno, o el select
  // siguiente se queda vacio porque su lista aun no existe.
  function prefill(v) {
    if (!v) return;

    // 1) Texto plano (sin dependencias).
    fill('pnom', v.pnom);
    fill('pape', v.pape);
    fill('sape', v.sape);
    fill('email', v.email);
    fill('cedula', v.cedula);
    fill('telefono', v.telefono);
    fill('nacDia', v.nacDia);
    fill('nacMes', v.nacMes);
    fill('nacAnio', v.nacAnio);

    // 2) Pais. Su change puebla 'departamento', asi que va PRIMERO. El
    //    portal arranca en Colombia y el proceso es solo de Venezuela, asi
    //    que se fuerza siempre.
    fill('pais', v.pais || 'VE');

    // 3) Departamento. Su change puebla 'ciudadSel'.
    fill('departamento', v.departamento);

    // 4) Ciudad. Puede ser select (Venezuela) o input (otros paises), y el
    //    portal decide cual segun el departamento. Probamos ambos.
    fill('ciudadSel', v.ciudad);
    fill('ciudad', v.ciudad);

    // 5) El resto, ya sin cascada.
    fill('parroquia', v.parroquia);
    fill('direccion', v.direccion);
    fill('unidad', v.unidad);
    fill('referencia', v.referencia);
    fill('entorno', 'residencial');

    post({ kind: 'prefilled' });
  }
  // --- Ayuda de la contrasena -------------------------------------------
  // El campo del portal anuncia 'Mínimo 8 caracteres' y eso es lo UNICO que
  // valida en el navegador. La complejidad la exige Supabase DESPUES, y llega
  // como un rechazo en ingles que el portal envuelve en un "intenta de nuevo".
  // Este bloque pone los requisitos a la vista, junto al campo, y los va marcando
  // mientras se escribe: el usuario deja de adivinar.
  //
  // NUNCA sale el valor de aqui: 'marcarReglas' lo lee para pintar los ✓/✘ y
  // devuelve un booleano, que es lo unico que se le manda al padre.
  function marcarReglas(valor) {
    var ok = true;
    for (var i = 0; i < REGLAS.reglas.length; i++) {
      var r = REGLAS.reglas[i];
      var cumple = new RegExp(r.patron).test(valor || '');
      var marca = document.getElementById('byp-pw-' + r.id);
      if (marca) {
        marca.textContent = cumple ? '\u2713' : '\u2022';
        marca.style.color = cumple ? '#1a7f37' : '#8a6d1f';
      }
      if (!cumple) ok = false;
    }
    var estado = document.getElementById('byp-pw-estado');
    if (estado) estado.textContent = ok ? 'Cumple los requisitos' : '';
    return ok;
  }

  function ayudaContrasena() {
    var inp = $('password');
    if (!inp || !inp.parentNode) return;
    var hint = document.getElementById('byp-pw-hint');
    // El portal re-renderiza el formulario al cambiar los selects: si nuestro
    // bloque quedo huerfano se rehace, en vez de dejar un duplicado.
    if (hint && hint.parentNode) return; // ya esta puesto y bien
    if (hint) hint.remove(); // huerfano tras un re-render: se descarta
    hint = document.createElement('div');
    hint.id = 'byp-pw-hint';
    hint.setAttribute('aria-live', 'polite');
    hint.style.cssText = 'margin-top:6px;font-size:12px;line-height:1.55;color:#5b5b5b';
    var html = '<strong>Tu contraseña necesita:</strong><ul style="margin:4px 0 0 18px;padding:0">';
    for (var i = 0; i < REGLAS.reglas.length; i++) {
      var r = REGLAS.reglas[i];
      html += '<li><span id="byp-pw-' + r.id + '" style="font-weight:700">\u2022</span> ' + r.texto + '</li>';
    }
    html += '</ul><div style="margin-top:4px">Ejemplo: <code>' + REGLAS.ejemplo + '</code></div>';
    html += '<div style="margin-top:2px">' + REGLAS.aviso + '</div>';
    html += '<div id="byp-pw-estado" style="margin-top:4px;font-weight:700;color:#1a7f37"></div>';
    hint.innerHTML = html;
    inp.parentNode.insertBefore(hint, inp.nextSibling);
    try { inp.setAttribute('aria-describedby', 'byp-pw-hint'); } catch (e) {}
  }

  function vigilarContrasena() {
    var inp = $('password');
    if (!inp) return;
    ayudaContrasena();
    if (inp.getAttribute('data-byp-pw') === '1') return; // listener ya puesto
    inp.setAttribute('data-byp-pw', '1');
    inp.addEventListener('input', function () {
      post({ kind: 'pwRules', cumple: marcarReglas(this.value) });
    }, true);
    post({ kind: 'pwRules', cumple: marcarReglas(inp.value || '') });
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
    gateCk: 'Acepta la politica de datos',
    // Paso propio para cuando el campo de contrasena esta a la vista: el coach
    // de arriba aprovecha para recordar los requisitos con el ejemplo.
    screenPassword: 'Elige tu contrasena'
  };
  function detectStep() {
    // registro.html marca el paso con [data-paso] hidden.
    var p1 = document.querySelector('[data-paso="1"]');
    var p2 = document.querySelector('[data-paso="2"]');
    if (p1 && p2) {
      if (visible(p2)) return { step: 'data-paso=2', label: STEP_LABELS['data-paso=2'] };
      if (visible(p1)) {
        var pw = $('password');
        if (pw && visible(pw)) return { step: 'screenPassword', label: STEP_LABELS.screenPassword };
        return { step: 'data-paso=1', label: STEP_LABELS['data-paso=1'] };
      }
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
      // El portal reescribe el formulario al validar el equipo y al cambiar de
      // paso. Al llegar a la contrasena se reinicia la ventana de sondeo para
      // tener otros 10s para volver a colgar el hint si el portal lo borra.
      if (s.step === 'screenPassword') arrancarSondeo();
    }
    // Idempotente: si el hint quedo huerfano, lo vuelve a poner.
    vigilarContrasena();
  }
  var iv = null;
  var ticks = 0;
  function arrancarSondeo() {
    if (iv) clearInterval(iv);
    ticks = 0;
    iv = setInterval(function () {
      pollStep();
      if (++ticks > 40) clearInterval(iv); // ~10s a 250ms
    }, 250);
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
    arrancarSondeo();
    vigilarContrasena();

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
})();
`;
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
var ROUTE_ALIASES = {
  "/registro": "registro.html",
  "/app": "app.html",
  "/capacitacion": "capacitacion.html",
  "/examen": "examen.html",
  "/firma": "firma.html",
  "/cita": "cita.html",
  "/pago": "pago.html",
  "/validacion": "validacion.html"
};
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
  "upgrade-insecure-requests",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://connect.facebook.net https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://www.google.com https://analytics.tiktok.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://www.facebook.com https://*.supabase.co https://www.google.com https://www.google.com.co https://www.google.co.ve https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://analytics.tiktok.com",
  "media-src 'self' blob: https://*.supabase.co https://pub-41ce403a1e6c428f87520adfd699204f.r2.dev",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://connect.facebook.net https://www.facebook.com https://www.google.com https://www.google.com.co https://www.google.co.ve https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://analytics.tiktok.com",
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
  "form-action 'self'"
].join("; ");
function isAllowed(rel) {
  if (rel.startsWith("assets/")) {
    return !rel.includes("..") && !rel.includes("//");
  }
  return ALLOWED_PAGES.has(rel);
}
__name(isAllowed, "isAllowed");
__name2(isAllowed, "isAllowed");
function rewriteHtml(html) {
  let out = html;
  out = out.split("window.location.origin").join(JSON.stringify(UPSTREAM));
  out = out.replace(/(["'])assets\//g, "$1" + PREFIX + "/assets/");
  for (const page of ALLOWED_PAGES) {
    out = out.replace(new RegExp(`(['"])` + page + "\\b", "g"), "$1" + PREFIX + "/" + page);
  }
  for (const [route, page] of Object.entries(ROUTE_ALIASES)) {
    const escaped = route.replace(/\//g, "\\/");
    out = out.replace(
      new RegExp(`(\\shref=)(['"])` + escaped + "\\2", "g"),
      "$1$2" + PREFIX + "/" + page + "$2"
    );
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
__name2(rewriteHtml, "rewriteHtml");
async function onRequest(context2) {
  const { request, env: env2 } = context2;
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
  const alias = ROUTE_ALIASES["/" + decoded];
  if (alias) decoded = alias;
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
__name2(onRequest, "onRequest");
var UPSTREAM2 = "https://api.cedula.com.ve/api/v1";
var RATE_LIMIT = 20;
var RATE_WINDOW_MS = 6e4;
var MAX_DIGITS = 8;
var NACIONALIDADES = /* @__PURE__ */ new Set(["V", "E"]);
var JSON_HEADERS = {
  "Content-Type": "application/json; charset=UTF-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}
__name(json, "json");
__name2(json, "json");
var CNE_URLS = {
  // El nombre publicado por el CNE. Hoy no resuelve en DNS publico, pero si lo
  // vuelven a publicar esta es la URL correcta, y cuando el nombre no resuelve
  // el fallo es inmediato (no cuesta presupuesto).
  gob: "http://www.cne.gob.ve/web/registro_electoral/ce.php",
  // El mismo servicio por el dominio .gov.ve, cuyo apex si tiene IPs.
  gov: "http://www.cne.gov.ve/web/registro_electoral/ce.php"
};
var CNE_IPS = ["200.44.45.5", "190.9.130.14"];
var CNE_BUDGET_MS = 5500;
var CNE_INTENTO_MS = 2e3;
var CNE_COOLDOWN_MS = 5 * 6e4;
var cneCaidoHasta = 0;
var CNE_HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "es-VE,es;q=0.9,en;q=0.5",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
};
var ENTIDADES = {
  nbsp: " ",
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  aacute: "\xE1",
  eacute: "\xE9",
  iacute: "\xED",
  oacute: "\xF3",
  uacute: "\xFA",
  ntilde: "\xF1",
  uuml: "\xFC",
  Aacute: "\xC1",
  Eacute: "\xC9",
  Iacute: "\xCD",
  Oacute: "\xD3",
  Uacute: "\xDA",
  Ntilde: "\xD1"
};
function decodificar(texto) {
  return texto.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match2, codigo) => {
    if (codigo[0] === "#") {
      const hex = codigo[1] === "x" || codigo[1] === "X";
      const n = parseInt(codigo.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(n) && n > 0 && n <= 1114111 ? String.fromCodePoint(n) : match2;
    }
    return ENTIDADES[codigo] || ENTIDADES[codigo.toLowerCase()] || match2;
  });
}
__name(decodificar, "decodificar");
__name2(decodificar, "decodificar");
function celdasDe(html) {
  const celdas = [];
  const re = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    celdas.push(
      decodificar(m[1].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim()
    );
  }
  return celdas;
}
__name(celdasDe, "celdasDe");
__name2(celdasDe, "celdasDe");
var normalizar = /* @__PURE__ */ __name2((s) => (s || "").toLowerCase().replace(/[:.]/g, "").replace(/\s+/g, " ").trim(), "normalizar");
function valorDeEtiqueta(celdas, etiquetas) {
  const buscadas = etiquetas.map(normalizar);
  for (let i = 0; i < celdas.length - 1; i++) {
    if (buscadas.includes(normalizar(celdas[i]))) {
      const valor = celdas[i + 1];
      if (valor && !buscadas.includes(normalizar(valor))) return valor;
    }
  }
  return "";
}
__name(valorDeEtiqueta, "valorDeEtiqueta");
__name2(valorDeEtiqueta, "valorDeEtiqueta");
function sinPrefijo(valor) {
  return (valor || "").replace(/\s+/g, " ").trim().replace(/^(MUNICIPIO|PARROQUIA|ESTADO|EDO|MUN|PARQ|MP)(?=[\s.]|$)\s*\.?\s*/i, "").trim();
}
__name(sinPrefijo, "sinPrefijo");
__name2(sinPrefijo, "sinPrefijo");
function partirNombre(completo) {
  const partes = (completo || "").split(/\s+/).filter(Boolean);
  if (partes.length <= 1) {
    return {
      primer_nombre: partes[0] || "",
      segundo_nombre: "",
      primer_apellido: "",
      segundo_apellido: ""
    };
  }
  if (partes.length === 2) {
    return {
      primer_nombre: partes[0],
      segundo_nombre: "",
      primer_apellido: partes[1],
      segundo_apellido: ""
    };
  }
  if (partes.length === 3) {
    return {
      primer_nombre: partes[0],
      segundo_nombre: "",
      primer_apellido: partes[1],
      segundo_apellido: partes[2]
    };
  }
  return {
    primer_nombre: partes[0],
    segundo_nombre: partes[1],
    primer_apellido: partes.slice(2, -1).join(" "),
    segundo_apellido: partes[partes.length - 1]
  };
}
__name(partirNombre, "partirNombre");
__name2(partirNombre, "partirNombre");
var hits = /* @__PURE__ */ new Map();
function rateLimited(ip) {
  const now = Date.now();
  const prev = hits.get(ip);
  if (!prev || now - prev.start > RATE_WINDOW_MS) {
    hits.set(ip, { start: now, n: 1 });
    if (hits.size > 5e3) {
      for (const [k, v] of hits) if (now - v.start > RATE_WINDOW_MS) hits.delete(k);
    }
    return false;
  }
  prev.n += 1;
  return prev.n > RATE_LIMIT;
}
__name(rateLimited, "rateLimited");
__name2(rateLimited, "rateLimited");
function datosDeCNE(html, digitos) {
  const celdas = celdasDe(html);
  if (!celdas.length) return null;
  let nombre = valorDeEtiqueta(celdas, [
    "Nombre y Apellido",
    "Nombres y Apellidos",
    "Nombre"
  ]);
  let estado = valorDeEtiqueta(celdas, ["Estado"]);
  let municipio = valorDeEtiqueta(celdas, ["Municipio"]);
  let parroquia = valorDeEtiqueta(celdas, ["Parroquia"]);
  let centro = valorDeEtiqueta(celdas, ["Centro Electoral", "Centro", "Direcci\xF3n"]);
  if (!nombre) {
    const valores = [11, 13, 15, 17, 19, 21].map((i) => celdas[i] || "");
    const cedulaEnPagina = (valores[0] || "").replace(/\D/g, "");
    if (cedulaEnPagina && cedulaEnPagina.endsWith(digitos)) {
      nombre = valores[1];
      estado = valores[2];
      municipio = valores[3];
      parroquia = valores[4];
      centro = valores[5];
    }
  }
  nombre = (nombre || "").replace(/\s+/g, " ").trim();
  if (!nombre || nombre.split(" ").length < 2) return null;
  if (/no\s+(se\s+)?encuentra|sin\s+registro/i.test(nombre)) return null;
  return {
    nombre,
    estado: sinPrefijo(estado),
    municipio: sinPrefijo(municipio),
    parroquia: sinPrefijo(parroquia),
    centro: (centro || "").replace(/\s+/g, " ").trim()
  };
}
__name(datosDeCNE, "datosDeCNE");
__name2(datosDeCNE, "datosDeCNE");
function urlCNE(base, nac, digitos) {
  return `${base}?nacionalidad=${encodeURIComponent(nac)}&cedula=${encodeURIComponent(digitos)}`;
}
__name(urlCNE, "urlCNE");
__name2(urlCNE, "urlCNE");
async function consultarCNE(nac, digitos) {
  if (Date.now() < cneCaidoHasta) return null;
  const intentos = [
    { url: urlCNE(CNE_URLS.gob, nac, digitos) },
    ...CNE_IPS.map((ip) => ({
      url: urlCNE(CNE_URLS.gov, nac, digitos),
      cf: { resolveOverride: ip }
    })),
    { url: urlCNE(`http://${CNE_IPS[0]}/web/registro_electoral/ce.php`, nac, digitos) }
  ];
  const limite = Date.now() + CNE_BUDGET_MS;
  for (const intento of intentos) {
    const restante = limite - Date.now();
    if (restante <= 250) break;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), Math.min(CNE_INTENTO_MS, restante));
    try {
      const res = await fetch(intento.url, {
        method: "GET",
        headers: CNE_HEADERS,
        signal: ctrl.signal,
        ...intento.cf ? { cf: intento.cf } : {}
      });
      if (!res.ok) continue;
      const datos = datosDeCNE(await res.text(), digitos);
      if (datos) {
        cneCaidoHasta = 0;
        return datos;
      }
    } catch (e) {
      console.warn("cedula-ve: el CNE no respondio:", intento.url, e?.name || e);
    } finally {
      clearTimeout(t);
    }
  }
  cneCaidoHasta = Date.now() + CNE_COOLDOWN_MS;
  return null;
}
__name(consultarCNE, "consultarCNE");
__name2(consultarCNE, "consultarCNE");
async function onRequest2(context2) {
  const { request, env: env2 } = context2;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET" } });
  }
  const url = new URL(request.url);
  const ip = request.headers.get("CF-Connecting-IP") || "desconocida";
  if (rateLimited(ip)) {
    return json({ found: false, reason: "muchas_consultas" }, 429);
  }
  const crud = url.searchParams.get("cedula") ?? "";
  const nac = (url.searchParams.get("nacionalidad") ?? "V").toUpperCase();
  if (!NACIONALIDADES.has(nac)) {
    return json({ found: false, reason: "nacionalidad_invalida" });
  }
  const digitos = crud.replace(/\D/g, "").slice(0, MAX_DIGITS);
  if (digitos.length < 6) {
    return json({ found: false, reason: "cedula_invalida" });
  }
  const cne = await consultarCNE(nac, digitos);
  if (cne) {
    return json({
      found: true,
      fuente: "cne",
      nacionalidad: nac,
      cedula: digitos,
      ...partirNombre(cne.nombre),
      rif: "",
      cne: {
        estado: cne.estado,
        municipio: cne.municipio,
        parroquia: cne.parroquia,
        centro_electoral: cne.centro
      }
    });
  }
  const APP_ID = env2.CEDULA_APP_ID;
  const TOKEN = env2.CEDULA_TOKEN;
  if (!APP_ID || !TOKEN) {
    console.warn(
      "cedula-ve: sin respuesta del CNE y faltan CEDULA_APP_ID/CEDULA_TOKEN; se sigue sin autocompletar"
    );
    return json({ found: false, reason: "sin_configuracion" });
  }
  const upstreamUrl = `${UPSTREAM2}?app_id=${encodeURIComponent(APP_ID)}&token=${encodeURIComponent(TOKEN)}&nacionalidad=${encodeURIComponent(nac)}&cedula=${encodeURIComponent(digitos)}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 4e3);
  try {
    const upstream = await fetch(upstreamUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: ctrl.signal
    });
    if (!upstream.ok) {
      return json({ found: false, reason: "servicio_no_disponible" });
    }
    const crudo = await upstream.json();
    if (crudo?.error || !crudo?.data) {
      return json({ found: false, reason: "sin_registro" });
    }
    const d = crudo.data;
    return json({
      found: true,
      primer_nombre: d.primer_nombre || "",
      segundo_nombre: d.segundo_nombre || "",
      primer_apellido: d.primer_apellido || "",
      segundo_apellido: d.segundo_apellido || "",
      rif: d.rif || "",
      cne: {
        estado: d.cne?.estado || "",
        municipio: d.cne?.municipio || "",
        parroquia: d.cne?.parroquia || "",
        centro_electoral: d.cne?.centro_electoral || ""
      }
    });
  } catch (e) {
    console.warn("cedula-ve: upstream fallo o timeout:", e?.name || e);
    return json({ found: false, reason: "sin_red" });
  } finally {
    clearTimeout(t);
  }
}
__name(onRequest2, "onRequest2");
__name2(onRequest2, "onRequest");
var routes = [
  {
    routePath: "/empowerlink/:path*",
    mountPath: "/empowerlink",
    method: "",
    middlewares: [],
    modules: [onRequest]
  },
  {
    routePath: "/cedula-ve",
    mountPath: "/",
    method: "",
    middlewares: [],
    modules: [onRequest2]
  }
];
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
      var count3 = 1;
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
          count3--;
          if (count3 === 0) {
            j++;
            break;
          }
        } else if (str[j] === "(") {
          count3++;
          if (str[j + 1] !== "?") {
            throw new TypeError("Capturing groups are not allowed at ".concat(j));
          }
        }
        pattern += str[j++];
      }
      if (count3)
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
__name2(lexer, "lexer");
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
  var tryConsume = /* @__PURE__ */ __name2(function(type) {
    if (i < tokens.length && tokens[i].type === type)
      return tokens[i++].value;
  }, "tryConsume");
  var mustConsume = /* @__PURE__ */ __name2(function(type) {
    var value2 = tryConsume(type);
    if (value2 !== void 0)
      return value2;
    var _a2 = tokens[i], nextType = _a2.type, index = _a2.index;
    throw new TypeError("Unexpected ".concat(nextType, " at ").concat(index, ", expected ").concat(type));
  }, "mustConsume");
  var consumeText = /* @__PURE__ */ __name2(function() {
    var result2 = "";
    var value2;
    while (value2 = tryConsume("CHAR") || tryConsume("ESCAPED_CHAR")) {
      result2 += value2;
    }
    return result2;
  }, "consumeText");
  var isSafe = /* @__PURE__ */ __name2(function(value2) {
    for (var _i = 0, delimiter_1 = delimiter; _i < delimiter_1.length; _i++) {
      var char2 = delimiter_1[_i];
      if (value2.indexOf(char2) > -1)
        return true;
    }
    return false;
  }, "isSafe");
  var safePattern = /* @__PURE__ */ __name2(function(prefix2) {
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
__name2(parse, "parse");
function match(str, options) {
  var keys = [];
  var re = pathToRegexp(str, keys, options);
  return regexpToFunction(re, keys, options);
}
__name(match, "match");
__name2(match, "match");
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
    var _loop_1 = /* @__PURE__ */ __name2(function(i2) {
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
__name2(regexpToFunction, "regexpToFunction");
function escapeString(str) {
  return str.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
}
__name(escapeString, "escapeString");
__name2(escapeString, "escapeString");
function flags(options) {
  return options && options.sensitive ? "" : "i";
}
__name(flags, "flags");
__name2(flags, "flags");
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
__name2(regexpToRegexp, "regexpToRegexp");
function arrayToRegexp(paths, keys, options) {
  var parts = paths.map(function(path) {
    return pathToRegexp(path, keys, options).source;
  });
  return new RegExp("(?:".concat(parts.join("|"), ")"), flags(options));
}
__name(arrayToRegexp, "arrayToRegexp");
__name2(arrayToRegexp, "arrayToRegexp");
function stringToRegexp(path, keys, options) {
  return tokensToRegexp(parse(path, options), keys, options);
}
__name(stringToRegexp, "stringToRegexp");
__name2(stringToRegexp, "stringToRegexp");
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
__name2(tokensToRegexp, "tokensToRegexp");
function pathToRegexp(path, keys, options) {
  if (path instanceof RegExp)
    return regexpToRegexp(path, keys);
  if (Array.isArray(path))
    return arrayToRegexp(path, keys, options);
  return stringToRegexp(path, keys, options);
}
__name(pathToRegexp, "pathToRegexp");
__name2(pathToRegexp, "pathToRegexp");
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
__name2(executeRequest, "executeRequest");
var pages_template_worker_default = {
  async fetch(originalRequest, env2, workerContext) {
    let request = originalRequest;
    const handlerIterator = executeRequest(request);
    let data = {};
    let isFailOpen = false;
    const next = /* @__PURE__ */ __name2(async (input, init) => {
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
        const context2 = {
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
          env: env2,
          waitUntil: workerContext.waitUntil.bind(workerContext),
          passThroughOnException: /* @__PURE__ */ __name2(() => {
            isFailOpen = true;
          }, "passThroughOnException")
        };
        const response = await handler(context2);
        if (!(response instanceof Response)) {
          throw new Error("Your Pages function should return a Response");
        }
        return cloneResponse(response);
      } else if ("ASSETS") {
        const response = await env2["ASSETS"].fetch(request);
        return cloneResponse(response);
      } else {
        const response = await fetch(request);
        return cloneResponse(response);
      }
    }, "next");
    try {
      return await next();
    } catch (error3) {
      if (isFailOpen) {
        const response = await env2["ASSETS"].fetch(request);
        return cloneResponse(response);
      }
      throw error3;
    }
  }
};
var cloneResponse = /* @__PURE__ */ __name2((response) => (
  // https://fetch.spec.whatwg.org/#null-body-status
  new Response(
    [101, 204, 205, 304].includes(response.status) ? null : response.body,
    response
  )
), "cloneResponse");
var drainBody = /* @__PURE__ */ __name2(async (request, env2, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env2);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
__name2(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name2(async (request, env2, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env2);
  } catch (e) {
    const error3 = reduceError(e);
    const body = JSON.stringify(error3);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = pages_template_worker_default;
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
__name2(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env2, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env2, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
__name2(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env2, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env2, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");
__name2(__facade_invoke__, "__facade_invoke__");
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  static {
    __name(this, "___Facade_ScheduledController__");
  }
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name2(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name2(function(request, env2, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env2, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env2, ctx) {
      const dispatcher = /* @__PURE__ */ __name2(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env2, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env2, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
__name2(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name2((request, env2, ctx) => {
      this.env = env2;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name2((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
__name2(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;

// node_modules/wrangler/templates/pages-dev-util.ts
function isRoutingRuleMatch(pathname, routingRule) {
  if (!pathname) {
    throw new Error("Pathname is undefined.");
  }
  if (!routingRule) {
    throw new Error("Routing rule is undefined.");
  }
  const ruleRegExp = transformRoutingRuleToRegExp(routingRule);
  return pathname.match(ruleRegExp) !== null;
}
__name(isRoutingRuleMatch, "isRoutingRuleMatch");
function transformRoutingRuleToRegExp(rule) {
  let transformedRule;
  if (rule === "/" || rule === "/*") {
    transformedRule = rule;
  } else if (rule.endsWith("/*")) {
    transformedRule = `${rule.substring(0, rule.length - 2)}(/*)?`;
  } else if (rule.endsWith("/")) {
    transformedRule = `${rule.substring(0, rule.length - 1)}(/)?`;
  } else if (rule.endsWith("*")) {
    transformedRule = rule;
  } else {
    transformedRule = `${rule}(/)?`;
  }
  transformedRule = `^${transformedRule.replaceAll(/\./g, "\\.").replaceAll(/\*/g, ".*")}$`;
  return new RegExp(transformedRule);
}
__name(transformRoutingRuleToRegExp, "transformRoutingRuleToRegExp");

// .wrangler/tmp/pages-w0jBM0/y49ji19mtne.js
var define_ROUTES_default = {
  version: 1,
  include: ["/empowerlink/*", "/cedula-ve", "/cedula-ve/*"],
  exclude: []
};
var routes2 = define_ROUTES_default;
var pages_dev_pipeline_default = {
  fetch(request, env2, context2) {
    const { pathname } = new URL(request.url);
    for (const exclude of routes2.exclude) {
      if (isRoutingRuleMatch(pathname, exclude)) {
        return env2.ASSETS.fetch(request);
      }
    }
    for (const include of routes2.include) {
      if (isRoutingRuleMatch(pathname, include)) {
        const workerAsHandler = middleware_loader_entry_default;
        if (workerAsHandler.fetch === void 0) {
          throw new TypeError("Entry point missing `fetch` handler");
        }
        return workerAsHandler.fetch(request, env2, context2);
      }
    }
    return env2.ASSETS.fetch(request);
  }
};

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody2 = /* @__PURE__ */ __name(async (request, env2, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env2);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default2 = drainBody2;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError2(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError2(e.cause)
  };
}
__name(reduceError2, "reduceError");
var jsonError2 = /* @__PURE__ */ __name(async (request, env2, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env2);
  } catch (e) {
    const error3 = reduceError2(e);
    const body = JSON.stringify(error3);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default2 = jsonError2;

// .wrangler/tmp/bundle-X67Dit/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__2 = [
  middleware_ensure_req_body_drained_default2,
  middleware_miniflare3_json_error_default2
];
var middleware_insertion_facade_default2 = pages_dev_pipeline_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__2 = [];
function __facade_register__2(...args) {
  __facade_middleware__2.push(...args.flat());
}
__name(__facade_register__2, "__facade_register__");
function __facade_invokeChain__2(request, env2, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__2(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env2, ctx, middlewareCtx);
}
__name(__facade_invokeChain__2, "__facade_invokeChain__");
function __facade_invoke__2(request, env2, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__2(request, env2, ctx, dispatch, [
    ...__facade_middleware__2,
    finalMiddleware
  ]);
}
__name(__facade_invoke__2, "__facade_invoke__");

// .wrangler/tmp/bundle-X67Dit/middleware-loader.entry.ts
var __Facade_ScheduledController__2 = class ___Facade_ScheduledController__2 {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__2)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler2(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__2 === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__2.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__2) {
    __facade_register__2(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env2, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env2, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env2, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__2(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env2, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__2(request, env2, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler2, "wrapExportedHandler");
function wrapWorkerEntrypoint2(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__2 === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__2.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__2) {
    __facade_register__2(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env2, ctx) => {
      this.env = env2;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__2(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__2(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint2, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY2;
if (typeof middleware_insertion_facade_default2 === "object") {
  WRAPPED_ENTRY2 = wrapExportedHandler2(middleware_insertion_facade_default2);
} else if (typeof middleware_insertion_facade_default2 === "function") {
  WRAPPED_ENTRY2 = wrapWorkerEntrypoint2(middleware_insertion_facade_default2);
}
var middleware_loader_entry_default2 = WRAPPED_ENTRY2;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__2 as __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default2 as default
};
//# sourceMappingURL=y49ji19mtne.js.map
