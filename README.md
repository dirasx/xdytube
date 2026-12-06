# xdytube

<img src="assets/macos-logo.png" alt="xdytube icon" width="96">

A personal, just-for-fun fork of [Stream Tube Desktop](https://github.com/Avaneesh-Inamdar/Stream-Tube-Desktop) by Avaneesh Inamdar.

## macOS on Apple Silicon

Download the DMG from [GitHub Releases](https://github.com/dirasx/xdytube/releases), open it, and drag `xdytube.app` to Applications. Install libmpv with `brew install mpv`. The build is ad hoc signed. If macOS blocks the first launch, use Privacy & Security to open it.

This fork includes a chronological subscription grid, an account Watch Later shortcut, a separate video fullscreen mode, an optional automatic miniplayer, and corrected 4:3 thumbnails. The current source lets you choose an installed browser, including Chrome or Yandex Browser, when connecting YouTube watch history. The sign-in flow uses a separate temporary browser profile.

Starting with R0.1, xdytube uses its own profile and migrates local settings and playback history on first start. It stores new YouTube sign-ins in macOS Keychain. Reconnect both YouTube sign-ins after updating from the alpha.

## Open YouTube links in xdytube

Under **Settings → General → Open YouTube links in xdytube**, check which browser macOS uses and click **Copy script**. In Safari, get [Userscripts](https://apps.apple.com/app/userscripts/id1463298887), enable it in Safari's Extensions settings, then paste the copied script into its editor and save. Open a YouTube video and turn **Auto-open** on if you want automatic handoff. With other userscript managers, import the [script](userscript/stream-tube.user.js) and use **Always open videos in xdytube** from the userscript menu when available.

Shared timestamps and playlists carry over. If your browser blocks an automatic handoff, click **Open in xdytube** on the video page.

## Source and license

Build on Apple Silicon with `bash packaging/macos/build-app.sh`. Upstream source and attribution are preserved under the [MIT License](LICENSE).

## For developers

[Building and contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)
