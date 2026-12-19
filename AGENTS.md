# Working in this repo

matthewsuban.com: Matthew's floating island (three.js + TypeScript + Vite), with the cottage, the diary, the forum and the account page as separate Vite pages. [README.md](README.md) says where things live, [ROADMAP.md](ROADMAP.md) holds the plan and its rules, and [STATUS.md](STATUS.md) is the plain-language record of what each task changed.

Every agent working here follows this file: Claude Code, Codex, Antigravity or another one.

## "Work on the roadmap"

When Matthew says **"work on the roadmap"**, **"next"** or **"do task N"**:

1. **Start clean.** You work on the `island` branch, never `main`. Run `git status` and `git pull --ff-only`. If the working tree has uncommitted changes you didn't make, don't discard them; see *Handing off* below.
2. **Pick the task.** Take the task named, or else the first row of the [board](ROADMAP.md#board), read top to bottom, whose status is 🔄 (finish those first) or ⬜. Skip ⛔, 💤, 👀 and ✅. Never start anything from *Ideas for later* or the parking lot on your own.
3. **Read before you build.**
   - Read the task's whole prompt (`roadmap/NN-*.md`) and the Logs of the tasks it depends on.
   - Read *Rules every task follows* in ROADMAP.md.
   - Read the code the prompt names. The prompts for tasks 80+ were written against commit `b3e690f` (2026-12-19), and earlier tasks may have moved things since.
4. **Mark it 🔄** on the board as you start (it's committed with the Status commit at the end).
5. **Build only what the prompt asks for.** Anything else you notice goes to the parking lot in ROADMAP.md. Follow *Fit the codebase*:
   - words in `src/content.ts` (the cottage's in `src/cottage/content.ts`)
   - a `System` for per-frame work
   - a low-quality path and reduced motion for every effect
   - new subpages as separate Vite pages
   - the island's first load stays free of Firebase
6. **Meet the Definition of done** in ROADMAP.md. That means typecheck and build pass, and the console is clean. QA screenshots of every view you touched (desktop and phone, day and night), and you look at them yourself. Performance compared with the budget in `qa/budget.json`. Keyboard and screen-reader access, and Escape closing what it opened. Anything with accounts gets a `scripts/test-*.mjs` run on the Firebase emulators, never production. For example: `npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-<task> --only auth,firestore "node scripts/test-<task>.mjs"`.
7. **Write the Log** in the task's `## Log`, in the style of tasks 75–79:
   - the date and your name (Claude, Codex, Antigravity)
   - what changed and why, in plain words
   - how you checked it
   - screenshots saved as `roadmap/img/NN-*.jpg` and linked
   - tick the *Done when* boxes that are true
   - **Still open:** anything left for Matthew
8. **Commit and push.**
   - `Task N: <what changed>` holds the code, that task's `roadmap/NN-*.md` and its screenshots. It holds nothing else, so `git revert` undoes exactly one task.
   - Then `Status: task N ready for review` sets the board row to 👀. It also adds the task to the end of STATUS.md's numbered list, the way tasks 78–79 were added: `### N · <short title> 👀 ready for review · <commit>`, then **Changed**, **Try it**, **Verified** and **Still open** lines in plain words.
   - Push `island`; Vercel builds a preview.
9. **Report** in a few lines: what changed, how you checked it, what's still open.

A task becomes ✅ only when Matthew says **"approve N"**. Then, and only then, move `main` forward to `island`, push `main` (which deploys to production), set the row to ✅ and change its STATUS.md heading to `✅ live`.

## Unattended runs

The overnight runner (below) starts agents with nobody at the keyboard. The same steps apply, plus these rules.

**Don't ask; decide.** Nobody will answer until morning. Use the prompt, the rules and the code to choose, and write each real choice under **Decisions** in the Log so it can be reviewed.

**Never, on your own:**
- merge or push to `main`, or deploy to production; force-push, or rewrite history that's already pushed;
- deploy Firestore rules (`firebase deploy`), or write to production Firestore or Auth (use the emulators);
- change settings, domains, environment variables or secrets in Vercel, Firebase, Google Cloud or GitHub, or create cloud resources (Blob stores, buckets, databases);
- buy anything, or spend generation credits: Google Flow, Meshy, Higgsfield, or any paid image, video or 3D service. Art the prompts ask for is made in code, in Blender or by hand;
- email, message or notify anyone except through the runner's own notification;
- delete someone else's uncommitted work, or user data.

**When the prompt is wrong about the code,** find where the code really is, note the difference in the Log, and carry on if the goal is still clear.

**When you're truly blocked** (the task needs one of the *never* items above, or an answer only Matthew can give):
1. Do all the work that doesn't depend on it.
2. Write the exact question or action under **Needs from you** in the Log.
3. Set the board row to ⛔, with a short note in its *Needs from you* column.
4. Commit (`Status: task N waiting on …`), push, and stop.

A rules change that the emulators have tested is not a block. Commit it, finish the task, and list `firebase deploy --only firestore:rules` under *Still open*.

**Handing off.** You may be cut off mid-task by a usage limit or a timeout, and the next agent (maybe a different model) carries on from the working tree.
- On a long task, add short dated notes to the Log as you go.
- If you know you're stopping early, finish with a **Handoff** note: what's done, what's left, and the exact commands to check it.
- When you pick up a 🔄 task, read `git status`, `git diff` and the latest Handoff note first. Keep the good work and finish the rest. Don't start over unless the partial work is wrong, and say so if it is.

**Leave things tidy.** Stop any dev servers, emulators and browsers you started. Don't leave scratch files in the repo (`qa/` runs are git-ignored). Leave nothing uncommitted except another agent's work.

**One task per run** when the runner starts you. A task can take hours; that's fine. Never skip the Definition of done to finish sooner.

## The overnight runner

`scripts/roadmap-runner.mjs` works through the board one task at a time with headless agents:

- **Antigravity**: `agy`, model `gemini-helium-xhigh`
- **Codex**: `codex exec`, model `gpt-6.2-sol`, reasoning `xhigh`

It tells each agent "work on the roadmap: task N", waits, then reads the board.

- **A finished task** (👀 or ⛔ on the board) means it moves on to the next one.
- **A usage limit** means it switches to the other agent, which continues the same task from the working tree.
- **Both agents out of usage** means it sleeps until the earliest reset. It reads Antigravity's reset times from `agy usage`, and Codex's from its "try again at …" message.
- **A task that fails 3 times** for any reason other than limits is skipped. You get a notification.

A task file can ask for a particular agent with an `**Agent:**` line, such as `**Agent:** codex gpt-6.3-astra` in task 121. The runner uses that agent when it has usage, and the default rotation otherwise.

```sh
caffeinate -dimsu node scripts/roadmap-runner.mjs    # start (keeps the Mac awake), in its own terminal tab
node scripts/roadmap-runner.mjs --status             # current task, agents, cooldowns, recent log
node scripts/roadmap-runner.mjs --stop               # stop after the current agent finishes (--now to stop at once)
node scripts/roadmap-runner.mjs --dry-run            # show what it would run next, and how
```

Other options: `--task N` (run only that task), `--providers codex,agy` (choose the order), `--max-tasks N`, `--until 08:00`. It keeps its log and state in `~/.local/state/ms-web-roadmap/`: `runner.log`, one log per agent run in `runs/`, and `state.json`. Only one runner can run at a time. After a reboot, just start it again: it picks up from the board.

## Project facts that are easy to get wrong

- **The island's first load stays free of Firebase.** Auth loads about a second after entry. Firestore loads only after sign-in. Public data is read over Firestore REST (see `src/shared/cottageConfig.ts`, `src/shared/hevyPrs.ts`). Keep it that way: QA measures it.
- **Accounts.** The admin is the Firebase custom claim `admin: true`. Use `isSiteAdmin()` / `watchCottageAdmin()` to show or hide admin UI; real protection comes from Firestore rules or a server check. Server code lives in `api/*.ts` (Vercel functions), with `server/firebaseAdmin.ts` for the Admin SDK. `vite.config.ts` mounts the same handlers in dev and preview, so a new endpoint needs a line there too.
- **Pearls, starlights, inventory and claims** (from task 98 on) are read and changed only through the server API, never by writing to Firestore from the browser.
- **The island model is made in Blender.** Never edit the GLB by hand. `npm run island` rebuilds and bakes (about 13 minutes), then run `npm run optimize`. Coordinates are in `blender/lib/layout.py`, and the names the web app looks for are listed at the top of `blender/lib/props.py`.
- **The site's voice:** short, lowercase labels ("back to the island", "walk around"), and plain, warm sentences. Day and night both matter (`body.night`), and so do sunrise and sunset (task 66).
- **Claude's own rule** (lean reviews): once checks that cover the change have passed, read your own diff once. Don't start review agents.
