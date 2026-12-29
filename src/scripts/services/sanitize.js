import DOMPurify from 'dompurify';

/** @constant {string[]} DEFAULT_TAGS Tags that H5P core allows in addition to those in semantics, plus CKEditor's i. */
const DEFAULT_TAGS = ['div', 'span', 'p', 'br', 'li', 's', 'i'];

/** @constant {string[]} ALLOWED_ATTRIBUTES Attributes that H5P core's CKEditor sets. */
const ALLOWED_ATTRIBUTES = ['href', 'target', 'rel', 'style'];

/** @constant {RegExp} ALLOWED_URL Matches http(s) and mailto URLs and relative URLs. */
const ALLOWED_URL = /^(?:(?:https?|mailto):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;

/** @constant {RegExp[]} ALLOWED_STYLES Style declarations that H5P core allows for font size, color and alignment. */
const ALLOWED_STYLES = [
  /^font-size: *[0-9.]+(em|px|%)$/i,
  /^color: *(#[a-f0-9]{3}([a-f0-9]{3})?|(rgb|hsl)a?\([0-9,.% ]+\))$/i,
  /^text-align: *(center|left|right)$/i,
];

DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
  if (data.attrName !== 'style') {
    return;
  }

  const styles = data.attrValue
    .split(';')
    .map((style) => style.trim())
    .filter((style) => ALLOWED_STYLES.some((pattern) => pattern.test(style)));

  data.attrValue = styles.map((style) => `${style};`).join('');
  data.keepAttr = styles.length > 0;
});

/**
 * Sanitize HTML. Tags that are not allowed are removed, but their text is kept.
 * @param {string} html HTML, not trustworthy.
 * @param {string[]} tags Allowed tags as listed in semantics.
 * @returns {string|undefined} Sanitized HTML, undefined if the input is not a string.
 */
export const sanitizeHTML = (html, tags) => {
  if (typeof html !== 'string') {
    return undefined;
  }

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [...DEFAULT_TAGS, ...tags],
    ALLOWED_ATTR: ALLOWED_ATTRIBUTES,
    ALLOWED_URI_REGEXP: ALLOWED_URL,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
  });
};

/**
 * Sanitize previous state. Values that are not described by the schema or do not match it are dropped.
 * @param {object|string|number|boolean|null} state Previous state or part of it, not trustworthy.
 * @param {string|function|object|Array} schema Type name, function returning the sanitized value, or nested schemas.
 * @returns {object|string|number|boolean|null|undefined} Sanitized state, undefined if it does not match the schema.
 * @example sanitizePreviousState(state, { score: 'number', answers: ['string'], color: sanitizeColor })
 */
export const sanitizePreviousState = (state, schema) => {
  if (typeof schema === 'function') {
    return schema(state);
  }

  if (typeof schema === 'string') {
    return typeof state === schema ? state : undefined;
  }

  if (Array.isArray(schema)) {
    // Items that do not match become undefined instead of being removed, because their position may matter
    return Array.isArray(state) ? state.map((item) => sanitizePreviousState(item, schema[0])) : undefined;
  }

  if (typeof state !== 'object' || state === null || Array.isArray(state)) {
    return undefined;
  }

  const sanitizedState = {};
  Object.keys(schema).forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(state, key)) {
      return;
    }

    const value = sanitizePreviousState(state[key], schema[key]);
    if (value !== undefined) {
      sanitizedState[key] = value;
    }
  });

  return sanitizedState;
};
