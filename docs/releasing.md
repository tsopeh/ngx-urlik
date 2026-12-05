# Releasing

A release moves finished work onto `master`, bumps the version, tags it, publishes the package to
npm, and announces it on GitHub. The maintainer runs `npm publish` alone, because npm signs in
through the maintainer's browser. An agent runs every other step, and asks before each step that
other people can see: a push, a GitHub release, or an issue comment.

## Before the release

- **Collect the work on one branch.** Feature branches land on a branch cut from `origin/master`,
  such as `next-release`, as linear commits. `master` has no merge commits, so use cherry-picks or
  rebases, never `git merge` without `--ff-only`.
- **Rewrite that branch's history when asked.** Back it up first as `<branch>--bk-<n>`, rebuild a
  few commits from the final diff with `git reset --soft`, and check that `git diff <backup> HEAD`
  is empty.
- **Point history entries at the final commits.** `docs/development-history.md` names commits by
  hash, and a history rewrite changes every hash. Search the file for the old hashes and replace
  them before tagging.

## Choose the version

| Change                                                       | Version             |
| ------------------------------------------------------------ | ------------------- |
| The public API breaks: a type, name, or return value changes | Major, like `3.0.0` |
| New API, or existing calls write or read differently         | Minor, like `2.4.0` |
| Docs, the demo, or a fix that changes no documented behavior | Patch, like `2.4.1` |

A new peer dependency is at least a minor release. Explain in the release notes why it's safe to
add, as 2.4.0 does for `@angular/common`.

## Steps

1. **Fast-forward `master`.** `git checkout master && git merge --ff-only <branch>`.
2. **Make the release commit.** Set `version` in `package.json` and
   `projects/ngx-urlik/package.json`, then run `npm install --package-lock-only --ignore-scripts`
   to update `package-lock.json`. In `docs/development-history.md`, add a timeline row for the
   version, update "The package version is", and add a sentence saying what the version ships.
   Commit as `chore: release X.Y.Z` with a body that says what changed for users.
3. **Run `npm run release:check`.** It cleans, checks formatting, lints, builds, runs every test
   suite and the end-to-end tests, and packs a dry run. The dry run prints the version and the
   package size. Don't tag a commit whose check fails.
4. **Tag the release commit.** `git tag -a vX.Y.Z -m "ngx-urlik X.Y.Z"`.
5. **Push `master` and the tag, after the maintainer approves.** `git push origin master vX.Y.Z`. A
   push to `master` also deploys the demo to GitHub Pages through
   `.github/workflows/deploy-demo.yml`.
6. **The maintainer publishes.** In the agent's session, the maintainer types `! npm login` if
   needed, then `! npm run release`. That script stops if the working tree has changes, runs
   `npm ci` and `release:check` again, and publishes `dist/ngx-urlik`. A successful publish logs
   `PUT 202` in the newest file under `~/.npm/_logs/`.
7. **Wait until npm lists the version.** The registry can take several minutes after `PUT 202`.
   Check `https://registry.npmjs.org/ngx-urlik` until `versions` includes `X.Y.Z` and
   `dist-tags.latest` is `X.Y.Z`; its `gitHead` must be the release commit.
8. **Create the GitHub release, after the maintainer approves the notes.**
   `gh release create vX.Y.Z --verify-tag --latest --title X.Y.Z --notes-file <notes>`.
9. **Answer the issues the release closes.** Show each reply to the maintainer before posting. Link
   the release, then close the issue with `gh issue close <n> --reason completed`.

## Release notes

Write them with [Plainspoken Engineering](writing-style.md), in this order:

1. One sentence that names what the version adds or changes, and the issues it comes from.
2. The install command, `npm install ngx-urlik@X.Y.Z`, and the npm link,
   `https://www.npmjs.com/package/ngx-urlik/v/X.Y.Z`.
3. One `##` section per user-facing change, with a short example. Say what changed since the last
   version, and name any behavior change an app could notice.
4. A `## Docs` section of one or two sentences. Don't list each docs edit.
5. The changelog link, `https://github.com/tsopeh/ngx-urlik/compare/vPREVIOUS...vX.Y.Z`.

Don't add an upgrade guide unless the maintainer asks for one. Keep the notes out of the repo, in a
scratch file, until they're posted.

## Issue replies

Show every reply to the maintainer before posting it. Start with the answer, not with thanks. Take
each item the issue raised in order, and say whether it shipped, which commit or README section
covers it, and why a declined item was declined. Link README sections at the tag, such as
`https://github.com/tsopeh/ngx-urlik/blob/vX.Y.Z/README.md#update-query-parameters-patchquery`, so
the links survive later edits.
