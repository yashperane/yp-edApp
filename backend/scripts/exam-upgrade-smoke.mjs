// Smoke test: similarity + shuffle determinism (mirrors the client logic).
function normalizeCode(code) {
  return String(code || "").toLowerCase().replace(/\s+/g, " ").trim();
}
function codeSimilarity(a, b) {
  const left = normalizeCode(a);
  const right = normalizeCode(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  if (longer.includes(shorter)) return shorter.length / longer.length;
  const bigrams = (text) => {
    const counts = new Map();
    for (let i = 0; i < text.length - 1; i += 1) {
      const pair = text.slice(i, i + 2);
      counts.set(pair, (counts.get(pair) || 0) + 1);
    }
    return counts;
  };
  const leftPairs = bigrams(left);
  let rightTotal = 0;
  for (let i = 0; i < right.length - 1; i += 1) rightTotal += 1;
  let shared = 0;
  for (let i = 0; i < right.length - 1; i += 1) {
    const pair = right.slice(i, i + 2);
    const available = leftPairs.get(pair) || 0;
    if (available > 0) { shared += 1; leftPairs.set(pair, available - 1); }
  }
  return (2 * shared) / (Math.max(1, left.length - 1) + Math.max(1, rightTotal));
}
function hashSeed(text) {
  let hash = 0x811c9dc5;
  const value = String(text || "");
  for (let i = 0; i < value.length; i += 1) { hash ^= value.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
  return hash >>> 0;
}
function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffledQuestions(questions, seedText) {
  const items = [...(questions || [])];
  if (items.length < 2) return items;
  const random = mulberry32(hashSeed(seedText));
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const identical = codeSimilarity("int main(){return 0;}", "int main(){return 0;}");
const whitespaceOnly = codeSimilarity("int  main() {\n return 0; }", "int main() { return 0; }");
const different = codeSimilarity("print('hello world')", "for i in range(100): print(i*i)");
const qs = Array.from({ length: 8 }, (_, i) => ({ questionNumber: i + 1 }));
const orderA1 = shuffledQuestions(qs, "studentA:EXAM-739").map((q) => q.questionNumber).join(",");
const orderA2 = shuffledQuestions(qs, "studentA:EXAM-739").map((q) => q.questionNumber).join(",");
const orderB = shuffledQuestions(qs, "studentB:EXAM-739").map((q) => q.questionNumber).join(",");
const orderRoom = shuffledQuestions(qs, "studentA:EXAM-100").map((q) => q.questionNumber).join(",");

console.log("identical>0.9:", identical > 0.9);
console.log("whitespaceOnly>0.9:", whitespaceOnly > 0.9);
console.log("different<0.9:", different < 0.9);
console.log("deterministic same student:", orderA1 === orderA2, orderA1);
console.log("neighbor differs:", orderA1 !== orderB, orderB);
console.log("room changes order:", orderA1 !== orderRoom, orderRoom);
if (!(identical > 0.9 && whitespaceOnly > 0.9 && different < 0.9 && orderA1 === orderA2 && orderA1 !== orderB)) {
  console.error("SMOKE_FAIL");
  process.exit(1);
}
console.log("EXAM_UPGRADE_SMOKE_PASS");
