// עוזר AI לבניית מערך אימון. קורא ישירות ל-Anthropic API מהדפדפן עם מפתח שהמאמן שומר במכשיר שלו.
// פרטיות: נשלחים רק שמות תרגילים, מספר ילדים וסיכום אימונים אחרונים. שמות ילדים והערות לא נשלחים.
import { STAGES, FOCUS, GRADES, gradesLabel, fitsGrades } from "./lib.js";
import { snapOf, emptyStages } from "./planner.js";

const KEY = "pivot.ai.key", MODEL = "pivot.ai.model";
export const MODELS = [["claude-haiku-5-5", "מהיר וזול (Haiku)"], ["claude-sonnet-5-5", "איכותי יותר (Sonnet)"]];
export const aiKey = () => localStorage.getItem(KEY) || "";
export const setAiKey = (k) => (k ? localStorage.setItem(KEY, k.trim()) : localStorage.removeItem(KEY));
export const aiModel = () => localStorage.getItem(MODEL) || MODELS[0][0];
export const setAiModel = (m) => localStorage.setItem(MODEL, m);

const SYSTEM = `אתה עוזר למאמן כדור יד לילדים בגילאי 6–8. אתה בונה מערך אימון בעברית פשוטה, מבוסס משחק, בטוח ומשעשע, שבו כל הילדים פעילים ואף אחד לא מחכה בתור זמן רב.
המערך בנוי מארבעה שלבים: warmup (חימום), minigame (משחקון קטן), basics (יסודות המשחק), finale (משחק סיום).
התאם את התרגילים לכיתות של הקבוצה: לכיתות נמוכות (גן–א׳) משחקים פשוטים וקצרים, לכיתות גבוהות יותר אפשר כללים ותיאום מורכבים יותר.
המאמן יקבע בבקשה את מקור התרגילים: "ספרייה בלבד" (רק id מהספרייה), "משולב" (לפחות חצי מהתרגילים חדשים), או "חדשים בלבד" (כל התרגילים חדשים, בלי id). בתרגילים חדשים חפש באינטרנט (כלי החיפוש) רעיונות ותרגילים לילדים בגיל הזה, והוסף תרגיל חדש או מותאם, עם שם בעברית, דקות, הסבר קצר, תחום וכיתות מתאימות. אל תעתיק טקסט מאתרים, נסח מחדש בקצרה.
בסוף התשובה החזר JSON בלבד (אחרי החיפוש, בלי טקסט אחריו), בפורמט:
{"title":"שם קצר למערך","summary":"שתי שורות למאמן: מה הרעיון של האימון","stages":{"warmup":[{"id":"..","why":"סיבה קצרה"}],"minigame":[],"basics":[],"finale":[]},"tips":["טיפ קצר למאמן","..."]}
תרגיל חדש נראה כך: {"name":"..","minutes":10,"desc":"..","focus":"pass|dribble|shoot|defense|team|move","grades":[1,2,3],"why":".."}
grades = מספרי כיתות מתאימות (0=גן, 1=א׳ ... 6=ו׳)
כללים: היה תמציתי מאוד: "why" עד 6 מילים, "desc" של תרגיל חדש עד משפט אחד, "summary" עד שני משפטים; כל ארבעת השלבים חייבים להופיע; סך הדקות קרוב ליעד; לא יותר משלושה תרגילים בשלב; עד שלושה טיפים.`;

