# npm cache recovery

The environment could not resolve `registry.npmjs.org`, and the user cache could not supply registry metadata for the declared dependency graph. The source cache contained usable package archives. Retrying network installation or running `npm cache clean` would not restore missing metadata.

`.npmrc` now selects `.npm-cache` inside the repository and prefers cached content. `.gitignore` excludes the cache. `package-lock.json` preserves package URLs and integrity hashes for reproducible installation. Existing user cache contents and global npm settings are unchanged.

The optional bootstrap helper reads the existing cache using npm's bundled cache and semver libraries. It verifies each archive against its cached integrity hash, reads its package manifest without extracting files, and builds local registry metadata from those manifests. These metadata entries describe the available cached versions and are reconstructed locally, not downloaded registry responses. Missing required package ranges cause the helper to report an error. It never invents an archive or disables integrity checks.

On this Linux machine, recovery was performed with this command.

```bash
node scripts/restore-npm-cache.cjs /home/suraj-singh/.npm
```

For another machine, supply its existing npm cache directory. The helper uses libraries bundled alongside the Node installation's npm executable and reports failure if that layout is unavailable. It is a recovery utility, not an application dependency.

After recovery, these commands successfully installed, verified, tested and built the project without registry access.

```bash
npm ci --offline --ignore-scripts --no-audit --no-fund
npm cache verify
npm run verify
```

The normal lifecycle-script installation reached esbuild but its synchronous binary check failed with `EPERM` in this sandbox. `--ignore-scripts` is supplied explicitly for this sandbox. The cached esbuild and Rollup platform binaries were present and a full production build then passed. This flag is not a global npm setting. Normal development machines should use `npm ci`, which runs lifecycle scripts.

Vitest was updated to cached version 4.1.10 and express-rate-limit to cached version 8.2.1. Supertest was unavailable, so the tests now use Node's HTTP objects and fetch. The React 18 and Vite 6 stack was retained. Security advisory checks were not run because registry access remains unavailable.

`npm cache verify` verified 418 content entries totaling 40,219,575 bytes. A clean offline installation added 195 packages. Cache contents are local artifacts. A fresh checkout still needs registry access or a separately populated cache to install dependencies.

The subsequent feature build added cached jsdom and Testing Library packages for client interaction tests. Its clean installation added 244 packages and cache verification found 517 content entries totaling 46,628,226 bytes. Mermaid.js and Faker archives were absent, so the application uses documented local substitutes instead of adding dependencies that cannot install offline.

The official [npm cache documentation](https://docs.npmjs.com/cli/v11/commands/npm-cache/) describes cache verification and integrity checks.
