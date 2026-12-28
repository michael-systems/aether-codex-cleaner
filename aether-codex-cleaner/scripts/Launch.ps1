# Run only as a child of Codex. No input redirection or automatic confirmation.
$ErrorActionPreference='Stop'
$state='blocked'
try {
    . (Join-Path $PSScriptRoot 'Runtime.ps1')
    $values=@($args | ForEach-Object { [string]$_ })
    if ($values.Count -ne 5 -or ($values -join ' ') -cnotmatch '\A[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12} [1-9]\d{0,10} [1-9]\d{0,10} [a-f0-9]{64} \d{10}\z') { throw 'Selection' }
    Clear-AetherNodeEnvironment
    $node=Find-AetherNode
    $state='unknown'
    $proc=Start-Process -FilePath $node -ArgumentList (@('cleaner.cjs')+$values) -WorkingDirectory $PSScriptRoot -WindowStyle Normal -PassThru -Wait
    $state=switch ($proc.ExitCode) {
        0 {'verified'}
        10 {'cancel'}
        11 {'blocked'}
        default {'unknown'}
    }
} catch {}
Write-Output ("AETHER:"+$state)
