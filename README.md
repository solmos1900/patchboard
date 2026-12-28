<h1 align="center">Patchboard: find bugs and ship features from your phone</h1>

<p align="center">One board for all your projects. Claude finds the bugs and builds the fixes. You decide what ships.</p>

<p align="center">
  <strong><a href="#quick-start">Quick start</a></strong> ·
  <strong><a href="docs/SETUP.md">Full setup</a></strong> ·
  <a href="docs/SETUP.md#if-something-doesnt-work">Help</a>
</p>

<p align="center">
  <img src="docs/images/notes.png" alt="Notes tab: one plan waiting on you and one note not started" width="260">
  <img src="docs/images/bugs.png" alt="Bugs tab: a high severity bug with Approve and Ask for changes" width="260">
  <img src="docs/images/merge.png" alt="A pull request with checks passing and a Merge button" width="260">
</p>

<p align="center"><sub>Your notes &nbsp;·&nbsp; Bugs Claude found &nbsp;·&nbsp; A change ready to merge</sub></p>

## What you can do

### Jot it down on the go

Think of a feature while you're out? Spot a bug while using your app? Type a line, pick the project, add a
screenshot, and it's saved.

Every open bug, feature and change for all your projects sits in one list, sorted by what needs you. No more
digging through Claude sessions to work out where something went. Finished items stay listed for two weeks, and
remain as issues in your GitHub repositories.

<p align="center">
  <img src="docs/images/add.png" alt="Add a note: project, description, screenshots and type" width="260">
  <img src="docs/images/notes.png" alt="One list of notes across projects, with a plan waiting on you and a note not started" width="260">
</p>

### Read the plan, then build

Claude writes a plan in plain words. Nothing is built until you say so.

<p align="center"><img src="docs/images/plan.png" alt="A plan with a Build this plan button" width="260"></p>

### Catch bugs you didn't

A scheduled scan files bugs by severity and flags the ones that need you, such as a database change. Tap **Approve** to have it fixed.

<p align="center"><img src="docs/images/bugs.png" alt="The Bugs tab sorted by severity" width="260"></p>

### Merge from your phone

See what changed, then merge or ask for changes.

<p align="center"><img src="docs/images/merge.png" alt="Reviewing and merging a pull request" width="260"></p>

## Quick start

You need a GitHub account and a free Vercel account. Plans, builds and bug scans also need a paid Claude plan.

1. **Copy it.** Open [github.com/new/import](https://github.com/new/import), paste `https://github.com/solmos1900/patchboard` and choose **Private**.
2. **Name your projects.** Edit `src/config.ts` in your copy:

   ```ts
   export const OWNER = "your-github-username";
   export const APPS = [
     "my-first-app",
     "my-second-app",
   ];
   ```

3. **Get a GitHub token** for those projects and your copy ([which permissions](docs/SETUP.md#3-create-a-github-token)).
4. **Deploy.** [Import your copy into Vercel](https://vercel.com/new) with `GITHUB_TOKEN` and `DASHBOARD_PASSWORD`.
5. **Open your site** on your phone and sign in.

Then [add storage](docs/SETUP.md#5-add-storage), [connect Claude](docs/SETUP.md#6-connect-claude-plans-and-builds), [turn on alerts](docs/SETUP.md#7-iphone-alerts) and [start bug scans](docs/SETUP.md#10-find-and-fix-bugs-optional).

## Good to know

- Run your **own copy**. Your site acts with your GitHub access, so don't share it.
- Nothing merges until you tap **Merge**.
- Secrets stay in Vercel. Never commit them.
- Screenshots above use made-up sample projects.

## Develop

```bash
npm install
USE_MOCK_DATA=1 DASHBOARD_PASSWORD=preview npm run dev -- --port 43123
```

```bash
npm test && npm run build && npx tsc --noEmit && npm run lint
```

## License

[MIT](LICENSE)
