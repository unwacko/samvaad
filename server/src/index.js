require('dotenv').config();

const fs = require('fs');
const path = require('path');
const os = require('os');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');

const { convertToWav } = require('./convert');
const { transcribeAudio, textToSpeech } = require('./sarvam');
const { extractIntent } = require('./intent');
const { rateLimit, safeEqual, validateInputs } = require('./limits');

const PORT = process.env.PORT || 3000;
const log = (...args) => console.log(`[${new Date().toTimeString().slice(0, 8)}]`, ...args);
const errLog = (...args) => console.error(`[${new Date().toTimeString().slice(0, 8)}] ERROR:`, ...args);

const supabase =
  process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY)
    : null;

const app = express();
app.set('trust proxy', 1);
app.use(cors({ origin: '*' }));
app.use(express.json());

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, os.tmpdir()),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname) || '';
      cb(null, `samvaad-${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function safeUnlink(p) {
  if (!p) return;
  fs.unlink(p, () => {});
}

function logToSupabase(row) {
  if (!supabase) return;
  supabase
    .from('samvaad_requests')
    .insert(row)
    .then(({ error }) => {
      if (error) errLog('Supabase insert failed:', error.message);
    })
    .catch((e) => errLog('Supabase insert threw:', e.message));
}

function buildConfirmation(intentResult) {
  if (!intentResult || !intentResult.intent) return null;
  const p = intentResult.params || {};

  switch (intentResult.intent) {
    case 'log_order': {
      const items = Array.isArray(p.items) ? p.items : [];
      const count = items.length;
      const payment = p.payment ? `, ${p.payment}` : '';
      if (count === 1) return `Order logged. ${items[0].product || 'item'}, quantity ${items[0].qty || 1}${payment}.`;
      if (count > 1) return `Order logged. ${count} items${payment}.`;
      return 'Order logged.';
    }
    case 'mark_visit':
      return `Visit marked at ${p.shop_name || 'shop'}.`;
    case 'open_shop':
      return `Opening ${p.shop_name || 'shop'}.`;
    default:
      return 'Done.';
  }
}

const DEFAULT_API_KEY = 'demo_key_for_testing';

app.get('/health', (req, res) => {
  const sarvam = Boolean(process.env.SARVAM_API_KEY);
  const anthropic = Boolean(process.env.ANTHROPIC_API_KEY);
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    keysConfigured: sarvam && anthropic,
    keys: {
      SARVAM_API_KEY: sarvam ? 'set' : 'key not set',
      ANTHROPIC_API_KEY: anthropic ? 'set' : 'key not set',
    },
  });
});

function requireApiKey(req, res, next) {
  const expected = process.env.API_KEY || DEFAULT_API_KEY;
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (token === null || !safeEqual(token, expected)) {
    return res.status(401).json({ error: 'Invalid or missing API key', code: 'UNAUTHORIZED' });
  }
  next();
}

// Public demo: serves the web demo and lets it call /demo/process without
// shipping API_KEY to the browser. Same rate limits and caps as /process.
// Set DEMO_ENABLED=false to turn the public demo off.
const DEMO_ENABLED = process.env.DEMO_ENABLED !== 'false';
if (DEMO_ENABLED) {
  app.use(express.static(path.join(__dirname, '..', 'public')));
}
function demoAuth(req, res, next) {
  if (!DEMO_ENABLED) return res.status(404).json({ error: 'Demo disabled', code: 'DEMO_DISABLED' });
  req.headers.authorization = `Bearer ${process.env.API_KEY || DEFAULT_API_KEY}`;
  next();
}

const processHandler = async (req, res) => {
  const startTime = Date.now();
  let uploadPath = req.file ? req.file.path : null;
  let wavPath = null;
  let transcript = '';
  let language = req.body && req.body.language ? req.body.language : 'hinglish';
  let intentResult = null;
  let success = false;
  let errorMessage = null;

  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required', code: 'MISSING_AUDIO' });
    }

    log(`POST /process — file: ${req.file.originalname}, size: ${req.file.size} bytes, mime: ${req.file.mimetype}`);

    if (!req.body || !req.body.schema) {
      return res.status(400).json({ error: 'Schema is required', code: 'MISSING_SCHEMA' });
    }

    let schema;
    try {
      schema = JSON.parse(req.body.schema);
    } catch (_) {
      return res.status(400).json({ error: 'Schema must be valid JSON', code: 'INVALID_SCHEMA_JSON' });
    }
    if (!Array.isArray(schema)) {
      return res.status(400).json({ error: 'Schema must be an array of intents', code: 'INVALID_SCHEMA_SHAPE' });
    }

    let hints = [];
    if (req.body.context) {
      try {
        const parsedCtx = JSON.parse(req.body.context);
        if (Array.isArray(parsedCtx)) hints = parsedCtx;
      } catch (_) {}
    }

    const inputError = validateInputs(req.body.schema, schema, hints);
    if (inputError) {
      return res.status(400).json({ error: inputError, code: 'INPUT_TOO_LARGE' });
    }

    if (!process.env.SARVAM_API_KEY || !process.env.ANTHROPIC_API_KEY) {
      const missing = [];
      if (!process.env.SARVAM_API_KEY) missing.push('SARVAM_API_KEY');
      if (!process.env.ANTHROPIC_API_KEY) missing.push('ANTHROPIC_API_KEY');

      log(`POST /process called without API keys (${missing.join(', ')} missing) — returning key not set response`);
      const intentNames = schema.map((s) => s && s.name).filter(Boolean);
      return res.status(200).json({
        intent: null,
        confidence: 0,
        rawTranscript: '',
        suggestions: intentNames,
        keyNotSet: true,
        missingKeys: missing,
        message: 'Key not set: ' + missing.join(' and ') + ' required for speech & intent processing. Set keys in .env.',
      });
    }

    log('Step 1/3: Converting audio…');
    try {
      wavPath = await convertToWav(uploadPath);
    } catch (err) {
      errLog('Audio conversion failed:', err.message);
      return res.status(400).json({
        error: `Audio conversion failed: ${err.message}`,
        code: 'CONVERSION_FAILED',
      });
    }
    log('Step 1/3: ✓ Audio ready');

    log('Step 2/3: Transcribing via Sarvam…');
    transcript = await transcribeAudio(wavPath, language, hints);
    log(`Step 2/3: ✓ Transcript: "${transcript}"`);

    if (!transcript || !transcript.trim()) {
      const intentNames = schema.map((s) => s && s.name).filter(Boolean);
      const response = {
        intent: null,
        confidence: 0,
        rawTranscript: '',
        suggestions: intentNames,
        message: 'No speech detected',
      };
      logToSupabase({
        transcript: '',
        intent: null,
        confidence: 0,
        language,
        success: false,
        error: null,
        duration_ms: Date.now() - startTime,
      });
      return res.json(response);
    }

    log('Step 3/3: Extracting intent via Claude Haiku…');
    intentResult = await extractIntent(transcript, schema, language);
    log(`Step 3/3: ✓ Intent: ${intentResult.intent} (confidence: ${intentResult.confidence})`);

    let ttsUrl = null;
    if (intentResult.intent && intentResult.confidence >= 0.6) {
      const confirmation = buildConfirmation(intentResult);
      if (confirmation) {
        ttsUrl = await textToSpeech(confirmation, language);
      }
    }

    const intentNames = schema.map((s) => s && s.name).filter(Boolean);
    const responseBody =
      intentResult.intent && intentResult.confidence >= 0.6
        ? {
            intent: intentResult.intent,
            params: intentResult.params || {},
            confidence: intentResult.confidence,
            rawTranscript: transcript,
            ttsUrl,
          }
        : {
            intent: null,
            confidence: 0,
            rawTranscript: transcript,
            suggestions: intentNames,
          };

    success = !!(intentResult.intent && intentResult.confidence >= 0.6);

    logToSupabase({
      transcript,
      intent: intentResult.intent,
      confidence: intentResult.confidence,
      language,
      success,
      error: null,
      duration_ms: Date.now() - startTime,
    });

    return res.json(responseBody);
  } catch (err) {
    errorMessage = err && err.message ? err.message : String(err);
    errLog(errorMessage);
    logToSupabase({
      transcript,
      intent: intentResult ? intentResult.intent : null,
      confidence: intentResult ? intentResult.confidence : 0,
      language,
      success: false,
      error: errorMessage,
      duration_ms: Date.now() - startTime,
    });
    return res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' });
  } finally {
    safeUnlink(uploadPath);
    safeUnlink(wavPath);
  }
};

app.post('/process', requireApiKey, rateLimit, upload.single('audio'), processHandler);
app.post('/demo/process', demoAuth, requireApiKey, rateLimit, upload.single('audio'), processHandler);

app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Audio file exceeds 10MB limit', code: 'FILE_TOO_LARGE' });
  }
  errLog(err && err.message ? err.message : err);
  return res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' });
});

process.on('uncaughtException', (err) => errLog('uncaughtException:', err.message));
process.on('unhandledRejection', (err) => errLog('unhandledRejection:', err && err.message ? err.message : err));

app.listen(PORT, () => {
  log(`samvaad-api listening on port ${PORT}`);
});
