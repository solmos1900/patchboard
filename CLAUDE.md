# Patchboard

A private, phone-first board for your own apps: jot notes, have Claude plan and build them, review and
merge pull requests, and approve bugs. Next.js 16 App Router, Tailwind, on Vercel. GitHub is the database:
notes and bugs are issues, and labels, comments and pull requests hold their status.

**Find code with [`docs/APP_MAP.md`](docs/APP_MAP.md)**: it lists the files behind each screen and job.
Look up your area there and open only those files. Setup is in `docs/SETUP.md`; names and apps are in
`src/config.ts`. The Plan / Build task's instructions are in `docs/plan-build-task.txt`.

## Rules
- **Hidden tags and labels are a contract** between the app and the Plan / Build task: the `patchboard-*`
  tags in `src/lib/note-status.ts` and labels in `src/lib/greenlight.ts`. If you change one, update
  `docs/plan-build-task.txt` (and `docs/fix-bot-task.txt` for `patchboard-fix`) too, and say in the pull
  request that the task needs pasting again.
- **Text can mention a tag without being one.** Check for the tag you expect before the change-request tag.
- **Only the owner counts.** Ignore issues and comments from anyone but `REPO_OWNER_LOGIN`; some repos may be public.
- **A feature is reviewed and planned before it is built**; bugs and changes may build directly. Merging
  happens only when the owner taps it. Merges pin the commit that was reviewed.
- **Secrets stay on the server.** The GitHub token and webhook keys never reach the browser.
- **Every route needs sign-in** unless it is in `PUBLIC_PATHS` in `src/middleware.ts`; those guard themselves. It
  skips paths ending in an image extension, so image routes check sign-in themselves.
- **Keep status rules pure:** put them in `src/lib/` files with no server imports, with a test beside them.
- **Phone first:** 44px touch targets, and dark is the default theme. When you use a new color shade, make sure
  `src/app/globals.css` redefines it for dark.
- **Button colors mean something:** use the variants in `src/components/ui/button.tsx` (teal moves work forward, gray is
  neutral, blue opens something else, amber redoes, red closes). Never leave a button as plain text.
- Messages shown to the owner are plain words, not error codes (`UserError` in `src/lib/task.ts`).

- **People run their own copies.** For a change they can see, or one needing a setup step, add it to
  `CHANGELOG.md`. In the original `solmos1900/patchboard`, give the owner a release link for that entry to publish.

## Check your work
There is no CI on GitHub, so run these yourself:

```bash
npm test
npm run build
npx tsc --noEmit
npm run lint
```

To see the bug and pull request tabs on sample data, with no GitHub token:

```bash
USE_MOCK_DATA=1 DASHBOARD_PASSWORD=preview npm run dev -- --port 43123
```

## Keep this guide useful
When you add, move or remove a file listed in the map, update `docs/APP_MAP.md` in the same pull request.
Add a rule here only if breaking it would cause a real bug. Keep this file under 60 lines.
