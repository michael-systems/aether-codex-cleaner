# Aether Codex Cleaner · Windows · 0.3.2 beta

Copy this folder to `%USERPROFILE%\.agents\skills\aether-codex-cleaner`. Open a new local Codex Desktop chat on Windows. Start with “Use Aether Codex Cleaner to show my archive.” The launcher requires PowerShell 7 and Node.js 18+ from Codex Desktop or Program Files. The optional RestoreTools.ps1 check verifies file hashes, syntax and offline tests. No packages are installed.

**Deletion is irreversible.** This independent tool uses an undocumented OpenAI interface. For server checks the included Node helper reads the existing Codex sign-in under CODEX_HOME or your profile’s .codex folder. It sends account credentials only to codex-cloud-backend.chatgpt.com. Do not paste or copy credentials into a prompt. Keep diagnostic information private.

Check the chat title, dates and ID in the separate window. Enter on a blank line cancels. Type YES and press Enter only to delete that chat. If the result is unclear, recheck the archive without repeating the deletion. There is no guarantee about backups or hidden relationships.

To uninstall, close the window and remove only this skill folder. Move your previous version outside skill discovery paths before updating. No background service is required.

[Guide and source](https://github.com/michael-systems/aether-codex-cleaner) · [По-русски](https://github.com/michael-systems/aether-codex-cleaner/blob/main/README.ru.md) · [License](LICENSE)