export async function aiBuildPlan({ drills, groupName, ages, grades = [], present, minutes, request, recent, source = "mix", web = true }) {
  const key = aiKey();
  if (!key) throw new Error("חסר מפתח API");
  const fit = drills.filter((d) => fitsGrades(d.grades, grades));
  const lib = (fit.length >= 8 ? fit : drills).map((d) => `${d.id} | ${STAGES.find((s) => s.k === d.stage)?.label} | ${d.name} | ${d.minutes} דק׳ | ${FOCUS[d.focus] || "-"}${d.grades?.length ? ` | ${gradesLabel(d.grades)}` : ""}${d.min ? ` | מינימום ${d.min} ילדים` : ""}`).join("\n");
  const user = `קבוצה: ${groupName || ""}${ages ? `, גילאים ${ages}` : ""}${grades.length ? `, ${gradesLabel(grades)}` : ""}
מספר ילדים באימון: ${present}
משך האימון: ${minutes} דקות
מקור התרגילים: ${source === "lib" ? "ספרייה בלבד" : source === "new" ? "חדשים בלבד (חפש באינטרנט והמצא, אל תשתמש ב-id)" : "משולב (לפחות חצי חדשים, חפש באינטרנט)"}
בקשת המאמן: ${request || "אין בקשה מיוחדת"}
אימונים אחרונים של הקבוצה (מהחדש לישן):
${recent.length ? recent.join("\n") : "אין עדיין"}

ספריית התרגילים (id | שלב | שם | זמן | תחום)${source === "new" ? " - לידיעה בלבד, כדי לא לחזור עליהם" : ""}:
${lib}`;

  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), web ? 120000 : 60000);
  let res;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal: ctrl.signal,
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model: aiModel(), max_tokens: 4096, system: SYSTEM, messages: [{ role: "user", content: user }], ...(web ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }] } : {}) })
    });
  } catch (e) { throw new Error(e.name === "AbortError" ? "הבקשה ארכה יותר מדי, נסו שוב" : "אין חיבור לשרת ה-AI. בדקו אינטרנט"); }
  finally { clearTimeout(timer); }
  if (res.status === 401) throw new Error("המפתח לא תקין. בדקו בהגדרות");
  if (res.status === 429) throw new Error("יותר מדי בקשות או שנגמרה המכסה. נסו עוד רגע");
  if (!res.ok) {
    const msg = await res.text().catch(() => "");
    if (web && res.status === 400 && /web.?search/i.test(msg)) return aiBuildPlan({ drills, groupName, ages, grades, present, minutes, request, recent, source, web: false });
    throw new Error("שגיאה משרת ה-AI (" + res.status + ")");
  }
  const data = await res.json();
  const blocks = data.content || [], searched = blocks.filter((c) => c.type === "server_tool_use").length;
  const out = textOut(blocks, (o) => o.stages);
  if (!out) {
    console.warn("AI raw response:", data.stop_reason, JSON.stringify(blocks).slice(0, 1500));
    if (web) return aiBuildPlan({ drills, groupName, ages, grades, present, minutes, request, recent, source, web: false });
    throw new Error(`ה-AI החזיר תשובה לא קריאה (${data.stop_reason || "?"}). נסו שוב`);
  }

  const stages = emptyStages();
  for (const s of STAGES) for (const it of (out.stages?.[s.k] || []).slice(0, 3)) {
    const lib1 = source !== "new" && it.id && drills.find((d) => d.id === it.id);
    if (lib1) stages[s.k].push(snapOf(lib1, it.why || ""));
    else if (it.name) stages[s.k].push({ id: "ai-" + Math.random().toString(36).slice(2, 8), name: String(it.name), minutes: +it.minutes || 10, desc: String(it.desc || ""), focus: FOCUS[it.focus] ? it.focus : "", grades: (Array.isArray(it.grades) ? it.grades : []).map(Number).filter((n) => GRADES.some((g) => g[0] === n)), why: String(it.why || ""), ai: true });
  }
  if (!Object.values(stages).flat().length) throw new Error("ה-AI לא החזיר תרגילים. נסו שוב");
  const fresh = Object.values(stages).flat().filter((d) => d.ai).length;
  return { searched, fresh, web, mode: "ai", title: String(out.title || "מערך AI"), summary: String(out.summary || ""), tips: (out.tips || []).slice(0, 3).map(String), stages, request, minutes };
}

// אחרי חיפוש התשובה מפוצלת לכמה בלוקים: מנסים קודם את הטקסט שאחרי החיפוש האחרון ואז את כל הטקסט
function textOut(blocks, ok) {
  const t = (arr) => arr.map((c) => (c.type === "text" ? c.text || "" : "")).join("\n"), last = blocks.map((c) => c.type).lastIndexOf("web_search_tool_result");
  for (const txt of [t(blocks.slice(last + 1)), t(blocks)]) { const o = parseJson(txt); if (o && ok(o)) return o; }
  return null;
}
// מנסה לקרוא JSON גם כשהתשובה עטופה בטקסט או נקטעה באמצע: חותך לנקודה האחרונה שאפשר לסגור ממנה
function parseJson(text) {
  const start = text.indexOf("{"); if (start < 0) return null;
  const body = text.slice(start);
  try { return JSON.parse(body.slice(0, body.lastIndexOf("}") + 1)); } catch { /* ממשיכים לתיקון */ }
  const stack = []; let inStr = false, esc = false, best = null;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") stack.push(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") { stack.pop(); best = { end: i + 1, closers: stack.slice().reverse().join("") }; }
  }
  if (!best) return null;
  try { return JSON.parse(body.slice(0, best.end) + best.closers); } catch { return null; }
}

