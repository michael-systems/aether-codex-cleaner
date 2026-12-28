# Aether Codex Cleaner

**Delete one archived Codex Cloud chat from Codex Desktop on Windows.** Find the chat by name or by its number in the list, review it in a separate window, then confirm. No manual chat IDs.

[Download for Windows · 0.3.2 beta](https://github.com/michael-systems/aether-codex-cleaner/raw/refs/heads/main/dist/Aether-Codex-Cleaner-0.3.2-windows.zip) · [SHA-256](dist/SHA256SUMS.txt) · [Four screenshots](docs/demo.md) · [По-русски](README.ru.md)

If an archived cloud chat only offers **Unarchive**, this skill gives you a way to remove it individually. It works on eligible chats you created outside a project. Other ChatGPT conversations and local sessions are outside its scope.

> [!WARNING]
> **Deletion is irreversible.** This independent tool uses an undocumented OpenAI endpoint and your local Codex sign-in. The endpoint may change or stop working. Read [what the tool can access](SECURITY.md) before installing. Prefer a built-in Delete action when one is available.

## See it in use

The archive contained two chats. The owner selected the second, confirmed in a separate window, then checked that **Set up Servers** remained.

| Before · two chats | After · one chat |
|:--|:--|
| [![Two archived chats with only Unarchive buttons](docs/screenshots/01-before.webp)](docs/screenshots/01-before.webp) | [![Only Set up Servers remains in the archive](docs/screenshots/04-after.webp)](docs/screenshots/04-after.webp) |

[See the exact prompts and result →](docs/demo.md)

## Install

You need **Codex Desktop for Windows** with a local conversation that supports the built-in cloud archive list, PowerShell 7, and Node.js 18 or later. The launcher looks for Node in the Codex runtime or the standard Program Files location. A file-based Codex sign-in is required for server checks. No npm packages or background service are installed.

1. Download the [Windows ZIP](https://github.com/michael-systems/aether-codex-cleaner/raw/refs/heads/main/dist/Aether-Codex-Cleaner-0.3.2-windows.zip). Check its [SHA-256](dist/SHA256SUMS.txt) with PowerShell's `Get-FileHash` if desired.
2. Extract it. Copy the single **aether-codex-cleaner** folder into `%USERPROFILE%\.agents\skills\`. Create the parent folders if necessary. The final path should end in `skills\aether-codex-cleaner\SKILL.md`.
3. Open a new **local** conversation in Codex Desktop. Try the read-only prompt below. If the skill is missing, check the path, then restart Codex Desktop.

You can also copy the [skill directory](aether-codex-cleaner) from a checkout. The ZIP contains the same files. Review [the instructions](aether-codex-cleaner/SKILL.md) and [the code](aether-codex-cleaner/scripts) before granting access.

## Try a read-only request first

> Use Aether Codex Cleaner to show my archive.

Mention the skill by name. A generic request such as “Show my archive” may select a different tool. If the response mixes local and cloud records, ask explicitly for `$aether-codex-cleaner` and get a fresh list before selecting a number.

| What you want | Example prompt |
|---|---|
| Search titles | Use Aether Codex Cleaner to find archived chats about servers. |
| Choose from the last Cleaner list | Delete the second archived chat using Aether Codex Cleaner. |
| Choose by exact title | Use Aether Codex Cleaner to delete the archived chat named “Example”. |
| Check the last selection | Use Aether Codex Cleaner to check whether that chat is still archived. |

**Check the title, dates and ID in the confirmation window.** Press Enter with nothing typed to cancel. Only if you want to delete the displayed chat, type `YES` and press Enter. An operating system prompt to open the window does not confirm deletion.

Cleaner checks the selected record again before sending a single deletion request. A successful result requires a server acknowledgement, a failed lookup of the same ID with HTTP 404, and a refreshed archive without that ID. If the result is unclear, check the archive before doing anything else. There is no automatic retry or undo. These checks cannot establish when server backups expire.

## Limits and troubleshooting

- **No bulk or unattended deletion.** Active, project, linked, internal and unverified records are excluded or blocked when detected. The server may omit relationships. Cancel if a chat has a related conversation you need to keep.
- **Changed list or duplicate titles.** Select from a fresh numbered list in the same conversation. A stale selection can be rejected. Never rely on a number from another tool.
- **Incomplete results or access denied.** Check your Codex sign-in and whether the desktop tools are available. Do not paste credentials into a prompt or issue.
- **Unexpected records.** “Use Aether Codex Cleaner to diagnose my archive” is read-only and clears the previous selection. Keep the diagnostic output private.

To update, move the previous folder outside all skill directories, install the new folder and check it in a fresh conversation. To uninstall, close Cleaner and remove only its skill folder. Uninstalling cannot restore a deleted chat.

[Testing](CONTRIBUTING.md) · [Change history](CHANGELOG.md) · [Security and privacy](SECURITY.md) · [MIT license](LICENSE)

Built by [Michael Systems](https://github.com/michael-systems) · [mickpro.net](https://mickpro.net). Independent community software. No affiliation with or endorsement by OpenAI.

Thanks to the participants in [openai/codex #46182](https://github.com/openai/codex/issues/46182) and [AzazelSensei](https://gist.github.com/AzazelSensei/eeb710bb59ca010880f84a2644a4a621) for documenting the archive behavior and workaround.
