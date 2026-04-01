# Reescriu (GitHub Pages)

Aplicació **estàtica** per GitHub Pages que permet:
- reescriure text,
- humanitzar-lo,
- tornar-lo a redactar,
a partir d'instruccions per xat i/o fitxer (`.txt`, `.md`, `.docx`).

## Com funciona

- Frontend pur (`index.html` + `script.js` + `styles.css`).
- Crida directa des del navegador a l'API de respostes d'OpenAI.
- Control de mida:
  - paraules objectiu: ±2%
  - caràcters objectiu: ±3%
- Si la mida se'n va, fa fins a 2 intents d'ajust automàtic.

## Desplegament a GitHub Pages

1. Puja el repositori a GitHub.
2. Activa **Settings → Pages → Build and deployment → GitHub Actions**.
3. Fes push a `main` (o `work`) i el workflow publicarà l'app.

## Seguretat

L'API key s'introdueix al navegador i **no s'emmagatzema al servidor** (app estàtica).
Per entorns productius, és recomanable un backend proxy per protegir credencials.
