const byId = (id) => document.getElementById(id);
let fileInstructions = "";

const strictnessMap = {
  alt: "Màxim rigor acadèmic: terminologia precisa, neutralitat i traçabilitat argumental.",
  mitja: "Rigor acadèmic moderat: claredat conceptual i precisió suficient.",
  baixa: "Rigor funcional: llenguatge clar i correcte, menys formal."
};

function metrics(text) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const chars = text.length;
  return { words, chars };
}

function qualityReport(original, rewritten) {
  const o = metrics(original);
  const r = metrics(rewritten);
  const wordDelta = o.words ? ((r.words - o.words) / o.words) * 100 : 0;
  const charDelta = o.chars ? ((r.chars - o.chars) / o.chars) * 100 : 0;
  return {
    originalWords: o.words,
    rewrittenWords: r.words,
    deltaWordsPercent: wordDelta.toFixed(2),
    originalChars: o.chars,
    rewrittenChars: r.chars,
    deltaCharsPercent: charDelta.toFixed(2),
    wordTargetOk: Math.abs(wordDelta) <= 2,
    charTargetOk: Math.abs(charDelta) <= 3
  };
}

function buildPrompt(sourceText, mode, chatInstructions, strictness) {
  const combined = [chatInstructions.trim(), fileInstructions.trim()].filter(Boolean).join("\n") ||
    "No hi ha instruccions específiques. Mantén sentit, coherència i to acadèmic.";

  return `Ets un reescriptor professional en català.
Objectiu de tasca: ${mode}
${strictnessMap[strictness] || strictnessMap.alt}

REQUISITS ESTRICTES DE LONGITUD:
- Conserva exactament la longitud del text original en nombre de paraules (tolerància màxima ±2%).
- Mantén una longitud en caràcters tan propera com sigui possible (objectiu ±3%).
- No afegeixis introduccions ni conclusions externes al text.
- Retorna únicament el text final.

INSTRUCCIONS:
${combined}

TEXT ORIGINAL:
"""
${sourceText}
"""`;
}

async function callOpenAI({ apiKey, model, input }) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      input,
      temperature: 0.2
    })
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenAI error ${response.status}: ${error}`);
  }

  const data = await response.json();
  return (data.output_text || "").trim();
}

async function enforceLength(apiKey, model, sourceText, firstDraft) {
  let draft = firstDraft;
  for (let i = 0; i < 2; i += 1) {
    const report = qualityReport(sourceText, draft);
    if (report.wordTargetOk && report.charTargetOk) return draft;

    const adjustPrompt = `Ajusta aquest text perquè compleixi estrictament:
- paraules ±2%
- caràcters ±3%
No canviïs idees ni rigor acadèmic. Retorna només el text final.

TEXT ORIGINAL:
"""
${sourceText}
"""

TEXT A AJUSTAR:
"""
${draft}
"""`;
    draft = await callOpenAI({ apiKey, model, input: adjustPrompt });
  }
  return draft;
}

async function readInstructionFile(file) {
  const suffix = file.name.toLowerCase().split(".").pop();
  if (["txt", "md"].includes(suffix)) {
    return file.text();
  }

  if (suffix === "docx") {
    const arr = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: arr });
    return result.value || "";
  }

  return file.text();
}

byId("instructionFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  byId("fileStatus").textContent = "Llegint fitxer...";
  try {
    fileInstructions = (await readInstructionFile(file)).trim();
    byId("fileStatus").textContent = `Instruccions carregades: ${file.name}`;
  } catch (error) {
    byId("fileStatus").textContent = `Error de lectura: ${error.message}`;
  }
});

byId("runBtn").addEventListener("click", async () => {
  const apiKey = byId("apiKey").value.trim();
  const model = byId("model").value.trim() || "gpt-4.1-mini";
  const sourceText = byId("sourceText").value;
  const mode = byId("mode").value;
  const strictness = byId("strictness").value;
  const chatInstructions = byId("chatInstructions").value;

  if (!apiKey) {
    byId("status").textContent = "Falta OpenAI API Key.";
    return;
  }
  if (!sourceText.trim()) {
    byId("status").textContent = "Introdueix un text original.";
    return;
  }

  byId("status").textContent = "Processant...";
  try {
    const prompt = buildPrompt(sourceText, mode, chatInstructions, strictness);
    const firstDraft = await callOpenAI({ apiKey, model, input: prompt });
    const finalText = await enforceLength(apiKey, model, sourceText, firstDraft);

    const report = qualityReport(sourceText, finalText);
    byId("output").textContent = finalText;
    byId("metrics").innerHTML = `
      <li>Paraules originals: ${report.originalWords}</li>
      <li>Paraules reescrites: ${report.rewrittenWords}</li>
      <li>Delta paraules: ${report.deltaWordsPercent}%</li>
      <li>Caràcters originals: ${report.originalChars}</li>
      <li>Caràcters reescrits: ${report.rewrittenChars}</li>
      <li>Delta caràcters: ${report.deltaCharsPercent}%</li>
      <li>Objectiu paraules (±2%): ${report.wordTargetOk}</li>
      <li>Objectiu caràcters (±3%): ${report.charTargetOk}</li>`;

    byId("status").textContent = "Completat.";
  } catch (error) {
    byId("status").textContent = `Error: ${error.message}`;
  }
});
