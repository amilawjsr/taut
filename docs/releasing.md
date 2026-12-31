# Releasing

1. In a pull request, change `version` in `package.json` (run `npm install` to update the lock
   file) add a section to `CHANGELOG.md`, and
   change the version in the README's install links. Merge it.
2. Tag it:

   ```bash
   git tag v0.1.0-beta.3 && git push origin v0.1.0-beta.3
   ```

The release workflow builds the npm package, the Python package, both Mac apps and the Windows
installer. It opens each one before anything is released. A version with a dash, such as
`-beta.2`, is marked as a pre-release.

Versions follow semver: `0.1.0-beta.1`, `0.1.0-beta.2`, `0.1.0`, `0.1.1`, `0.2.0`. Before 1.0, a new
middle number may break things. PyPI writes the same version as `0.1.0b1`.

## Switch on the registries

Each needs the owner once. After that, no passwords or tokens are stored for npm and PyPI.

| Registry | Once | Then |
| --- | --- | --- |
| npm | Run `npm login`, then `npm publish taut-studio-<version>.tgz --tag beta --access public` with the file from the release. On npmjs.com, open the package's settings and add this repository's `release.yml` as a trusted publisher | Set the repository variable `PUBLISH_NPM` to `true` |
| PyPI | On pypi.org, under Publishing, add a pending publisher: project `taut-studio`, workflow `release.yml`, environment `pypi` | Set `PUBLISH_PYPI` to `true` |
| Homebrew | Create a public `homebrew-taut` repository and copy `taut.rb` from the release into its `Formula` folder. To automate it, add a deploy key with write access there and save the private half here as the secret `TAP_KEY` | Set `PUBLISH_HOMEBREW` to `true` |

## Signing

The apps are not signed by Apple or Microsoft, so both systems warn before the first start. To
remove the Mac warning you need an Apple Developer membership and its certificate; set `CSC_LINK`,
`CSC_KEY_PASSWORD` and the notarization secrets, and remove `identity` from `desktop/package.json`.
Windows needs a code-signing certificate in the same variables.
