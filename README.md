# Patchboard: find bugs and ship features from your phone

One private, phone-first command center for someone who directs several software projects, as their product
manager: know what's broken, decide what gets done, and ship it, without opening each project or keeping a
separate notes app.

| Step | What happens | You do |
| --- | --- | --- |
| **Find** | A scheduled Claude task checks your recent changes every other day and files the bugs it finds | Nothing |
| **Capture** | Bugs, features and changes you notice while testing go in as notes, with screenshots | Jot it down |
| **Decide** | Bugs are listed by severity and app | Approve the ones worth fixing |
| **Set up** | Work that needs you (a database change, a script, a key) is flagged with a checklist | Do the manual step |
| **Build** | Claude fixes approved bugs, and plans and builds your notes | Review the plan |
| **Ship** | Pull requests waiting on you are in one list | Review and merge |

Finding and fixing use scheduled Claude tasks (step 10). Plans and builds use another (step 6).

Each person runs their **own copy** on their own accounts. Never give someone else your site or password: it
acts with your GitHub access.

| You need | For |
| --- | --- |
| A GitHub account | Your projects, notes and pull requests |
| A Vercel account (free tier works) | Hosting |
| A paid Claude plan with Claude Code on the web | Automatic plans and builds (optional) |
| iPhone with iOS 16.4 or later | Alerts (optional) |

After steps 1 to 5 you can write notes, review and merge. Steps 6 to 9 add the rest.

## 1. Make your own private copy
Go to [github.com/new/import](https://github.com/new/import), paste this repository's address, name your copy and
choose **Private**. Import rather than fork: a fork of a public repository is public, and your notes and
screenshots are saved inside your copy.

## 2. Tell it who you are
In your copy, open [`src/config.ts`](src/config.ts) on GitHub, click the pencil icon, change the values between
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

## 6. Connect Claude (plans and builds)
1. Edit [`docs/plan-build-task.txt`](docs/plan-build-task.txt): replace every `your-username/patchboard` with your copy and every other
   `your-username` with your GitHub username.
2. At [claude.ai/code/routines](https://claude.ai/code/routines), create a task. Attach your copy and every app.
3. Paste the whole of `plan-build-task.txt` as its instructions, and nothing else. Remove connectors it
   doesn't need.
4. Add an **API** trigger. Copy its URL and token.
5. In Vercel, set `PATCHBOARD_WEBHOOK_URL` to the URL (it ends in `/fire`) and `PATCHBOARD_WEBHOOK_KEY` to the
   token. Redeploy.

Test it: add a small note and tap **Write the plan**.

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

Ask Claude Code to write them, then check them. This repository's [`CLAUDE.md`](CLAUDE.md) and
[`docs/APP_MAP.md`](docs/APP_MAP.md) are examples. To have a design skill used for screen changes, add the
skill to your Claude account and name it in that app's `CLAUDE.md`.

## Using it
| Note status | What you do |
| --- | --- |
| Not started | Tap **Write the plan** |
| Plan ready to review | Read it, then **Build this plan** or **Ask for changes** |
| Writing the plan or Building | Wait for the alert, or tap **Watch progress** |
| Ready to review and merge | Read the changes, try it, then **Merge** |

Button colors: teal moves work forward, gray is neutral, blue opens something else, amber redoes, red closes.

## 10. Find and fix bugs (optional)
The **Bugs** tab lists open issues labelled `bug` plus `severity: critical`, `high`, `medium` or `low`, sorted by
severity, with a flag and checklist on the ones that need something from you outside the code, such as a
database change, a script or a key. The tab opens on bugs that still need your review; once you tap **Approve**,
find the bug again by changing **Filters and sort**.

Both tasks are written to keep your Claude usage low. The scan reads only the code that changed since its last
run, skips apps with no changes, and files at most 3 confirmed bugs per app (medium severity or higher). The fix
task works on one app, one pull request and up to 3 approved bugs per run.

At [claude.ai/code/routines](https://claude.ai/code/routines), create two more tasks, attach your apps **and your
copy of Patchboard**, and set the repository names and `your-username` in each file before pasting it:

- **Find bugs:** paste [`docs/bug-scan-task.txt`](docs/bug-scan-task.txt). Run it every other day with the
  custom schedule `31 5 */2 * *`. The **first run only records where to start**, so expect no bugs from it. It
  keeps that record in an issue called "Bug scan log" in your copy. To check older code, ask Claude for a
  one-off review.
- **Fix approved bugs:** paste [`docs/fix-bot-task.txt`](docs/fix-bot-task.txt). Add an **API** trigger and set
  `FIX_WEBHOOK_URL` and `FIX_WEBHOOK_KEY` in Vercel, so tapping **Approve** starts it. A weekly schedule
  (`37 5 * * 0`) catches anything missed.

Remove connectors the tasks don't need, and check your usage after the first few runs.

Set `REVISE_WEBHOOK_URL` to have a task rewrite a report after you comment. See
[`.env.example`](.env.example) for every setting.

## If something doesn't work
| Problem | Check |
| --- | --- |
| Lists are empty or won't load | The token includes that repository and hasn't expired; names in `src/config.ts` match |
| "Write the plan" fails | Both `PATCHBOARD_` variables, then redeploy |
| Nothing happens after planning starts | **Watch progress**, and that the task has every repository attached |
| No alerts | Webhook secret matches (GitHub shows recent deliveries), Blob store connected, app opened from the Home Screen |
| "Too many wrong passwords" | Wait 15 minutes |

## Privacy and safety
- Secrets live only in Vercel. Never commit them.
- Only issues and comments from `OWNER` are trusted.
- Notes and screenshots are only as private as the repository they're saved in.
- One person per copy.

## Develop
```bash
npm install
USE_MOCK_DATA=1 DASHBOARD_PASSWORD=preview npm run dev -- --port 43123
```

```bash
npm test && npm run build && npx tsc --noEmit && npm run lint
```

To get updates into an imported copy, pull from this repository and keep your own `src/config.ts`.

## License
[MIT](LICENSE)
