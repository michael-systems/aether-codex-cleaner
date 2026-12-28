function Find-AetherNode {
    $roots = @($env:LOCALAPPDATA,(Join-Path $env:USERPROFILE 'AppData\Local')) | Select-Object -Unique
    $candidates = @(foreach ($base in $roots) {
        $folder = Join-Path $base 'OpenAI\Codex\runtimes\cua_node'
        Get-ChildItem -LiteralPath $folder -Directory -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -match '^[a-f0-9]{16,64}$' -and !($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } |
            Sort-Object LastWriteTime -Descending |
            ForEach-Object { Join-Path $_.FullName 'bin\node.exe' }
    })
    $candidates += Join-Path $env:ProgramFiles 'nodejs\node.exe'
    foreach ($path in $candidates) {
        $item = Get-Item -LiteralPath $path -ErrorAction SilentlyContinue
        if ($item -and !$item.PSIsContainer -and !($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -and
            $item.VersionInfo.FileMajorPart -ge 18) { return $item.FullName }
    }
    throw 'No supported Codex Node.js runtime.'
}
function Clear-AetherNodeEnvironment {
    foreach ($name in @('NODE_OPTIONS','NODE_DEBUG','NODE_DEBUG_NATIVE','NODE_PATH','NODE_V8_COVERAGE','NODE_COMPILE_CACHE','NODE_REDIRECT_WARNINGS','NODE_EXTRA_CA_CERTS','NODE_TLS_REJECT_UNAUTHORIZED','SSLKEYLOGFILE','OPENSSL_CONF','SSL_CERT_FILE','SSL_CERT_DIR','NODE_USE_ENV_PROXY','NODE_USE_SYSTEM_CA','NODE_USE_OPENSSL_CA','NODE_REPL_EXTERNAL_MODULE','NODE_CHANNEL_FD')) {
        [Environment]::SetEnvironmentVariable($name,[System.Management.Automation.Language.NullString]::Value,'Process')
    }
}
