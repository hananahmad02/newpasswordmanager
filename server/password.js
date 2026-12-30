import crypto from "node:crypto";

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";
const SYMBOLS = "!@#$%^&*()-_=+[]{};:,.?/";
const AMBIGUOUS = new Set("O0oIl1|".split(""));

const COMMON_PASSWORDS = new Set([
  "123456","password","123456789","12345678","12345","1234567","qwerty","abc123",
  "football","monkey","letmein","dragon","111111","baseball","iloveyou","trustno1",
  "sunshine","master","welcome","shadow","ashley","football1","michael","ninja",
  "mustang","jordan23","superman","batman","access","flower","hottie","loveme",
  "zaq12wsx","1q2w3e4r","qazwsx","starwars","hello","freedom","whatever","654321",
  "admin","login","passw0rd","p@ssword","p@ssw0rd","secret","hello123","welcome1",
  "letmein1","admin123","root","toor","administrator","guest","test","oracle",
]);

const COMMON_WORDS = [
  "password","passwd","welcome","admin","letmein","monkey","dragon","iloveyou",
  "sunshine","football","baseball","superman","batman","starwars","trustno1",
  "master","shadow","michael","jennifer","jordan","super","qwerty","asdf",
  "zxcv","qazwsx","hello","freedom","whatever","secret","computer","internet",
  "samsung","google","facebook","ninja","test","guest","root","user","login",
  "abc","aaa","qqq","111","123","pass","love","money","home","phone","email",
];

const KEYBOARD_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm", "1234567890"];

function normalizeCommon(value) {
  return value
    .toLowerCase()
    .replace(/@/g, "a")
    .replace(/\$/g, "s")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/8/g, "b");
}

function hasKeyboardPattern(value) {
  const valueLower = value.toLowerCase();
  for (const row of KEYBOARD_ROWS) {
    for (let i = 0; i < row.length - 2; i += 1) {
      const chunk = row.slice(i, i + 3);
      if (valueLower.includes(chunk) || valueLower.includes([...chunk].reverse().join(""))) {
        return true;
      }
    }
  }
  return false;
}

function hasSequence(value) {
  const valueLower = value.toLowerCase();
  for (let i = 0; i < valueLower.length - 2; i += 1) {
    const a = valueLower.charCodeAt(i);
    const b = valueLower.charCodeAt(i + 1);
    const c = valueLower.charCodeAt(i + 2);
    if ((b === a + 1 && c === b + 1) || (b === a - 1 && c === b - 1)) return true;
  }
  return false;
}

function hasRepeat(value) {
  if (/(.)\1\1/.test(value)) return true;
  if (/(.{2,})\1/.test(value)) return true;
  return false;
}

function hasDateLike(value) {
  return /(19|20)\d{2}|\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}/.test(value);
}

function containsCommonWord(value) {
  const valueLower = value.toLowerCase();
  const normalized = normalizeCommon(value);
  return COMMON_WORDS.some((word) => {
    const w = word.toLowerCase();
    return valueLower.includes(w) || normalized.includes(w);
  });
}

function isCommonPassword(value) {
  const lower = value.toLowerCase();
  return COMMON_PASSWORDS.has(lower) || COMMON_PASSWORDS.has(normalizeCommon(value));
}

function formatCrackTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 1) return "Instantly";
  const units = [
    ["second", 60],
    ["minute", 60],
    ["hour", 24],
    ["day", 365],
    ["year", 1000],
    ["century", Number.POSITIVE_INFINITY],
  ];
  let value = seconds;
  for (const [name, size] of units) {
    if (value < size || name === "century") {
      const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
      return `${rounded} ${name}${rounded === 1 ? "" : "s"}`;
    }
    value /= size;
  }
}

