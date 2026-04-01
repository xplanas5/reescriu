import os
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates

from docx import Document
from openai import OpenAI


app = FastAPI(title="Reescriu", version="1.0.0")
templates = Jinja2Templates(directory="templates")


def read_instruction_file(upload: UploadFile) -> str:
    filename = upload.filename or ""
    suffix = Path(filename).suffix.lower()
    data = upload.file.read()

    if suffix in {".txt", ".md", ".rst"}:
        return data.decode("utf-8", errors="ignore").strip()

    if suffix == ".docx":
        tmp_path = Path("/tmp") / f"instructions_{os.getpid()}.docx"
        tmp_path.write_bytes(data)
        doc = Document(str(tmp_path))
        text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        try:
            tmp_path.unlink(missing_ok=True)
        except Exception:
            pass
        return text.strip()

    return data.decode("utf-8", errors="ignore").strip()


def build_prompt(
    source_text: str,
    mode: str,
    chat_instructions: str,
    file_instructions: str,
    strictness: str,
) -> str:
    combined_instructions = "\n".join(
        s for s in [chat_instructions.strip(), file_instructions.strip()] if s
    ).strip()

    if not combined_instructions:
        combined_instructions = (
            "No hi ha instruccions específiques. Mantén sentit, coherència i to acadèmic."
        )

    rigor_clause = {
        "alt": "Màxim rigor acadèmic: terminologia precisa, neutralitat i traçabilitat argumental.",
        "mitja": "Rigor acadèmic moderat: claredat conceptual i precisió suficient.",
        "baixa": "Rigor funcional: llenguatge clar i correcte, menys formal.",
    }.get(strictness, "Màxim rigor acadèmic.")

    return f"""
Ets un reescriptor professional en català.

Objectiu de tasca: {mode}
{rigor_clause}

REQUISITS ESTRICTES DE LONGITUD:
- Conserva exactament la longitud del text original en nombre de paraules (tolerància màxima ±2%).
- Mantén una longitud en caràcters tan propera com sigui possible (objectiu ±3%).
- No afegeixis introduccions ni conclusions externes al text.
- Retorna únicament el text final.

INSTRUCCIONS:
{combined_instructions}

TEXT ORIGINAL:
"""
{source_text}
"""
""".strip()


def rewrite_with_openai(prompt: str, model: str) -> str:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("Falta OPENAI_API_KEY a l'entorn.")

    client = OpenAI(api_key=api_key)
    result = client.responses.create(
        model=model,
        input=prompt,
        temperature=0.2,
    )

    text = (result.output_text or "").strip()
    if not text:
        raise RuntimeError("El model no ha retornat cap text.")
    return text


def metrics(text: str) -> tuple[int, int]:
    words = len([w for w in text.split() if w.strip()])
    chars = len(text)
    return words, chars


def quality_report(original: str, rewritten: str) -> dict:
    ow, oc = metrics(original)
    rw, rc = metrics(rewritten)

    word_delta = ((rw - ow) / ow * 100) if ow else 0.0
    char_delta = ((rc - oc) / oc * 100) if oc else 0.0

    return {
        "original_words": ow,
        "rewritten_words": rw,
        "delta_words_percent": round(word_delta, 2),
        "original_chars": oc,
        "rewritten_chars": rc,
        "delta_chars_percent": round(char_delta, 2),
        "word_target_ok": abs(word_delta) <= 2,
        "char_target_ok": abs(char_delta) <= 3,
    }


@app.get("/", response_class=HTMLResponse)
async def home(request: Request):
    return templates.TemplateResponse(
        "index.html",
        {
            "request": request,
            "output": None,
            "report": None,
            "error": None,
            "model": "gpt-4.1-mini",
        },
    )


@app.post("/rewrite", response_class=HTMLResponse)
async def rewrite(
    request: Request,
    source_text: str = Form(...),
    mode: str = Form("Reescriure"),
    strictness: str = Form("alt"),
    model: str = Form("gpt-4.1-mini"),
    chat_instructions: str = Form(""),
    instruction_file: Optional[UploadFile] = File(default=None),
):
    file_instructions = ""
    if instruction_file and instruction_file.filename:
        file_instructions = read_instruction_file(instruction_file)

    try:
        prompt = build_prompt(
            source_text=source_text,
            mode=mode,
            chat_instructions=chat_instructions,
            file_instructions=file_instructions,
            strictness=strictness,
        )
        output = rewrite_with_openai(prompt, model=model)
        report = quality_report(source_text, output)
    except Exception as exc:
        return templates.TemplateResponse(
            "index.html",
            {
                "request": request,
                "output": None,
                "report": None,
                "error": str(exc),
                "model": model,
            },
        )

    return templates.TemplateResponse(
        "index.html",
        {
            "request": request,
            "output": output,
            "report": report,
            "error": None,
            "model": model,
        },
    )
