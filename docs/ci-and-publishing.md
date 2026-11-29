# CI and npm publishing

The [GitHub Actions workflow](https://github.com/dhiraj2105/men-pack/blob/main/.github/workflows/ci.yml) runs on pushes to `main`, pull requests, version-tag pushes, and manual dispatch.

## GitHub Pages documentation site

The static documentation site is built from the Markdown guides, uploaded as a Pages artifact in the `build-docs` job, then deployed in a dependent `deploy-docs` job after successful checks on pushes to `main`. A daily scheduled run refreshes the homepage's all-time npm download count:

- Website: <https://dhiraj2105.github.io/men-pack/>
- Local preview: run `npm run docs:build` and `npm run docs:downloads`, then serve the generated `site/` directory with any static file server.

The download total is aggregated from npm-stat's daily package history through the last complete UTC day. It counts npm download events, not unique users, and is refreshed by the scheduled Pages deployment.

For the first deployment, open **Repository Settings → Pages** and set the build and deployment source to **GitHub Actions**. The workflow's `deploy-docs` job uploads only the generated static site. It does not deploy on pull requests or version-tag pushes.

## Continuous integration

The `build-and-test` job runs on Node.js 22 and 24. It installs from the lockfile, audits dependencies, lints the project, runs tests, and builds the CLI:

```sh
npm ci
npm audit --audit-level=moderate
npm run lint
npm test
npm run build
```

`npm test` also runs a clean build. The generated-project suite validates supported framework/database/language combinations.

## Configure npm publishing

Before creating a release:

1. Make sure the npm package exists and the publishing account can publish it.
2. Create an npm access token with permission to publish `men-pack`.
3. In the GitHub repository, open **Settings → Secrets and variables → Actions** and add a repository secret named `NPM_TOKEN`.
4. Ensure GitHub Actions is allowed to run for the repository.

The publishing job uses `NODE_AUTH_TOKEN` from that secret and requests an npm provenance attestation using GitHub's OIDC token. The job has `id-token: write` permission; do not remove it while using `--provenance`.

## Release a version

Update the package version and create a matching Git tag. For a patch release:

```sh
npm version patch
git push origin main --follow-tags
```

For an explicit version, `npm version` updates the package manifest and lockfile and creates the matching commit and tag:

```sh
npm version 3.0.11
git push origin main --follow-tags
```

The `v*` tag triggers the workflow. Publishing runs only for a tag, after the build-and-test matrix succeeds. Before publishing, the workflow removes the leading `v` and verifies that the remaining value exactly matches `package.json`'s version. A mismatch fails the job. The publish step runs:

```sh
npm publish --access public --provenance
```

The version must not already exist on npm.

## Manual workflow runs

Use **Actions → Build, Test, and Publish men-pack → Run workflow** to run verification manually. A manual run on a branch does not publish; publishing is triggered by pushing a `v*` tag.

If you created a release tag locally but have not pushed it, push that tag to trigger verification and publishing:

```sh
git push origin v3.0.11
```

If the tag is already on GitHub but no tag workflow ran, you can manually dispatch the workflow against that tag:

```sh
gh workflow run ci.yml --repo dhiraj2105/men-pack --ref v3.0.11
```

Only trigger publishing when the tagged package version is not already published on npm.

## Verify before releasing locally

```sh
npm ci
npm audit --audit-level=moderate
npm run lint
npm test
npm run build
npm pack --dry-run
```
