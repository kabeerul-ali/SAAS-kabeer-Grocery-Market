const LOCAL_DEV_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function parseAllowedOrigins(env = process.env) {
  const raw = env.FRONTEND_URL;
  if (!raw) {
    if (env.NODE_ENV === 'production') return [];
    return ['http://localhost:5173'];
  }

  return raw.split(',').map((entry) => entry.trim()).filter(Boolean).map((entry) => {
    let parsed;
    try {
      parsed = new URL(entry);
    } catch {
      throw new Error('FRONTEND_URL must contain comma-separated valid http(s) origins.');
    }
    if (!['http:', 'https:'].includes(parsed.protocol)
      || parsed.username || parsed.password
      || parsed.pathname !== '/' || parsed.search || parsed.hash
      || entry.includes('*')) {
      throw new Error('Each FRONTEND_URL entry must be an exact http(s) origin without a path, query, wildcard or credentials.');
    }
    return parsed.origin;
  });
}

function isOriginAllowed(origin, env = process.env) {
  if (!origin) return true;
  const allowed = parseAllowedOrigins(env);
  if (allowed.includes(origin)) return true;

  if (env.NODE_ENV !== 'production') {
    try {
      const parsed = new URL(origin);
      return parsed.protocol === 'http:' && LOCAL_DEV_HOSTS.has(parsed.hostname);
    } catch {
      return false;
    }
  }
  return false;
}

function parseTrustProxy(value) {
  if (value === undefined || value === null || value.trim() === '' || value.toLowerCase() === 'false') {
    return false;
  }
  if (value.toLowerCase() === 'true') return 1;
  if (!/^\d+$/.test(value)) {
    throw new Error('TRUST_PROXY must be false, true, or an integer hop count from 0 to 10.');
  }
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
    throw new Error('TRUST_PROXY hop count must be between 0 and 10.');
  }
  return hops;
}

function validateRuntimeConfig(env = process.env) {
  const errors = [];
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    errors.push('JWT_SECRET must contain at least 32 characters.');
  } else if (env.NODE_ENV === 'production' && /(^your_|^replace_with_|example\\.com)/i.test(env.JWT_SECRET)) {
    errors.push('JWT_SECRET still contains an example placeholder and must be replaced.');
  }
  if (!env.MONGODB_URI) errors.push('MONGODB_URI is required.');

  try {
    parseTrustProxy(env.TRUST_PROXY);
  } catch (error) {
    errors.push(error.message);
  }

  if (env.NODE_ENV === 'production') {
    if (!env.FRONTEND_URL) errors.push('FRONTEND_URL must list the production frontend origin(s).');
    try {
      const origins = parseAllowedOrigins(env);
      if (!origins.length || origins.some((origin) => !origin.startsWith('https://'))) {
        errors.push('Production FRONTEND_URL entries must use HTTPS.');
      }
    } catch (error) {
      errors.push(error.message);
    }

    const required = [
      'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET',
      'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET',
      'EMAIL_HOST', 'EMAIL_PORT', 'EMAIL_USER', 'EMAIL_PASS', 'EMAIL_FROM',
    ];
    for (const key of required) {
      if (!env[key]) {
        errors.push(`${key} is required in production.`);
      } else if (/(^your_|^replace_with_|example\.com|smtp\.example\.com)/i.test(env[key])) {
        errors.push(`${key} still contains an example placeholder and must be replaced.`);
      }
    }
    if (/localhost|127\.0\.0\.1/i.test(env.MONGODB_URI || '')) {
      errors.push('Production MONGODB_URI must not point to localhost.');
    }
    if (env.EMAIL_PORT && (!Number.isInteger(Number(env.EMAIL_PORT)) || Number(env.EMAIL_PORT) < 1 || Number(env.EMAIL_PORT) > 65535)) {
      errors.push('EMAIL_PORT must be a valid TCP port.');
    }
  }

  if (errors.length) {
    throw new Error(`Runtime configuration is invalid:\n- ${errors.join('\n- ')}`);
  }
  return true;
}

module.exports = { parseAllowedOrigins, isOriginAllowed, parseTrustProxy, validateRuntimeConfig };
