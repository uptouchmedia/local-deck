# Security

LocalDeck runs approved projects with your account permissions. The Electron sandbox isolates the UI. It does not sandbox project scripts. Review the directory, package scripts and full startup command before approval, especially after changing branches or updating dependencies.

- The child environment contains basic user, locale and tool settings, an executable search path, port and working directory. Per-project opt-ins store variable names only. Reserve secrets for trusted projects. A child can still access files readable by the account.
- Commands are stored as plain text. LocalDeck omits the command from its own log messages and hides custom commands in the overview. The editor and approval sheet show the full command. Project output may include secrets. Review logs before sharing them.
- Only select trusted fallback executable directories. The login shell can execute your normal shell initialization files.
- A process can exit between inspection and signaling. Verify the name, directory, PID and port in the external-stop confirmation. Watchers may recreate a stopped process.

To report a problem, use GitHub private vulnerability reporting if enabled, or contact a maintainer privately. Include the app version, macOS version and a minimal sanitized example. Omit real credentials, private project paths and database files.