// מחליף תרגיל בודד בתרגיל חדש שה-AI מחפש באינטרנט או ממציא
export async function aiNewDrill({ stage, current, others = [], groupName, grades = [], present, request, web = true }) {
  const key = aiKey(); if (!key) throw new Error("חסר מפתח API");
  const st = STAGES.find((s) => s.k === stage)?.label || stage;
  const system = `אתה עוזר למאמן כדור יד לילדים בגילאי 6–8. החלף תרגיל אחד במערך אימון בתרגיל חדש בעברית פשוטה, מבוסס משחק, בטוח, שבו כל הילדים פעילים. חפש רעיונות באינטרנט (כלי החיפוש) ונסח מחדש בקצרה, בלי להעתיק טקסט. אחרי החיפוש החזר בסוף התשובה אובייקט JSON אחד בלבד, בלי טקסט אחריו: {"name":"..","minutes":10,"desc":"משפט או שניים","focus":"pass|dribble|shoot|defense|team|move","grades":[1,2],"why":"עד 6 מילים"}. grades = מספרי כיתות מתאימות (0=גן, 1=א׳ ... 6=ו׳).`;
  const user = `שלב: ${st}\nקבוצה: ${groupName || ""}${grades.length ? `, ${gradesLabel(grades)}` : ""}\nמספר ילדים: ${present}\nהתרגיל להחלפה: ${current?.name || ""} (${current?.minutes || 10} דק׳)\nשאר התרגילים במערך (אל תחזור עליהם): ${others.join(", ") || "-"}\nבקשת המאמן: ${request || "תרגיל אחר, באותו שלב ובערך באותו משך"}`;
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), web ? 90000 : 45000);
  let res;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: ctrl.signal,
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model: aiModel(), max_tokens: 3000, system, messages: [{ role: "user", content: user }], ...(web ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 2 }] } : {}) }) });
  } catch (e) { throw new Error(e.name === "AbortError" ? "הבקשה ארכה יותר מדי, נסו שוב" : "אין חיבור לשרת ה-AI. בדקו אינטרנט"); }
  finally { clearTimeout(timer); }
  if (res.status === 401) throw new Error("המפתח לא תקין. בדקו בהגדרות");
  if (res.status === 429) throw new Error("יותר מדי בקשות או שנגמרה המכסה. נסו עוד רגע");
  if (!res.ok) {
    const msg = await res.text().catch(() => "");
    if (web && res.status === 400 && /web.?search/i.test(msg)) return aiNewDrill({ stage, current, others, groupName, grades, present, request, web: false });
    throw new Error("שגיאה משרת ה-AI (" + res.status + ")");
  }
  const data = await res.json(), blocks = data.content || [];
  const out = textOut(blocks, (o) => o.name);
  if (!out) {
    console.warn("AI raw drill response:", data.stop_reason, JSON.stringify(blocks).slice(0, 1500));
    if (web) return aiNewDrill({ stage, current, others, groupName, grades, present, request, web: false });
    throw new Error("ה-AI החזיר תשובה לא קריאה. נסו שוב");
  }
  return { id: "ai-" + Math.random().toString(36).slice(2, 8), name: String(out.name), minutes: +out.minutes || +current?.minutes || 10, desc: String(out.desc || ""), focus: FOCUS[out.focus] ? out.focus : "",
    grades: (Array.isArray(out.grades) ? out.grades : []).map(Number).filter((n) => GRADES.some((g) => g[0] === n)), why: String(out.why || ""), ai: true, searched: blocks.filter((c) => c.type === "server_tool_use").length };
}
