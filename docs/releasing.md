# Releasing

1. In a pull request, change `version` in `package.json` (run `npm install` to update the lock
   file) add a section to `CHANGELOG.md`, and
   change the version in the README's install links. Merge it.
2. Tag it:

   ```bash
   git tag v<version> && git push origin v<version>
   ```

3. Put `taut.rb` from the release in `Formula/` through a pull request. This is what switches people
   to the new version: `brew upgrade` and `install.sh` both read the version there.

The release workflow builds the npm and Python packages. It runs the one-line installer on Linux
and macOS, and clicks through every screen, before anything is released. A version with a dash, such as
`-beta.2`, is marked as a pre-release.

Versions follow semver: `0.1.0-beta.1`, `0.1.0-beta.2`, `0.1.0`, `0.1.1`, `0.2.0`. Before 1.0, a new
middle number may break things. PyPI writes the same version as `0.1.0b1`.

## Switch on the registries

Each needs the owner once. After that, no passwords or tokens are stored for npm and PyPI.

| Registry | Once | Then |
| --- | --- | --- |
| npm | Run `npm login`, then `npm publish taut-studio-<version>.tgz --tag beta --access public` with the file from the release. On npmjs.com, open the package's settings and add this repository's `release.yml` as a trusted publisher | Set the repository variable `PUBLISH_NPM` to `true` |
| PyPI | On pypi.org, under Publishing, add a pending publisher: project `taut-studio`, workflow `release.yml`, environment `pypi` | Set `PUBLISH_PYPI` to `true` |
