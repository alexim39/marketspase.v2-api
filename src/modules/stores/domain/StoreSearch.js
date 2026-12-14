const STOP_WORDS = new Set([
  'a', 'an', 'the', 'for', 'with', 'and', 'or', 'of', 'in', 'on', 'to', 'my', 'me', 'is', 'are',
  'i', 'we', 'you', 'it', 'this', 'that', 'some', 'any', 'something', 'anything',
  'need', 'want', 'like', 'looking', 'look', 'buy', 'purchase', 'shop', 'find', 'get',
  'show', 'please', 'best', 'good', 'cheap', 'affordable', 'recommend', 'recommendation',
]);

export const SEARCH_SYNONYMS = {
  phone: ['smartphone', 'mobile'],
  mobile: ['phone', 'smartphone'],
  smartphone: ['phone', 'mobile'],
  bag: ['handbag', 'tote', 'purse'],
  handbag: ['bag', 'tote', 'purse'],
  shoe: ['shoes', 'sneaker', 'sneakers'],
  shoes: ['shoe', 'sneaker', 'sneakers'],
  sneaker: ['shoe', 'shoes', 'sneakers'],
  sneakers: ['shoe', 'shoes', 'sneaker'],
  cap: ['hat', 'caps'],
  caps: ['cap', 'hat'],
  hat: ['cap', 'hats'],
  perfume: ['fragrance', 'scent'],
  fragrance: ['perfume', 'scent'],
  scent: ['perfume', 'fragrance'],
  bottle: ['flask', 'hydration'],
  coffee: ['espresso', 'latte'],
  tea: ['herbal', 'infusion'],
  cream: ['lotion', 'moisturizer'],
  lotion: ['cream', 'moisturizer'],
  shirt: ['top', 'tee', 'tshirt'],
  tshirt: ['shirt', 'tee'],
};

export const SEARCH_INTENTS = [
  { triggers: ['hydration', 'hydrate', 'thirst', 'drink', 'drinks'], terms: ['hydration', 'water', 'bottle', 'drink'] },
  { triggers: ['skincare', 'skin', 'face', 'glow', 'beauty'], terms: ['skin', 'care', 'cream', 'lotion', 'personal care'] },
  { triggers: ['tech', 'gadget', 'device', 'electronic', 'smart'], terms: ['tech', 'device', 'gadget', 'wellness tech'] },
  { triggers: ['fashion', 'clothes', 'clothing', 'wear', 'outfit', 'style'], terms: ['apparel', 'clothing', 'wear', 'style'] },
  { triggers: ['fragrance', 'smell', 'perfume'], terms: ['perfume', 'fragrance', 'scent'] },
  { triggers: ['gift', 'present'], terms: ['gift', 'set', 'bundle'] },
  { triggers: ['wellness', 'health', 'healthy'], terms: ['wellness', 'health', 'care', 'vitamin'] },
];

export const tokenizeSearch = (value) => String(value ?? '')
  .toLowerCase()
  .replace(/[^a-z0-9\s-]/g, ' ')
  .split(/\s+/)
  .map((token) => token.trim())
  .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));

export const levenshtein = (a, b) => {
  const left = String(a ?? '');
  const right = String(b ?? '');
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  const previous = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const temp = previous[j];
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + cost);
      diagonal = temp;
    }
  }
  return previous[right.length];
};

export const buildSearchVocabulary = (products = []) => {
  const words = new Set();
  for (const product of products) {
    const source = [product?.name, product?.category, product?.shortDesc].filter(Boolean).join(' ');
    for (const token of tokenizeSearch(source)) {
      if (token.length >= 2) words.add(token);
    }
  }
  for (const [key, values] of Object.entries(SEARCH_SYNONYMS)) {
    words.add(key);
    for (const value of values) words.add(value);
  }
  for (const intent of SEARCH_INTENTS) {
    for (const trigger of intent.triggers) words.add(trigger);
    for (const term of intent.terms) words.add(term);
  }
  return [...words];
};

const allowedDistance = (token) => {
  if (token.length >= 7) return 2;
  if (token.length >= 4) return 1;
  return 0;
};

const closestWord = (token, vocabulary) => {
  const limit = allowedDistance(token);
  if (limit <= 0) return '';
  let best = '';
  let bestDistance = limit + 1;
  for (const word of vocabulary) {
    if (Math.abs(word.length - token.length) > limit) continue;
    const distance = levenshtein(token, word);
    if (distance < bestDistance || (distance === bestDistance && word.length < best.length)) {
      best = word;
      bestDistance = distance;
    }
  }
  return bestDistance <= limit ? best : '';
};

/** Correct typos and expand synonyms and intent terms for marketplace search. */
export const expandSearchQuery = (query, vocabulary = []) => {
  const originalTokens = tokenizeSearch(query).slice(0, 8);
  const vocab = [...new Set([...(vocabulary ?? []).map((word) => String(word).toLowerCase()), ...Object.keys(SEARCH_SYNONYMS)])];
  const vocabularySet = new Set(vocab);
  const tokenAlternatives = {};
  const tokens = [];
  let changed = false;

  for (const original of originalTokens) {
    let token = original;
    if (!vocabularySet.has(token) && !SEARCH_SYNONYMS[token]) {
      const candidate = closestWord(token, vocab);
      if (candidate && candidate !== token) {
        token = candidate;
        changed = true;
      }
    }
    if (!tokens.includes(token)) tokens.push(token);
    const alternatives = new Set([token, ...(SEARCH_SYNONYMS[token] ?? [])]);
    for (const intent of SEARCH_INTENTS) {
      if (intent.triggers.includes(token)) {
        for (const term of intent.terms) alternatives.add(term);
      }
    }
    tokenAlternatives[token] = [...alternatives];
  }

  const correctedQuery = tokens.join(' ').trim();
  return {
    originalQuery: String(query ?? '').trim(),
    correctedQuery,
    didYouMean: changed && correctedQuery ? correctedQuery : '',
    tokens,
    alternatives: tokenAlternatives,
  };
};
