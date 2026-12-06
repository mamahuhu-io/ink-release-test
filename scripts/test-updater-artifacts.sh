#!/usr/bin/env bash
set -euo pipefail

# Exercise the actual metadata-selection commands shipped in CircleCI.
test_root="$(mktemp -d)"
trap 'rm -rf "$test_root"' EXIT
selection="$test_root/selection.sh"
sed -n '/^            find_required() {/,/^            repo=/p' .circleci/config.yml |
  sed '$d;s/^            //' > "$selection"
test -s "$selection"

prepare_fixture() {
  artifact_root="$test_root/$1"
  mkdir -p "$artifact_root"/{updater-aarch64,updater-x86_64,linux-x86_64-bundles,windows-x86_64-bundles}
  for arch in aarch64 x86_64; do
    touch "$artifact_root/updater-$arch/Ink.app.tar.gz" "$artifact_root/updater-$arch/Ink.app.tar.gz.sig"
  done
  touch "$artifact_root/linux-x86_64-bundles/Ink.AppImage" "$artifact_root/linux-x86_64-bundles/Ink.AppImage.sig"
  touch "$artifact_root/windows-x86_64-bundles/Ink Setup-setup.exe" "$artifact_root/windows-x86_64-bundles/Ink Setup-setup.exe.sig"
  find "$artifact_root" -name '*.sig' -exec sh -c 'printf fixture-signature > "$1"' _ {} \;
}

select_artifacts() {
  bash -euo pipefail -c '
    artifact_root="$1"
    source "$2"
    printf "%s\n" "$linux_updater_file" "$windows_updater_file" "$windows_download_file"
  ' _ "$artifact_root" "$selection"
}

expect_rejection() {
  if select_artifacts > "$test_root/output" 2> "$test_root/error"; then
    echo "Unexpectedly accepted unsupported or unpaired artifacts: $1" >&2
    exit 1
  fi
  grep -q 'Missing required' "$test_root/error"
}

prepare_fixture native
select_artifacts > "$test_root/output"
grep -Fxq "$artifact_root/linux-x86_64-bundles/Ink.AppImage" "$test_root/output"
test "$(grep -Fxc "$artifact_root/windows-x86_64-bundles/Ink Setup-setup.exe" "$test_root/output")" = 2

prepare_fixture msi
rm "$artifact_root/windows-x86_64-bundles/Ink Setup-setup.exe"{,.sig}
touch "$artifact_root/windows-x86_64-bundles/Ink.msi"
printf fixture-signature > "$artifact_root/windows-x86_64-bundles/Ink.msi.sig"
select_artifacts > "$test_root/output"
test "$(grep -Fxc "$artifact_root/windows-x86_64-bundles/Ink.msi" "$test_root/output")" = 2

prepare_fixture legacy-windows
rm "$artifact_root/windows-x86_64-bundles/Ink Setup-setup.exe"{,.sig}
touch "$artifact_root/windows-x86_64-bundles/Ink.nsis.zip"{,.sig}
printf fixture-signature > "$artifact_root/windows-x86_64-bundles/Ink.nsis.zip.sig"
expect_rejection 'Tauri v1 ZIP'

prepare_fixture legacy-linux
rm "$artifact_root/linux-x86_64-bundles/Ink.AppImage"{,.sig}
touch "$artifact_root/linux-x86_64-bundles/Ink.AppImage.tar.gz"{,.sig}
printf fixture-signature > "$artifact_root/linux-x86_64-bundles/Ink.AppImage.tar.gz.sig"
expect_rejection 'Tauri v1 AppImage archive'

prepare_fixture deb-only
rm "$artifact_root/linux-x86_64-bundles/Ink.AppImage"{,.sig}
touch "$artifact_root/linux-x86_64-bundles/Ink.deb"
printf fixture-signature > "$artifact_root/linux-x86_64-bundles/Ink.deb.sig"
select_artifacts > "$test_root/output"
grep -Fxq "$artifact_root/linux-x86_64-bundles/Ink.deb" "$test_root/output"

for platform in updater-aarch64 updater-x86_64 linux-x86_64-bundles windows-x86_64-bundles; do
  prepare_fixture "orphan-$platform"
  find "$artifact_root/$platform" -type f ! -name '*.sig' -delete
  expect_rejection "orphan signature for $platform"
  prepare_fixture "empty-$platform"
  find "$artifact_root/$platform" -name '*.sig' -exec truncate -s 0 {} \;
  expect_rejection "empty signature for $platform"
  prepare_fixture "unsigned-$platform"
  find "$artifact_root/$platform" -name '*.sig' -delete
  expect_rejection "missing signature for $platform"
done

echo 'Updater artifact selection: 17 scenarios passed'
