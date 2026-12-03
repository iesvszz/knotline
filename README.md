# KNOTLINE

A digital publication experience for KNOTLINE.

## Development

Install dependencies and start the local development server:

```sh
npm install
npm run dev
```

Create a production build with `npm run build`.

## Publishing a new issue

The reader shows pre-rendered page images, not the PDF itself (much lighter to load and display).

1. Replace `public/current-issue.pdf` with the new issue.
2. Run `npm run issue:render`. It writes the pages and cover to `public/issue/` and the page list to `src/lib/current-issue.json`.
3. Update the issue's date in `src/lib/publications.ts`.
