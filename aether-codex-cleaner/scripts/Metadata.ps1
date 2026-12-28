$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'Runtime.ps1')
Clear-AetherNodeEnvironment
$node=Find-AetherNode
if ($args.Count -lt 1 -or $args.Count -gt 16) { throw 'Batch size' }
foreach ($id in $args) {
    if ($id -cnotmatch '\A[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\z') { throw 'Invalid ID' }
}
& $node (Join-Path $PSScriptRoot 'metadata.cjs') @args
if ($LASTEXITCODE -ne 0) {throw 'Metadata unavailable'}
