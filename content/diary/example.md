---
title: How these pages work
date: 2026-12-05
draft: true
---

This is an example entry. It shows while developing (`npm run dev`) and never on the built site, because of the `draft: true` line at the top.

To write a real one, add a file next to this one, say `content/diary/2026-12-08-first-snow.md`, starting with a **title** and a **date**:

```
---
title: First snow
date: 2026-12-08
---
```

Then write in plain paragraphs. Leave an empty line between them. You can use *italics*, **bold**, [links](https://matthewsuban.com), lists:

- like this one
- with a second line

## and small headings

Pictures work too, from `public/`: ![the tree](/og.jpg)

---

The newest entry opens first, and the index lists them all by date.
