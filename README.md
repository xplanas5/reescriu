# Reescriu

Aplicació web per:
- reescriure text,
- humanitzar-lo,
- tornar-lo a redactar a partir d'instruccions.

Inclou:
- entrada d'instruccions via xat,
- pujada d'instruccions via fitxer (`.txt`, `.md`, `.docx`),
- comprovació de conservació de mida del text (paraules i caràcters),
- orientació a rigor acadèmic configurable.

## Execució

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export OPENAI_API_KEY="..."
uvicorn app:app --reload
```

Obre: `http://127.0.0.1:8000`

## Nota sobre rigor i mida

L'aplicació força el model amb una política de longitud estricta:
- paraules: objectiu ±2%,
- caràcters: objectiu ±3%.

Aquests límits es reporten al final de cada execució.