export function analyzePassword(password) {
  const input = typeof password === "string" ? password : "";
  const length = input.length;

  const hasLower = /[a-z]/.test(input);
  const hasUpper = /[A-Z]/.test(input);
  const hasNumber = /\d/.test(input);
  const hasSymbol = /[^A-Za-z0-9]/.test(input);
  const hasSpace = /\s/.test(input);
  const classes = [hasLower, hasUpper, hasNumber, hasSymbol].filter(Boolean).length;

  let poolSize =
    (hasLower ? 26 : 0) +
    (hasUpper ? 26 : 0) +
    (hasNumber ? 10 : 0) +
    (hasSymbol ? 32 : 0);
  if (hasSpace && !hasSymbol) poolSize += 1;

  const rawEntropy = poolSize > 0 ? length * Math.log2(poolSize) : 0;
  const uniqueRatio = length > 0 ? new Set(input).size / length : 0;

  const common = isCommonPassword(input);
  const commonWord = !common && containsCommonWord(input);
  const keyboard = hasKeyboardPattern(input);
  const sequence = hasSequence(input);
  const repeat = hasRepeat(input);
  const dateLike = hasDateLike(input);

  let penalty = 0;
  if (commonWord) penalty += 12;
  if (keyboard) penalty += 10;
  if (sequence) penalty += 8;
  if (repeat) penalty += 8;
  if (dateLike) penalty += 6;
  if (length > 0 && uniqueRatio < 0.5) penalty += 5;
  if (length < 8) penalty += 10;

  let effective = Math.max(0, rawEntropy - penalty);
  if (common) effective = Math.min(effective, 6);

  let score =
    effective < 28 ? 0 :
    effective < 40 ? 1 :
    effective < 60 ? 2 :
    effective < 80 ? 3 : 4;

  if (length === 0) score = 0;
  else if (length < 8) score = Math.min(score, 1);
  else if (length < 12) score = Math.min(score, 2);

  const labels = ["Very weak", "Weak", "Fair", "Strong", "Very strong"];
  const seconds = effective > 0 ? Math.pow(2, effective - 1) / 10_000_000_000 : 0;

  const warnings = [];
  const recommendations = [];
  const checks = [
    { id: "length", label: "At least 12 characters", passed: length >= 12 },
    { id: "upper", label: "Has uppercase letters", passed: hasUpper },
    { id: "lower", label: "Has lowercase letters", passed: hasLower },
    { id: "number", label: "Has numbers", passed: hasNumber },
    { id: "symbol", label: "Has symbols", passed: hasSymbol },
    { id: "common", label: "No common password patterns", passed: !common && !commonWord },
    { id: "patterns", label: "No keyboard, sequence or repeated patterns", passed: !keyboard && !sequence && !repeat },
    { id: "date", label: "No dates or years", passed: !dateLike },
  ];

  if (common) warnings.push("This is a very common password.");
  else if (commonWord) warnings.push("Contains a common word or phrase.");
  if (length < 12) warnings.push("Too short; aim for 12+ characters, preferably 16+.");
  if (!hasUpper) warnings.push("Add uppercase letters.");
  if (!hasLower) warnings.push("Add lowercase letters.");
  if (!hasNumber) warnings.push("Add numbers.");
  if (!hasSymbol) warnings.push("Add symbols.");
  if (keyboard) warnings.push("Avoid keyboard patterns.");
  if (sequence) warnings.push("Avoid sequences like abc or 123.");
  if (repeat) warnings.push("Avoid repeated characters or blocks.");
  if (dateLike) warnings.push("Avoid dates and years.");
  if (length > 0 && uniqueRatio < 0.5) warnings.push("Use a wider mix of characters.");

  if (common) recommendations.push("Choose a unique password you have not used before.");
  if (length < 16) recommendations.push("Use 16+ characters where possible.");
  if (classes < 3) recommendations.push("Mix uppercase, lowercase, numbers and symbols.");
  if (commonWord || keyboard || sequence || repeat) recommendations.push("Use random characters instead of words or patterns.");
  recommendations.push("Never reuse passwords across accounts.");
  recommendations.push("Use a password manager and enable 2FA where available.");

  return {
    score,
    label: labels[score],
    scorePercent: length === 0 ? 0 : Math.min(100, Math.round((score / 4) * 100)),
    length,
    entropyBits: Math.round(effective),
    rawEntropyBits: Math.round(rawEntropy),
    crackTime: {
      seconds,
      display: formatCrackTime(seconds),
      assumption: "Offline attack at 10 billion guesses per second",
    },
    composition: {
      hasLower,
      hasUpper,
      hasNumber,
      hasSymbol,
      hasSpace,
      classes,
      uniqueChars: new Set(input).size,
      uniqueRatio: Math.round(uniqueRatio * 100) / 100,
    },
    weaknesses: {
      commonPassword: common,
      commonWord,
      keyboardPattern: keyboard,
      sequence,
      repeat,
      dateLike,
      tooShort: length > 0 && length < 8,
    },
    warnings,
    recommendations: recommendations.slice(0, 4),
    checks,
  };
}

function randomIndex(max) {
  return crypto.randomInt(max);
}

function randomChar(set) {
  return set[crypto.randomInt(set.length)];
}

export function generatePassword(options) {
  const {
    length,
    includeLowercase = true,
    includeUppercase = true,
    includeNumbers = true,
    includeSymbols = true,
    excludeAmbiguous = false,
  } = options;

  const size = Number(length);
  if (!Number.isInteger(size) || size < 8 || size > 128) {
    throw new Error("Length must be between 8 and 128.");
  }

  const filterSet = (set) => {
    if (!excludeAmbiguous) return set;
    const filtered = [...set].filter((ch) => !AMBIGUOUS.has(ch)).join("");
    return filtered || set;
  };

  const activeSets = [];
  if (includeLowercase) activeSets.push(filterSet(LOWER));
  if (includeUppercase) activeSets.push(filterSet(UPPER));
  if (includeNumbers) activeSets.push(filterSet(DIGITS));
  if (includeSymbols) activeSets.push(filterSet(SYMBOLS));

  if (activeSets.length === 0) {
    throw new Error("Select at least one character type.");
  }
  if (size < activeSets.length) {
    throw new Error("Length is too short for the selected character types.");
  }

  const allChars = activeSets.join("");
  const chars = [];
  for (const set of activeSets) chars.push(randomChar(set));
  while (chars.length < size) chars.push(randomChar(allChars));

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  const password = chars.join("");
  return { password, analysis: analyzePassword(password) };
}
