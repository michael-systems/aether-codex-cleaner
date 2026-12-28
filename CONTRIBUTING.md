# Testing and contributing

Use synthetic chat records and mocked responses. Never send a live deletion request as a test. Keep the confirmation window, one-record selection and independent verification intact.

From the repository root in PowerShell 7 on Windows, review and run:

```powershell
./aether-codex-cleaner/RestoreTools.ps1
```

This checks the included manifest, the installation folder name, Node syntax and the offline suites. It does not install software. For a source checkout with Node.js 18+ on any supported operating system, run the individual suites:

```sh
cd aether-codex-cleaner/scripts
node test.cjs
node bridge-test.cjs
node manager-test.cjs
node classification-test.cjs
node confirmation-test.cjs
```

The fixtures cover duplicates, stale or mixed lists, hidden records, cancellation, failure responses and confirmation in both languages. The desktop host and the Windows terminal still require a separate compatibility check. Use a read-only list or cancel at the confirmation prompt.

When changing desktop.js, update its SHA-256 in SKILL.md. Rebuild the package and manifests with `python tools/package.py` from the repository root. Packaging requires Python 3.9+ only for maintainers. Review the resulting diff. Keep all machine-specific files, sign-in data and real records out of commits.
