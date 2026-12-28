# Security and privacy

Aether Codex Cleaner is an independent Windows skill. It uses an undocumented service. Treat the beta as software with access to your signed-in account. Review the code and use it only on your own account where permitted.

## What runs

- The [skill](aether-codex-cleaner/SKILL.md) checks the SHA-256 of the local [desktop helper](aether-codex-cleaner/scripts/desktop.js) before loading it. Codex lists archived cloud records. The helper uses titles, identifiers, dates, status and relationship fields. A list response can include summaries. The helper discards them and does not request a transcript.
- Some records require an extra metadata check even during listing. The [Node helper](aether-codex-cleaner/scripts/cleaner.cjs) reads the existing access token and account ID from the sign-in file under `CODEX_HOME` or the user’s default `.codex` directory. The helper sends them over TLS to `codex-cloud-backend.chatgpt.com`. No token is needed in a prompt. If your sign-in is unavailable, stop. Do not move or export credentials for Cleaner.
- Titles and identifiers can appear in the Codex conversation. Process arguments may contain a chat ID, timestamps and a title hash. The interactive window shows the full title and ID. Redact these before sharing a screen recording. Cleaner adds no analytics or operation log. Codex and operating system history may persist.
- A user must review and confirm each chat in a separate interactive window. The tool rechecks metadata before sending a single deletion request. The final check and the server action are separate operations. Avoid concurrent changes. Server metadata can be incomplete.
- Access failures stop the supported workflow. Never disable platform protections or automatic approval safeguards to run this skill. A checksum detects a mismatch with a known file. It does not authenticate the publisher.

## Reporting a problem

For a security-sensitive issue, use GitHub’s private **Report a vulnerability** option if it is enabled. If unavailable, open an issue requesting a private contact channel without disclosing the vulnerability. Never include account files, credentials, private titles, real chat IDs, screenshots of personal records or raw server responses. For ordinary bugs, include the version, operating system and a minimal example with invented data.
