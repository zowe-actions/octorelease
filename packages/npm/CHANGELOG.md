# Changelog

## `1.6.1`

- Fixed `bundleDependencies` missing from the tarball in pnpm workspaces by packing with `pnpm pack` when `pnpm-lock.yaml` exists in the release root.

## `1.6.0`

- Added check for platform-specific native addons before publishing.

## `1.0.2`

* Fixed `npm version` being run when version is already deployed

## `1.0.0`

* Move project .npmrc out of the way for publish
* Manually add tag after npm package is published
* Fix npm pack failing to return tgz filename
* Add `pruneShrinkwrap` option to prune dev and extraneous dependencies from npm-shrinkwrap.json
* Skip npm version in workspaces to avoid conflicts with lerna plugin

## `0.1.0`

* Fixed init stage logging in to npm when `npmPublish` is false
* Licensed project under Apache-2.0

## `0.0.1`

* Initial release to public NPM
