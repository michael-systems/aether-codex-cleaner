# Offline verification only. No installer, account, network or chat operations.
$ErrorActionPreference='Stop'
$manifest=Join-Path $PSScriptRoot 'SHA256SUMS.txt'
foreach ($line in Get-Content -LiteralPath $manifest) {
    if ($line -cnotmatch '^([A-F0-9]{64})  ((?:scripts/|agents/)?[A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?)$') {throw 'Checksum format'}
    $expected=$Matches[1]
    $target=Join-Path $PSScriptRoot $Matches[2]
    if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $expected){throw "Checksum mismatch: $target"}
}
if ((Split-Path $PSScriptRoot -Leaf) -ne 'aether-codex-cleaner'){throw 'Skill directory mismatch'}
if (Test-Path -LiteralPath (Join-Path (Split-Path $PSScriptRoot) 'aether-archive-manager/SKILL.md')) {throw 'Conflicting previous installation'}
$folder=Join-Path $PSScriptRoot 'scripts'
. (Join-Path $folder 'Runtime.ps1')
Clear-AetherNodeEnvironment
$node=Find-AetherNode
Write-Output $node
& $node --version
if ($LASTEXITCODE -ne 0){ throw 'Runtime failed.' }
foreach ($file in @('desktop.js','metadata.cjs','confirmation-test.cjs','classification-test.cjs','cleaner.cjs','bridge.cjs','manager-test.cjs','bridge-test.cjs','test.cjs')){
    & $node --check (Join-Path $folder $file)
    if ($LASTEXITCODE -ne 0){throw 'Syntax check failed.'}
}
foreach ($test in @('confirmation-test.cjs','classification-test.cjs','test.cjs','bridge-test.cjs','manager-test.cjs')){
    & $node (Join-Path $folder $test)
    if ($LASTEXITCODE -ne 0){throw 'Offline tests failed.'}
}
