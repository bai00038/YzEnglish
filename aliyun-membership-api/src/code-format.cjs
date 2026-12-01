const { randomInt } = require('node:crypto');

// 31 unambiguous characters: no I, L, O, 0 or 1. randomInt avoids modulo bias.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function randomCodeBody() {
  const chars = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

module.exports = { CODE_ALPHABET, randomCodeBody };
