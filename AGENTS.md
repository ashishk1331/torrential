## Rules

Write code only. Commit to local branches only. Never push, open pull requests, merge or start CI. Never change `vendor/btorrent` or touch `nexxeln/torrential` / `nexxeln/btorrent`. Never commit secrets.

Every engine change for Android is off unless its environment variable is set. Desktop, server and CLI builds must behave as before. Never run a full engine build locally; CI builds the Android engine.

## Toolchain

The version workspace.blood pins installs through `.github/actions/toolchain/action.yml`: Blood 0.0.19, clang-20/lld-20, and `blood pkg fetch`. The Android target additionally needs NDK 27.2.12479018 and `ANDROID_NDK_HOME`.
