"use strict";
var Samvaad = (() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __commonJS = (cb, mod) => function __require2() {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  };

  // src/intent-handler.js
  var require_intent_handler = __commonJS({
    "src/intent-handler.js"(exports, module) {
      "use strict";
      var IntentHandler = class {
        constructor() {
          this._intentCbs = [];
          this._errorCb = null;
          this._loadingCb = null;
        }
        registerIntentCallback(fn) {
          this._intentCbs.push(fn);
        }
        // Remove a previously registered intent callback (used by screen useEffect cleanup).
        unregisterIntentCallback(fn) {
          this._intentCbs = this._intentCbs.filter((cb) => cb !== fn);
        }
        registerErrorCallback(fn) {
          this._errorCb = fn;
        }
        registerLoadingCallback(fn) {
          this._loadingCb = fn;
        }
        fireIntent(intent) {
          for (const cb of this._intentCbs.slice()) {
            Promise.resolve().then(() => cb(intent)).catch(() => {
            });
          }
        }
        fireError(error) {
          if (typeof this._errorCb === "function") {
            Promise.resolve().then(() => this._errorCb(error)).catch(() => {
            });
          }
        }
        fireLoading(state) {
          if (typeof this._loadingCb === "function") {
            Promise.resolve().then(() => this._loadingCb(state)).catch(() => {
            });
          }
        }
      };
      module.exports = { IntentHandler };
    }
  });

  // src/clarification-ui.js
  var require_clarification_ui = __commonJS({
    "src/clarification-ui.js"(exports, module) {
      "use strict";
      var ClarificationUI = class {
        constructor() {
          this._visible = false;
          this._suggestions = [];
          this._onSelectCb = null;
          this._changeListeners = [];
        }
        show(suggestions, onSelect) {
          this._suggestions = Array.isArray(suggestions) ? suggestions : [];
          this._onSelectCb = onSelect;
          this._visible = true;
          this._notifyListeners();
        }
        hide() {
          this._visible = false;
          this._suggestions = [];
          this._onSelectCb = null;
          this._notifyListeners();
        }
        select(intentName) {
          if (typeof this._onSelectCb === "function") {
            this._onSelectCb(intentName);
          }
          this.hide();
        }
        isVisible() {
          return this._visible;
        }
        getSuggestions() {
          return this._suggestions;
        }
        onChange(listener) {
          this._changeListeners.push(listener);
          return () => {
            this._changeListeners = this._changeListeners.filter((l) => l !== listener);
          };
        }
        _notifyListeners() {
          this._changeListeners.forEach((l) => {
            try {
              l();
            } catch (_) {
            }
          });
        }
      };
      module.exports = { ClarificationUI };
    }
  });

  // src/utils.js
  var require_utils = __commonJS({
    "src/utils.js"(exports, module) {
      "use strict";
      var DAY_NAMES_HI = {
        somvar: 1,
        monday: 1,
        mangalvar: 2,
        tuesday: 2,
        budhvar: 3,
        wednesday: 3,
        guruvar: 4,
        brihaspativar: 4,
        thursday: 4,
        shukravar: 5,
        friday: 5,
        shanivar: 6,
        saturday: 6,
        ravivar: 0,
        itvaar: 0,
        sunday: 0
      };
      function pad(n) {
        return String(n).padStart(2, "0");
      }
      function toISODate(d) {
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      }
      function convertDateString(relative) {
        const val = relative.trim().toLowerCase();
        const today = /* @__PURE__ */ new Date();
        if (val === "aaj" || val === "today") return toISODate(today);
        if (val === "kal" || val === "tomorrow") {
          const d = new Date(today);
          d.setDate(d.getDate() + 1);
          return toISODate(d);
        }
        if (val === "parso" || val === "day after tomorrow") {
          const d = new Date(today);
          d.setDate(d.getDate() + 2);
          return toISODate(d);
        }
        if (val === "kal" || val === "yesterday") {
          const d = new Date(today);
          d.setDate(d.getDate() - 1);
          return toISODate(d);
        }
        const dayNum = DAY_NAMES_HI[val];
        if (dayNum !== void 0) {
          const d = new Date(today);
          const diff = (dayNum - d.getDay() + 7) % 7 || 7;
          d.setDate(d.getDate() + diff);
          return toISODate(d);
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(relative)) return relative;
        return relative;
      }
      function createErrorObject(code, message, originalError) {
        return { code, message, originalError: originalError || null };
      }
      function isNetworkError(err) {
        if (!err) return false;
        const msg = (err.message || "").toLowerCase();
        return err instanceof TypeError || msg.includes("network") || msg.includes("failed to fetch") || msg.includes("networkerror") || msg.includes("net::err") || msg.includes("econnrefused") || msg.includes("enotfound");
      }
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }
      function safeParseJSON(text, fallback) {
        try {
          return JSON.parse(text);
        } catch (_) {
          return fallback !== void 0 ? fallback : null;
        }
      }
      module.exports = { convertDateString, createErrorObject, isNetworkError, sleep, safeParseJSON };
    }
  });

  // src/api-client.js
  var require_api_client = __commonJS({
    "src/api-client.js"(exports, module) {
      "use strict";
      var { createErrorObject, isNetworkError, sleep } = require_utils();
      async function fetchWithTimeout(url, options, timeoutMs) {
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
          const fetchOptions = controller ? { ...options, signal: controller.signal } : options;
          return await fetch(url, fetchOptions);
        } catch (err) {
          if (err && err.name === "AbortError") {
            throw createErrorObject("TIMEOUT", `Request timed out after ${timeoutMs}ms`, err);
          }
          throw err;
        } finally {
          if (timer) clearTimeout(timer);
        }
      }
      async function postAudioToAPI(audioData, schema, language, apiUrl, apiKey, hints, config) {
        const maxRetries = config && config.maxRetries != null ? config.maxRetries : 3;
        const retryDelay = config && config.retryDelay != null ? config.retryDelay : 1e3;
        const timeout = config && config.timeout != null ? config.timeout : 3e4;
        const formData = new FormData();
        if (audioData instanceof Blob || audioData instanceof File) {
          const ext = audioData.type && audioData.type.includes("wav") ? "wav" : "webm";
          formData.append("audio", audioData, `recording.${ext}`);
        } else if (typeof audioData === "string" && audioData.startsWith("file://")) {
          const ext = audioData.split(".").pop().split("?")[0] || "m4a";
          const mime = ext === "wav" ? "audio/wav" : ext === "mp4" ? "audio/mp4" : "audio/m4a";
          formData.append("audio", { uri: audioData, name: `recording.${ext}`, type: mime });
        } else if (typeof audioData === "string") {
          try {
            const byteString = atob(audioData);
            const ab = new ArrayBuffer(byteString.length);
            const ia = new Uint8Array(ab);
            for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
            const blob = new Blob([ab], { type: "audio/wav" });
            formData.append("audio", blob, "recording.wav");
          } catch (e) {
            throw createErrorObject("AUDIO_ERROR", "Failed to encode audio data", e);
          }
        } else {
          throw createErrorObject("AUDIO_ERROR", "Invalid audio data format", null);
        }
        formData.append("schema", JSON.stringify(schema));
        formData.append("language", language || "hinglish");
        if (Array.isArray(hints) && hints.length > 0) {
          formData.append("context", JSON.stringify(hints));
        }
        const headers = { Authorization: `Bearer ${apiKey}` };
        let lastError = null;
        let attempt = 0;
        while (attempt <= maxRetries) {
          try {
            const response = await fetchWithTimeout(
              `${apiUrl}/process`,
              { method: "POST", headers, body: formData },
              timeout
            );
            if (!response.ok) {
              if (response.status >= 400 && response.status < 500) {
                let body = {};
                try {
                  body = await response.json();
                } catch (_) {
                }
                throw createErrorObject(
                  "API_ERROR",
                  body.error || `API returned ${response.status}`,
                  null
                );
              }
              lastError = createErrorObject("API_ERROR", `Server error ${response.status}`, null);
              attempt++;
              if (attempt <= maxRetries) await sleep(retryDelay * Math.pow(2, attempt - 1));
              continue;
            }
            let data;
            try {
              data = await response.json();
            } catch (e) {
              throw createErrorObject("API_ERROR", "Server returned invalid JSON", e);
            }
            return data;
          } catch (err) {
            if (err && err.code) throw err;
            if (isNetworkError(err)) {
              lastError = createErrorObject("NETWORK_ERROR", "Network request failed", err);
              attempt++;
              if (attempt <= maxRetries) await sleep(retryDelay * Math.pow(2, attempt - 1));
              continue;
            }
            throw createErrorObject("NETWORK_ERROR", err.message || "Unknown error", err);
          }
        }
        throw lastError || createErrorObject("NETWORK_ERROR", "Max retries exceeded", null);
      }
      module.exports = { postAudioToAPI };
    }
  });

  // src/rn-audio-recorder.js
  var require_rn_audio_recorder = __commonJS({
    "src/rn-audio-recorder.js"(exports, module) {
      "use strict";
      var { createErrorObject } = require_utils();
      function buildRecordingOptions(Audio2) {
        const presets = Audio2.RecordingOptionsPresets;
        if (presets && presets.HIGH_QUALITY) {
          return { ...presets.HIGH_QUALITY, isMeteringEnabled: true };
        }
        return {
          isMeteringEnabled: true,
          android: {
            extension: ".m4a",
            outputFormat: 2,
            // MPEG_4
            audioEncoder: 3,
            // AAC
            sampleRate: 44100,
            numberOfChannels: 2,
            bitRate: 128e3
          },
          ios: {
            extension: ".caf",
            audioQuality: 127,
            // MAX
            sampleRate: 44100,
            numberOfChannels: 2,
            bitRate: 128e3,
            linearPCMBitDepth: 16,
            linearPCMIsBigEndian: false,
            linearPCMIsFloat: false
          },
          web: {}
        };
      }
      var RNAudioRecorder = class {
        constructor() {
          this._recording = null;
          this._isRecording = false;
          this._levelInterval = null;
        }
        async start(onLevelChange) {
          if (this._isRecording) return;
          let Audio2;
          try {
            Audio2 = __require("expo-av").Audio;
          } catch (_) {
            throw createErrorObject("AUDIO_ERROR", "expo-av is not installed", null);
          }
          let permissions;
          try {
            permissions = await Audio2.requestPermissionsAsync();
          } catch (err) {
            throw createErrorObject("AUDIO_ERROR", "Could not request microphone permission", err);
          }
          if (!permissions.granted) {
            throw createErrorObject("AUDIO_ERROR", "Microphone permission denied", null);
          }
          await Audio2.setAudioModeAsync({
            allowsRecordingIOS: true,
            playsInSilentModeIOS: true
          });
          const recording = new Audio2.Recording();
          try {
            await recording.prepareToRecordAsync(buildRecordingOptions(Audio2));
            await recording.startAsync();
          } catch (err) {
            throw createErrorObject("AUDIO_ERROR", `Failed to start recording: ${err.message}`, err);
          }
          this._recording = recording;
          this._isRecording = true;
          if (typeof onLevelChange === "function") {
            this._levelInterval = setInterval(async () => {
              if (!this._isRecording || !this._recording) return;
              try {
                const status = await this._recording.getStatusAsync();
                if (status.isRecording && status.metering != null) {
                  const level = Math.max(0, Math.min(1, (status.metering + 60) / 60));
                  onLevelChange(level);
                }
              } catch (_) {
              }
            }, 33);
          }
        }
        async stop() {
          if (!this._isRecording) return null;
          if (this._levelInterval) {
            clearInterval(this._levelInterval);
            this._levelInterval = null;
          }
          try {
            await this._recording.stopAndUnloadAsync();
          } catch (err) {
            throw createErrorObject("AUDIO_ERROR", `Failed to stop recording: ${err.message}`, err);
          }
          const uri = this._recording.getURI();
          this._isRecording = false;
          this._recording = null;
          return uri;
        }
        isRecording() {
          return this._isRecording;
        }
      };
      module.exports = { RNAudioRecorder };
    }
  });

  // src/audio-recorder.js
  var require_audio_recorder = __commonJS({
    "src/audio-recorder.js"(exports, module) {
      "use strict";
      var { createErrorObject } = require_utils();
      function encodeWav(audioBuffer) {
        const TARGET_RATE = 16e3;
        const srcRate = audioBuffer.sampleRate;
        const ratio = srcRate / TARGET_RATE;
        const ch0 = audioBuffer.getChannelData(0);
        const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
        const numSamples = Math.ceil(audioBuffer.length / ratio);
        const dataLen = numSamples * 2;
        const wavBuf = new ArrayBuffer(44 + dataLen);
        const view = new DataView(wavBuf);
        const ws = (off2, s) => {
          for (let i = 0; i < s.length; i++) view.setUint8(off2 + i, s.charCodeAt(i));
        };
        ws(0, "RIFF");
        view.setUint32(4, 36 + dataLen, true);
        ws(8, "WAVE");
        ws(12, "fmt ");
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, TARGET_RATE, true);
        view.setUint32(28, TARGET_RATE * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        ws(36, "data");
        view.setUint32(40, dataLen, true);
        let off = 44;
        for (let i = 0; i < numSamples; i++) {
          const src = Math.min(Math.round(i * ratio), ch0.length - 1);
          const s = Math.max(-1, Math.min(1, ch1 ? (ch0[src] + ch1[src]) / 2 : ch0[src]));
          view.setInt16(off, s < 0 ? s * 32768 : s * 32767, true);
          off += 2;
        }
        return new Blob([wavBuf], { type: "audio/wav" });
      }
      var AudioRecorder = class {
        constructor() {
          this._mediaRecorder = null;
          this._chunks = [];
          this._stream = null;
          this._analyser = null;
          this._audioCtx = null;
          this._levelRaf = null;
          this._recording = false;
        }
        async start(onLevelChange) {
          if (this._recording) return;
          let stream;
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          } catch (err) {
            if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
              throw createErrorObject("AUDIO_ERROR", "Microphone permission denied", err);
            }
            throw createErrorObject("AUDIO_ERROR", "Could not access microphone", err);
          }
          this._stream = stream;
          this._chunks = [];
          try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (AC) {
              this._audioCtx = new AC();
              this._analyser = this._audioCtx.createAnalyser();
              this._analyser.fftSize = 256;
              this._audioCtx.createMediaStreamSource(stream).connect(this._analyser);
              this._startLevelPolling(onLevelChange);
            }
          } catch (_) {
          }
          const mimeType = this._getSupportedMimeType();
          this._mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
          this._mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) this._chunks.push(e.data);
          };
          this._mediaRecorder.start(100);
          this._recording = true;
        }
        _getSupportedMimeType() {
          const types = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
          for (const t of types) {
            if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(t)) return t;
          }
          return "";
        }
        _startLevelPolling(onLevelChange) {
          if (!this._analyser || typeof onLevelChange !== "function") return;
          const buf = new Uint8Array(this._analyser.frequencyBinCount);
          const tick = () => {
            if (!this._recording) return;
            this._analyser.getByteFrequencyData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) sum += buf[i];
            onLevelChange(sum / (buf.length * 255));
            this._levelRaf = requestAnimationFrame(tick);
          };
          this._levelRaf = requestAnimationFrame(tick);
        }
        async stop() {
          if (!this._recording) return new Blob([], { type: "audio/wav" });
          const rawBlob = await new Promise((resolve) => {
            this._mediaRecorder.onstop = () => {
              const mime = this._mediaRecorder.mimeType || "audio/webm";
              resolve(new Blob(this._chunks, { type: mime }));
            };
            this._mediaRecorder.stop();
          });
          this._cleanup();
          if (rawBlob.size < 1e3) {
            throw createErrorObject("AUDIO_ERROR", "Recording too short \u2014 please speak for at least 1 second", null);
          }
          const arrayBuf = await rawBlob.arrayBuffer();
          const AC = window.AudioContext || window.webkitAudioContext;
          const ctx = new AC();
          let decoded;
          try {
            decoded = await ctx.decodeAudioData(arrayBuf);
          } catch (e) {
            ctx.close();
            throw createErrorObject("AUDIO_ERROR", "Could not decode recorded audio", e);
          }
          ctx.close();
          return encodeWav(decoded);
        }
        _cleanup() {
          this._recording = false;
          if (this._levelRaf) cancelAnimationFrame(this._levelRaf);
          if (this._stream) {
            this._stream.getTracks().forEach((t) => t.stop());
            this._stream = null;
          }
          if (this._audioCtx) {
            this._audioCtx.close().catch(() => {
            });
            this._audioCtx = null;
            this._analyser = null;
          }
          this._chunks = [];
        }
        isRecording() {
          return this._recording;
        }
      };
      module.exports = { AudioRecorder };
    }
  });

  // src/index.js
  var require_src = __commonJS({
    "src/index.js"(exports, module) {
      var _React = null;
      function _getReact() {
        if (_React) return _React;
        try {
          _React = __require("react");
        } catch (_) {
        }
        return _React;
      }
      var { IntentHandler } = require_intent_handler();
      var { ClarificationUI } = require_clarification_ui();
      var { postAudioToAPI } = require_api_client();
      var { createErrorObject } = require_utils();
      var VALID_LANGUAGES = ["hinglish", "hi-IN", "en-IN"];
      function isValidUrl(str) {
        try {
          new URL(str);
          return true;
        } catch (_) {
          return false;
        }
      }
      function validateConfig(config) {
        if (!config || typeof config !== "object") throw new Error("Config must be an object");
        if (!config.apiKey || typeof config.apiKey !== "string") throw new Error("apiKey is required and must be a string");
        if (!config.apiUrl || typeof config.apiUrl !== "string") throw new Error("apiUrl is required and must be a string");
        if (!isValidUrl(config.apiUrl)) throw new Error(`apiUrl "${config.apiUrl}" is not a valid URL`);
        if (!config.language || !VALID_LANGUAGES.includes(config.language)) {
          throw new Error(`language must be one of: ${VALID_LANGUAGES.join(", ")}`);
        }
        if (!Array.isArray(config.intents) || config.intents.length === 0) {
          throw new Error("intents must be a non-empty array");
        }
        config.intents.forEach((intent, i) => {
          if (!intent || typeof intent.name !== "string") throw new Error(`intents[${i}].name is required`);
          if (typeof intent.description !== "string") throw new Error(`intents[${i}].description is required`);
          if (!Array.isArray(intent.params)) throw new Error(`intents[${i}].params must be an array`);
          intent.params.forEach((p, j) => {
            if (!p || typeof p.name !== "string") throw new Error(`intents[${i}].params[${j}].name is required`);
            if (!["string", "array", "date"].includes(p.type)) {
              throw new Error(`intents[${i}].params[${j}].type must be "string", "array", or "date"`);
            }
          });
        });
      }
      function detectPlatform() {
        if (typeof navigator !== "undefined" && navigator.product === "ReactNative") return "native";
        if (typeof window !== "undefined" && typeof window.document !== "undefined") return "web";
        return "node";
      }
      var VoiceSDKClass = class {
        constructor() {
          this._config = null;
          this._handler = new IntentHandler();
          this._clarification = new ClarificationUI();
          this._recorder = null;
          this._platform = detectPlatform();
        }
        init(config) {
          validateConfig(config);
          this._config = {
            apiKey: config.apiKey,
            apiUrl: config.apiUrl.replace(/\/$/, ""),
            language: config.language,
            intents: config.intents,
            hints: Array.isArray(config.hints) ? config.hints : [],
            confidenceThreshold: config.confidenceThreshold != null ? config.confidenceThreshold : 0.6,
            maxRetries: config.maxRetries != null ? config.maxRetries : 3,
            retryDelay: config.retryDelay != null ? config.retryDelay : 1e3,
            timeout: config.timeout != null ? config.timeout : 3e4
          };
          this._recorder = null;
        }
        // Allow callers to supply a custom recorder (e.g. a fixed web recorder
        // during local development, or a mock in tests).  Replaces whatever
        // the SDK would have created on the next startRecording() call.
        setRecorder(recorder) {
          this._recorder = recorder;
        }
        onIntent(callback) {
          this._handler.registerIntentCallback(callback);
        }
        onError(callback) {
          this._handler.registerErrorCallback(callback);
        }
        onLoading(callback) {
          this._handler.registerLoadingCallback(callback);
        }
        _getRecorder(onLevelChange) {
          if (this._platform === "native") {
            const { RNAudioRecorder } = require_rn_audio_recorder();
            if (!this._recorder) this._recorder = new RNAudioRecorder();
          } else {
            const { AudioRecorder } = require_audio_recorder();
            if (!this._recorder) this._recorder = new AudioRecorder();
          }
          return this._recorder;
        }
        async startRecording(onLevelChange) {
          if (!this._config) {
            this._handler.fireError(createErrorObject("INVALID_CONFIG", "VoiceSDK.init() must be called before recording", null));
            return;
          }
          const recorder = this._getRecorder();
          try {
            await recorder.start(onLevelChange || (() => {
            }));
            this._handler.fireLoading("recording");
          } catch (err) {
            const error = err && err.code ? err : createErrorObject("AUDIO_ERROR", err.message || "Failed to start recording", err);
            this._handler.fireError(error);
            throw error;
          }
        }
        async stopRecordingAndProcess() {
          if (!this._config) {
            this._handler.fireError(createErrorObject("INVALID_CONFIG", "VoiceSDK.init() must be called before processing", null));
            return;
          }
          const recorder = this._recorder;
          if (!recorder || !recorder.isRecording()) return;
          let audioData;
          try {
            audioData = await recorder.stop();
          } catch (err) {
            const error = err && err.code ? err : createErrorObject("AUDIO_ERROR", err.message || "Failed to stop recording", err);
            this._handler.fireError(error);
            return;
          }
          this._handler.fireLoading("processing");
          let apiResponse;
          try {
            apiResponse = await postAudioToAPI(
              audioData,
              this._config.intents,
              this._config.language,
              this._config.apiUrl,
              this._config.apiKey,
              this._config.hints,
              {
                maxRetries: this._config.maxRetries,
                retryDelay: this._config.retryDelay,
                timeout: this._config.timeout
              }
            );
          } catch (err) {
            const error = err && err.code ? err : createErrorObject("NETWORK_ERROR", err.message || "API request failed", err);
            this._handler.fireError(error);
            return;
          }
          const { intent, confidence, rawTranscript, ttsUrl, suggestions } = apiResponse;
          if (intent && confidence >= this._config.confidenceThreshold) {
            this._clarification.hide();
            this._handler.fireIntent({ name: intent, params: apiResponse.params || {}, confidence, rawTranscript, ttsUrl: ttsUrl || null });
            if (ttsUrl) {
              this._playTTS(ttsUrl).catch(() => {
              });
            }
          } else {
            const intentNames = this._config.intents.map((i) => i.name);
            const shown = Array.isArray(suggestions) && suggestions.length > 0 ? suggestions : intentNames;
            this._clarification.show(shown, (selectedName) => {
              this._handler.fireIntent({
                name: selectedName,
                params: {},
                confidence: 1,
                rawTranscript: rawTranscript || "",
                ttsUrl: null
              });
            });
          }
        }
        async _playTTS(url) {
          if (typeof Audio !== "undefined") {
            const audio = new Audio(url);
            await audio.play();
          }
        }
        getClarificationUI() {
          return this._clarification;
        }
        getConfig() {
          return this._config;
        }
        // Removes a previously registered intent callback (used by screen-level useEffect cleanups).
        offIntent(callback) {
          this._handler.unregisterIntentCallback(callback);
        }
      };
      var VoiceSDK = new VoiceSDKClass();
      function useVoice(onIntent) {
        const React = _getReact();
        if (!React) throw new Error("useVoice requires React. Install react and ensure your bundler resolves it from the host project.");
        const { useState, useEffect, useCallback, useRef } = React;
        const [isRecording, setIsRecording] = useState(false);
        const [isProcessing, setIsProcessing] = useState(false);
        const [error, setError] = useState(null);
        const [level, setLevel] = useState(0);
        const onIntentRef = useRef(onIntent);
        useEffect(() => {
          onIntentRef.current = onIntent;
        }, [onIntent]);
        useEffect(() => {
          VoiceSDK.onLoading((state) => {
            if (state === "recording") {
              setIsRecording(true);
              setIsProcessing(false);
              setError(null);
            } else if (state === "processing") {
              setIsRecording(false);
              setIsProcessing(true);
            }
          });
          VoiceSDK.onError((err) => {
            setError(err);
            setIsRecording(false);
            setIsProcessing(false);
          });
          const intentCb = (intent) => {
            setIsProcessing(false);
            if (typeof onIntentRef.current === "function") {
              onIntentRef.current(intent);
            }
          };
          VoiceSDK.onIntent(intentCb);
          return () => {
            VoiceSDK.offIntent(intentCb);
          };
        }, []);
        const startRecording = useCallback(async () => {
          setError(null);
          setLevel(0);
          try {
            await VoiceSDK.startRecording((lvl) => setLevel(lvl));
          } catch (_) {
            setIsRecording(false);
          }
        }, []);
        const stopAndProcess = useCallback(async () => {
          try {
            await VoiceSDK.stopRecordingAndProcess();
          } catch (_) {
          } finally {
            setIsProcessing(false);
          }
        }, []);
        return { isRecording, isProcessing, error, level, startRecording, stopAndProcess };
      }
      module.exports = { VoiceSDK, VoiceSDKClass, useVoice };
    }
  });
  return require_src();
})();
