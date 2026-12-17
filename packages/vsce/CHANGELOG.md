# Changelog

## Recent Changes

- Use locally installed `vsce` and `ovsx` binaries even when `node_modules/.bin` is missing from `PATH`.
- Download `@vscode/vsce` if the `vsce` binary is unavailable rather than the deprecated `vsce` package.

## `1.5.4`

* Fixed `pnpm dlx` overriding local package versions when running dev deps

## `1.4.16`

* Run commands for publishing VSCEs with `pnpm dlx` to download dependencies if needed

## `1.0.0`

* First stable release

## `0.1.0`

* Initial release
