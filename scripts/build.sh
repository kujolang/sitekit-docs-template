#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
KUJO_BIN="${KUJO_BIN:-kujo}"
SITE_URL="${SITE_URL:-}"

cd "$REPO_ROOT"

build_args=("$@")

if [[ -n "$SITE_URL" ]]; then
	build_args+=(--site-url "$SITE_URL")
fi

fail() {
	printf 'ERROR: %s\n' "$1" >&2
	exit 1
}

if ! plan=$("$KUJO_BIN" run ./build.kujo -- "${build_args[@]}" --template-plan); then
	printf '%s\n' "$plan" >&2
	exit 1
fi
mode= output= content= templates= assets= blog_slug= posts_at_root= phase=
while IFS= read -r line; do
	case "$line" in
		template-mode:*) mode="${line#*:}" ;;
		template-output:*) output="${line#*:}" ;;
		template-content:*) content="${line#*:}" ;;
		template-templates:*) templates="${line#*:}" ;;
		template-assets:*) assets="${line#*:}" ;;
		template-blog_slug:*) blog_slug="${line#*:}" ;;
		template-posts_at_root:*) posts_at_root="${line#*:}" ;;
		template-phase:*) phase="${line#*:}" ;;
	esac
done <<< "$plan"
if [[ "$mode" == passthrough ]]; then
	exec "$KUJO_BIN" run ./build.kujo -- "${build_args[@]}"
fi
[[ "$mode" == build && -n "$output" && -n "$content" ]] || fail 'Missing template build settings.'

output_leaf="$(basename -- "$output")"
[[ "$output_leaf" != / && "$output_leaf" != . && "$output_leaf" != .. ]] || fail 'Choose a dedicated output directory.'
output_parent="$(dirname -- "$output")"
mkdir -p -- "$output_parent"
output="$(cd -- "$output_parent" && pwd -P)/$output_leaf"
[[ "$REPO_ROOT/" != "$output/"* ]] || fail 'Output cannot replace the template or one of its parents.'
for source in "$content" "$templates" "$assets" .git; do
	if [[ -d "$source" ]]; then
		source="$(cd -- "$source" && pwd -P)"
		[[ "$source/" != "$output/"* && "$output/" != "$source/"* ]] || fail 'Output cannot overlap template source files.'
	fi
done
[[ ! -L "$output" && ( ! -e "$output" || -d "$output" ) ]] || fail 'Output must be a real directory.'
if [[ "$phase" != full ]]; then
	exec "$KUJO_BIN" run ./build.kujo -- "${build_args[@]}" --output "$output"
fi

check_destination() {
	[[ ! -L "$output" && ( ! -e "$output" || -d "$output" ) ]] || fail 'Output must be a real directory.'
	if [[ -d "$output" ]] && [[ -n "$(find "$output" -mindepth 1 -maxdepth 1 -print -quit)" ]]; then
		[[ -f "$output/404.html" && -f "$output/assets/js/docs-search-index.json" ]] ||
			fail "Refusing to replace a nonempty directory that is not template output: $output"
	fi
}
check_destination
staging="$(mktemp -d "$(dirname -- "$output")/.sitekit-docs.XXXXXX")"
publish_lock="$output.sitekit-build-lock"
locked=false
cleanup() {
	if [[ -d "$staging/previous" && ! -e "$output" ]]; then
		mv -- "$staging/previous" "$output" || return
	fi
	rm -rf -- "$staging"
	if "$locked"; then rmdir -- "$publish_lock"; fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
"$KUJO_BIN" run ./build.kujo -- "${build_args[@]}" --output "$staging/site"
"$KUJO_BIN" run scripts/docs_search_index.kujo -- --content "$content" \
	--output "$staging/site/assets/js/docs-search-index.json" --published "$staging/site" \
	--blog-slug "$blog_slug" --posts-at-root "$posts_at_root"
bash scripts/validate-generated-output.sh "$staging/site"

mkdir -- "$publish_lock" || fail "Another build is publishing $output. Retry after it finishes."
locked=true
check_destination
if [[ -d "$output" ]]; then
	mv -- "$output" "$staging/previous"
fi
mv -- "$staging/site" "$output"
printf 'Published template output: %s\n' "$output"

