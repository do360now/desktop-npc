# Code signing (parked)

The installers on GitHub Releases are not signed: Windows SmartScreen warns on first
run, and macOS makes you right-click > Open. Signing is parked until cmc decides to pay
for the accounts. This is what it would take; nothing here is set up yet.

## Windows

- **A code-signing certificate** from a certificate authority (an OV or EV certificate;
  an EV certificate, or Azure Trusted Signing, builds SmartScreen trust fastest). Prices
  vary by provider and change; check before buying.
- **Environment variables:** `CSC_LINK` (the path to the `.pfx` file) and
  `CSC_KEY_PASSWORD` (its password), never committed. Certificates kept on a hardware token or in a cloud
  HSM need electron-builder's `win.signtoolOptions` or `azureSignOptions` instead.
- **Switch to flip:** in `package.json`, `build.win.signAndEditExecutable` from `false`
  to `true` (or remove it).
- **Build:** set both variables in the shell that runs `npm run dist`. Releases are
  built locally.

## macOS

- **An Apple Developer Program membership** (paid, yearly) and a **Developer ID
  Application** certificate made with it.
- **Environment variables:** `CSC_LINK` and `CSC_KEY_PASSWORD` for that certificate
  (exported as `.p12`), plus `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` (made at
  appleid.apple.com) and `APPLE_TEAM_ID` for notarisation.
- **Switches to flip:** in `package.json` under `build.mac`, add `"hardenedRuntime": true`
  and `"notarize": true`, and entitlements that allow the microphone and camera
  (`com.apple.security.device.audio-input`, `com.apple.security.device.camera`).
- **Build:** set the five variables in the shell that runs `npm run dist:mac`, without
  `CSC_IDENTITY_AUTO_DISCOVERY=false`.

## After signing

Remove the "not code-signed" warnings from `README.md` and from the release notes in
`docs/release-notes/`.
