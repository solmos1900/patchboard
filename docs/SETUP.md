# Setup

[← Back to the overview](../README.md)

Steps 1 to 5 give you notes, review and merge. The rest adds Claude, alerts and Face ID.

## 1. Make your own private copy
Go to [github.com/new/import](https://github.com/new/import), paste this repository's address, name your copy and
choose **Private**. Import rather than fork: a fork of a public repository is public, and your notes and
screenshots are saved inside your copy.

## 2. Tell it who you are
In your copy, open [`src/config.ts`](../src/config.ts) on GitHub, click the pencil icon, change the values between
the quotes and commit.

Say your GitHub username is `jsmith` and your projects are at `github.com/jsmith/budget-app`,
`github.com/jsmith/My-Website` and `github.com/jsmith/recipes`, and you named your copy `patchboard`:

```ts
export const OWNER = "jsmith";
export const OWNER_NAME = "Jordan";

export const APPS = [
  "budget-app",
  "My-Website",
  "recipes",
];

export const DASHBOARD_REPO = "patchboard";
export const MERGE_BY_HAND_APP = "";
```

| Setting | What to type |
| --- | --- |
| `OWNER` | Your GitHub username, the part right after `github.com/` |
| `OWNER_NAME` | Your first name, shown at the top of the app |
| `APPS` | One line per project: the repository's name in quotes, followed by a comma |
| `DASHBOARD_REPO` | The name you gave your copy in step 1 |
| `MERGE_BY_HAND_APP` | Leave as `""`. Or one name from `APPS`, to always flag its pull requests for you to merge |

For `APPS`:

- Type only the name: `"budget-app"`, not `"jsmith/budget-app"` or a web address.
- Spell it exactly as GitHub does, including capitals and hyphens.
- Add or delete lines to match how many projects you have. One is fine.
- Don't list your copy of Patchboard; it's included automatically.

## 3. Create a GitHub token
GitHub → **Settings → Developer settings → Fine-grained tokens → Generate new token**.

- Repository access: **Only select repositories**: every app in `APPS`, plus your copy
- **Contents**, **Issues** and **Pull requests**: read and write
- **Commit statuses** and **Actions**: read-only

Copy the token. It expires on the date you choose; make a new one before then.

## 4. Put it online
In [Vercel](https://vercel.com/new), import your copy and add two environment variables:

- `GITHUB_TOKEN`: the token from step 3
- `DASHBOARD_PASSWORD`: a long password you don't use anywhere else

Deploy. Only pushes to `main` redeploy. After changing a variable, redeploy by hand.

## 5. Add storage
Vercel → your project → **Storage** → create a **Blob** store, choose **Private** access, and connect it. Then
check that **Settings → Environment Variables** lists `BLOB_READ_WRITE_TOKEN`, and redeploy. Alerts and Face ID
need both.

## 6. Connect Claude (reviews, plans and builds)
1. Open [`docs/plan-build-task.txt`](plan-build-task.txt) and copy all of it. **Don't edit the file** in your
   copy, or later updates will conflict.
2. At [claude.ai/code/routines](https://claude.ai/code/routines), create a task. Attach your copy and every app.
3. Paste it as the task's instructions, and nothing else. **In the task box**, replace every
   `your-username/patchboard` with your copy, then every other `your-username` with your GitHub username. Remove
   connectors it doesn't need.
4. Add an **API** trigger. Copy its URL and token.
5. In Vercel, set `PATCHBOARD_WEBHOOK_URL` to the URL (it ends in `/fire`) and `PATCHBOARD_WEBHOOK_KEY` to the
   token. Redeploy.

Test it: add a small note marked **bug** and tap **Write the plan first**.

## 7. iPhone alerts
1. On any computer with Node, run `npx web-push generate-vapid-keys`. In Vercel set `VAPID_PUBLIC_KEY` and
   `VAPID_PRIVATE_KEY` to the two results.
2. In Vercel set `GITHUB_WEBHOOK_SECRET` to a long random string. Redeploy.
3. In **each** repository (your apps and your copy): **Settings → Webhooks → Add webhook**.
   - Payload URL: `https://YOUR-SITE.vercel.app/api/webhooks/github`
   - Content type: `application/json`
   - Secret: the same string
   - Events: **Pull requests** and **Issue comments**
4. On the iPhone, open the site in Safari → **Share → Add to Home Screen**. Open it from the icon and tap
   **Turn on alerts** at the bottom of **Notes**.

## 8. Face ID
Sign in with your password and tap **Set up Face ID** at the bottom of **Notes**. The Home Screen app keeps its
own sign-in, so sign in there once. To start over, delete `patchboard/passkeys.json` from the Blob store.

## 9. Teach Claude your apps (optional, saves time and usage)
Add two short files to each app:

- `CLAUDE.md`: what the app is, rules that must not be broken, and the commands that check it
- `docs/APP_MAP.md`: which files run each screen

Ask Claude Code to write them, then check them. This repository's [`CLAUDE.md`](../CLAUDE.md) and
[`docs/APP_MAP.md`](APP_MAP.md) are examples. To have a design skill used for screen changes, add the
skill to your Claude account and name it in that app's `CLAUDE.md`.

## 10. Find and fix bugs (optional)
The **Bugs** tab lists open issues labelled `bug` plus `severity: critical`, `high`, `medium` or `low`, sorted by
severity, with a flag and checklist on the ones that need something from you outside the code, such as a
database change, a script or a key. The tab opens on bugs that still need your review; once you tap **Approve**,
find the bug again by changing **Filters and sort**.

Both tasks are written to keep your Claude usage low. The scan reads only the code that changed since its last
run, skips apps with no changes, and files at most 3 confirmed bugs per app (medium severity or higher). The fix
task works on one app, one pull request and up to 3 approved bugs per run.

At [claude.ai/code/routines](https://claude.ai/code/routines), create two more tasks, attach your apps **and your
copy of Patchboard**. Paste each file's text into its task, then set the repository names and `your-username`
**in the task box**, not in the file:

- **Find bugs:** paste [`docs/bug-scan-task.txt`](bug-scan-task.txt). Run it every other day with the
  custom schedule `31 5 */2 * *`. The **first run only records where to start**, so expect no bugs from it. It
  keeps that record in an issue called "Bug scan log" in your copy. To check older code, ask Claude for a
  one-off review.
- **Fix approved bugs:** paste [`docs/fix-bot-task.txt`](fix-bot-task.txt). Add an **API** trigger and set
  `FIX_WEBHOOK_URL` and `FIX_WEBHOOK_KEY` in Vercel, so tapping **Approve** starts it. A weekly schedule
  (`37 5 * * 0`) catches anything missed.

Remove connectors the tasks don't need, and check your usage after the first few runs.

Set `REVISE_WEBHOOK_URL` to have a task rewrite a report after you comment. See
[`.env.example`](../.env.example) for every setting.

## Updating your copy
Your copy doesn't update itself. [`CHANGELOG.md`](../CHANGELOG.md) in the original says
[what changed](https://github.com/solmos1900/patchboard/blob/main/CHANGELOG.md) and whether you need to do
anything.

To get an email for each update, open the [original](https://github.com/solmos1900/patchboard) and choose
**Watch → Custom → Releases**.

The first time, download your copy and point it at the original:

```bash
git clone https://github.com/YOUR-USERNAME/patchboard.git
```

```bash
cd patchboard
```

```bash
git remote add upstream https://github.com/solmos1900/patchboard.git
```

Then, for each update:

```bash
git pull --no-rebase upstream main
```

```bash
git push
```

Vercel redeploys on its own. Your settings in `src/config.ts` are kept. If the changelog says a task's
instructions changed, paste them into the task again (steps 6 and 10).

**If it says `CONFLICT` in a `docs/...-task.txt` file**, you edited that file earlier. Take the new version, then
finish the update:

```bash
git checkout upstream/main -- docs/plan-build-task.txt docs/bug-scan-task.txt docs/fix-bot-task.txt
```

```bash
git commit --no-edit
```

```bash
git push
```

Your Claude tasks keep their own text, so nothing there is lost. A conflict in any other file means you changed
the code; ask Claude Code to merge it.

## If something doesn't work
| Problem | Check |
| --- | --- |
| Lists are empty or won't load | The token includes that repository and hasn't expired; names in `src/config.ts` match |
| "Write the plan first" fails | Both `PATCHBOARD_` variables, then redeploy |
| Nothing happens after planning starts | **Watch progress**, and that the task has every repository attached |
| No alerts | Webhook secret matches (GitHub shows recent deliveries), Blob store connected, app opened from the Home Screen |
| "Too many wrong passwords" | Wait 15 minutes |

