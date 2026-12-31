# App map

Which files to open for each part of the app. Go to your row, open those files, and stop there if they answer it.
Paths are under `src/`.

## Screens

| Screen | Files |
| --- | --- |
| Frame, theme, sign-in gate | `app/layout.tsx`, `app/globals.css`, `lib/theme.ts`, `components/theme-toggle.tsx`, `middleware.ts` |
| Buttons: colors and sizes | `components/ui/button.tsx` |
| Your name, apps and merge rule | `config.ts` |
| Home (tabs: Notes, Bugs, Pull requests) | `app/page.tsx`, `components/dashboard.tsx` |
| Notes: write a note | `components/notes-view.tsx`, `lib/notes.ts` (checks, issue text), `lib/shrink-image.ts` |
| Notes: the list | `components/{notes-board,note-pills}.tsx`, `hooks/{use-notes,use-read-notes}.ts`, `lib/note-read.ts` |
| One note: review an idea, plan, build, ask for changes | `app/notes/[owner]/[repo]/[number]/page.tsx`, `components/{note-detail,item-page,item-actions,start-buttons}.tsx` |
| One pull request: review, merge | `app/pulls/[owner]/[repo]/[number]/page.tsx`, `components/{pull-review,item-actions}.tsx` |
| Bugs tab | `components/{issue-card,issue-filters,summary-counts,collapse-controls}.tsx`, `lib/{issue-utils,labels,status,parse-issue}.ts` |
| Pull requests tab | `components/pr-card.tsx`, `lib/{pr-utils,parse-pr}.ts` |
| Refresh, pull to refresh | `hooks/use-pull-to-refresh.ts`, `lib/refresh-client.ts`, `components/pull-to-refresh-indicator.tsx` |
| Sign in, Face ID | `app/login/page.tsx`, `components/{login-form,passkey-buttons}.tsx`, `lib/{auth,session,passkeys,login-guard}.ts`, `app/api/auth/` |
| Alerts button | `components/notifications-button.tsx`, `lib/device-setup.ts` |

## How things work

| Job | Files | Test beside it |
| --- | --- | --- |
| Which apps are covered | `lib/types.ts` (`REPOS`, bugs and pull requests), `lib/notes.ts` (`NOTE_REPOS`, adds Patchboard) | `notes.test.ts` |
| What status a note has | `lib/note-status.ts` | `note-status.test.ts` |
| Read and change notes on GitHub | `lib/notes-github.ts`, `app/api/notes/`, `app/api/pulls/[owner]/[repo]/[number]/route.ts` | |
| Start the Plan / Build task | `lib/task.ts` → `lib/greenlight.ts` | `greenlight.test.ts` |
| GitHub requests; bugs, approve, comment | `lib/github.ts`, `app/api/issues/` | `github-issues.test.ts` |
| Load pull requests and their checks | `lib/{github-prs,pulls}.ts` | `parse-pr.test.ts`, `pr-utils.test.ts` |
| Saved copy of bugs and pull requests | `lib/{cache,cache-policy,snapshot-store,warm-guard}.ts`, `app/api/{refresh,warm}/route.ts` | `cache-policy.test.ts`, `warm-guard.test.ts` |
| iPhone alerts | `app/api/webhooks/github/route.ts` → `lib/github-events.ts` → `lib/push.ts` | `github-events.test.ts` |
| Fix and revise tasks for bugs | `lib/{fix-webhook,fix-webhook-request,revise-webhook}.ts` | `fix-webhook-request.test.ts` |
| Screenshots (branch `patchboard-assets`) | `app/api/screenshots/[id]/[n]/route.ts`, `lib/notes-github.ts` | |
| Feature review drawings (same branch) | `app/api/drawings/[id]/[n]/route.ts`, `lib/note-status.ts` (`parseIdea`) | `note-status.test.ts` |
| Small saved files (passkeys, devices) | `lib/blob-json.ts` | |
| Sample data | `lib/{mock-data,mock-pull}.ts` | |
