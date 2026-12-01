# matthewsuban.com

A one-page personal-site starter for Matthew Suban. The site is plain HTML, CSS, and JavaScript, with no package installation or build step.

## Preview locally

From the repository folder, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open <http://127.0.0.1:8000> and refresh after edits. Stop the server with `Ctrl+C`.

## Make it yours

- Edit the intro, about text, contact link, and project cards in `public/content.js`. Replace the sample projects as you add work.
- Edit headlines, page structure, and search metadata in `public/index.html`.
- Adjust colors, type, and spacing in `public/styles.css`. The project filters and theme switch live in `public/script.js`.

## Hosting

Vercel serves the files in `public/` directly. The checked-in `vercel.json` selects the static preset for this repository.
