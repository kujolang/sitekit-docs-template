#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$REPO_ROOT"
if [[ "$(git rev-parse --show-toplevel)" != "$REPO_ROOT" ]]; then
	printf 'Packaging requires the template Git checkout.\n' >&2
	exit 1
fi
COMMIT="$(git rev-parse --verify HEAD)"
VERSION="$(git show "$COMMIT:VERSION")"
if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
	printf 'Expected an exact version in the committed VERSION file.\n' >&2
	exit 1
fi
PACKAGE_NAME="sitekit-docs-template-v$VERSION"
DIST_DIR="$REPO_ROOT/dist"
ARCHIVE="$DIST_DIR/$PACKAGE_NAME.tar.gz"

if [[ -L "$DIST_DIR" || -d "$ARCHIVE" ]]; then
	printf 'Invalid template archive destination.\n' >&2
	exit 1
fi
mkdir -p "$DIST_DIR"
STAGED="$(mktemp "$DIST_DIR/.template-archive.XXXXXX")"
trap 'rm -f "$STAGED"' EXIT
git -c tar.umask=0022 archive --format=tar "$COMMIT" | gzip -n -9 > "$STAGED"
chmod 644 "$STAGED"
mv -f "$STAGED" "$ARCHIVE"

printf 'Template package: %s\n' "$ARCHIVE"
