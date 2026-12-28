# Nesterenko family tree

Interactive genealogy website for Oleksandr Mykolaiovych Nesterenko.

The UI is in Ukrainian. All names, dates, places, notes and hypotheses come from `data/family.json`, extracted from the source tree. Nothing is invented: missing facts stay empty.

## Local development

```bash
npm install
npm run dev
```

The production build uses the GitHub Pages base path `/nesterenko-family-tree/`.

```bash
npm run build
npm run preview
```

Then open `http://127.0.0.1:4173/nesterenko-family-tree/`.

## GitHub Pages

Pushes to `main` build the static site and deploy it to:

https://stan0men.github.io/nesterenko-family-tree/

If Pages is not enabled yet, set **Settings → Pages → Source = GitHub Actions**.
