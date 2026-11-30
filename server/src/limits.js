const crypto = require('crypto');

const num = (name, fallback) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

// Every limit is overridable via env. Defaults are deliberately conservative
// so a leaked key or a client bug cannot run up a large Sarvam/Anthropic bill.
const LIMITS = {
  ratePerMinute: num('RATE_LIMIT_PER_MIN', 20),
  dailyCap: num('DAILY_REQUEST_CAP', 1000),
  maxAudioSeconds: num('MAX_AUDIO_SECONDS', 30),
  maxSchemaBytes: num('MAX_SCHEMA_BYTES', 20 * 1024),
  maxIntents: num('MAX_INTENTS', 20),
  maxHints: num('MAX_HINTS', 100),
  maxHintChars: num('MAX_HINT_CHARS', 60),
};

const hits = new Map(); // ip -> [timestamps]
let day = new Date().toISOString().slice(0, 10);
let dayCount = 0;

function rateLimit(req, res, next) {
  const now = Date.now();

  const today = new Date(now).toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    dayCount = 0;
  }
  if (dayCount >= LIMITS.dailyCap) {
    res.set('Retry-After', '3600');
    return res.status(429).json({ error: 'Daily request cap reached', code: 'DAILY_CAP_REACHED' });
  }

  const recent = (hits.get(req.ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= LIMITS.ratePerMinute) {
    res.set('Retry-After', '60');
    return res.status(429).json({ error: 'Too many requests', code: 'RATE_LIMITED' });
  }
  recent.push(now);
  hits.set(req.ip, recent);
  dayCount += 1;

  if (hits.size > 10000) {
    for (const [ip, ts] of hits) {
      if (!ts.some((t) => now - t < 60000)) hits.delete(ip);
    }
  }
  next();
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

// Returns an error string, or null if schema and hints are within bounds.
function validateInputs(rawSchema, schema, hints) {
  if (Buffer.byteLength(rawSchema, 'utf8') > LIMITS.maxSchemaBytes) {
    return `Schema exceeds ${LIMITS.maxSchemaBytes} bytes`;
  }
  if (schema.length > LIMITS.maxIntents) {
    return `Schema has more than ${LIMITS.maxIntents} intents`;
  }
  if (hints.length > LIMITS.maxHints) {
    return `More than ${LIMITS.maxHints} hints`;
  }
  return null;
}

module.exports = { LIMITS, rateLimit, safeEqual, validateInputs };
