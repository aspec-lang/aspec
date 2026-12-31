# Releasing Aspec

All packages and the VS Code extension share **one version**.

- `dev`: daily work. Nothing is published from it.
- `main`: what is released.

## Steps

1. Set the new version on `dev`:

   ```bash
   git switch dev && git pull
   bun run version:set 0.2.6
   git commit -am "chore: release 0.2.6"
   git push
   ```

2. On GitHub, open a pull request from `dev` to `main`. Merge it once CI is green.

3. Tag `main`. This starts the publication:

   ```bash
   git switch main && git pull
   git tag v0.2.6
   git push origin v0.2.6
   ```

4. Check the **Release** workflow in the Actions tab.

5. Install the extension: download the `.vsix` from the GitHub release, then run
   `code --install-extension aspec-vscode-0.2.6.vsix --force`.

## If something fails

| Problem | What to do |
| :-- | :-- |
| `Expected version ...` | Run the `version:set` command shown in the message and commit. |
| `This tag is not on main` | Delete the tag (`git tag -d v0.2.6 && git push origin :v0.2.6`), merge into `main`, tag again. |
| Publication stopped halfway | Re-run the failed job. Published packages are skipped. |

Never reuse a version that is already on npm: release a new one.