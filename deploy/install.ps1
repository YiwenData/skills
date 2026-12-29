#Requires -Version 5.1
# DataAgent: a new loopback-only installation on Windows. Never upgrade or reset.
[CmdletBinding()]
param(
    [string]$Dir = '.\yiwen-dataagent',
    [ValidateSet('auto','hub','oss')][string]$Source = 'auto',
    [switch]$WslUnavailable,
    [switch]$Json
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$project = 'yiwen-quickstart'
$oss = 'https://cri-ibdb5pbv650vc2yk-registry.oss-cn-shanghai.aliyuncs.com/docker/dataagent'
$hubUrl = 'https://raw.githubusercontent.com/YiwenData/skills/main/deploy/compose.yaml'

function Write-ProgressLine([string]$Message) {
    if ($Json) { [Console]::Error.WriteLine($Message) } else { Write-Host $Message }
}

function Find-Desktop {
    foreach ($root in @("$env:LOCALAPPDATA\Programs\DockerDesktop", "$env:ProgramFiles\Docker\Docker")) {
        $exe = Join-Path $root 'Docker Desktop.exe'
        if (Test-Path -LiteralPath $exe -PathType Leaf) { return $exe }
    }
}

function Find-CLI($Desktop) {
    if ($Desktop) {
        $bin = Join-Path (Split-Path $Desktop) 'resources\bin'
        if (Test-Path -LiteralPath (Join-Path $bin 'docker.exe')) {
            if (($env:PATH -split ';') -notcontains $bin) { $env:PATH = "$bin;$env:PATH" }
        }
    }
    return (Get-Command docker.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
}

function Invoke-Docker([string[]]$Command, [switch]$Try) {
    # Windows PowerShell maps native stderr to ErrorRecord even for progress output.
    $ErrorActionPreference = 'Continue'
    $lines = & $script:docker @Command 2>&1
    $code = $LASTEXITCODE
    if (!$code) { $lines = $lines | Where-Object { $_ -isnot [Management.Automation.ErrorRecord] } }
    $text = ($lines -join "`n").Trim()
    if ($Try) { return @{ Code = $code; Text = $text } }
    if ($code -ne 0) { throw "Docker $($Command[0]) failed ($code): $text" }
    return $text
}

function Get-InstallOptions($Arch, $Features, $NoWsl, $Version) {
    $canVmm = $Arch -eq 'amd64' -and $Version -ge [version]'4.97'
    $platform = $Features -contains 'VirtualMachinePlatform'
    if ($canVmm -and $platform -and $Features -contains 'HypervisorPlatform') {
        return @('install','--user','--backend=docker-vmm')
    }
    if ($NoWsl -and $canVmm -and !$Features) { return @('install','--user','--backend=docker-vmm') }
    if (!$NoWsl -and ($platform -or !$Features)) {
        return @('install','--user','--backend=wsl-2')
    }
    if ($Arch -eq 'amd64' -and $Features -contains 'Microsoft-Hyper-V-All' -and $Features -contains 'Containers') {
        return @('install','--backend=hyper-v')
    }
    if ($NoWsl -and !$canVmm) {
        throw 'No supported non-WSL backend found. Ask IT for an approved Linux container runtime.'
    }
    # Unknown or missing Windows features: let the official UI request any approvals.
    if ($NoWsl) { return @('install','--backend=docker-vmm') }
    return @('install')
}

function Install-Desktop {
    if ((Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').InstallationType -ne 'Client') {
        throw 'Docker Desktop requires a Windows client OS. Use a supported Linux container host for Windows Server.'
    }
    $arch = $env:PROCESSOR_ARCHITEW6432
    if (!$arch) { $arch = $env:PROCESSOR_ARCHITECTURE }
    if ($arch -notin 'AMD64','ARM64') { throw "Unsupported Windows architecture: $arch." }
    $arch = $arch.ToLowerInvariant()
    $features = @()
    try {
        $features = @(Get-CimInstance Win32_OptionalFeature -Filter 'InstallState = 1' -ErrorAction Stop |
            Select-Object -ExpandProperty Name)
    } catch { Write-ProgressLine 'DataAgent: Windows feature inventory unavailable; using Docker setup.' }
    $temp = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()))
    $exe = Join-Path $temp.FullName 'Docker Desktop Installer.exe'
    try {
        Write-ProgressLine 'DataAgent: downloading the official Docker Desktop installer...'
        & curl.exe -q -fsSL --proto '=https' --retry 3 --connect-timeout 20 --max-time 1800 -o $exe "https://desktop.docker.com/win/main/$arch/Docker%20Desktop%20Installer.exe"
        if ($LASTEXITCODE) { throw "Docker Desktop download failed (curl $LASTEXITCODE). Check desktop.docker.com connectivity." }
        $sig = Get-AuthenticodeSignature -LiteralPath $exe
        if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.GetNameInfo('SimpleName',$false) -notmatch '^Docker,? Inc\.?$') {
            throw 'Docker Desktop publisher verification failed. Do not run the installer.'
        }
        $v = [Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
        $options = Get-InstallOptions $arch $features $WslUnavailable ([version]"$($v.ProductMajorPart).$($v.ProductMinorPart)")
        Write-ProgressLine 'DataAgent: complete any Docker setup or Windows approval prompts. If asked to restart, rerun this command afterwards.'
        $launch = @{ FilePath=$exe; ArgumentList=$options; Wait=$true; PassThru=$true }
        if ($options -notcontains '--user') {
            Write-ProgressLine 'DataAgent: the available Docker setup requires administrator approval. Only approve the signed Docker installer if authorized.'
            $launch.Verb = 'RunAs'
        }
        $setup = Start-Process @launch
        if ($setup.ExitCode -in 1641,3010) { throw 'Windows restart required. Restart when ready, then rerun the same command.' }
        if ($setup.ExitCode) { throw "Docker Desktop setup exited with code $($setup.ExitCode). Check the installer message and retry." }
    } finally { Remove-Item -LiteralPath $temp.FullName -Recurse -Force }
}

function Get-Engine {
    if (!$script:docker) { return }
    $endpoint = Invoke-Docker @('context','inspect','--format','{{.Endpoints.docker.Host}}')
    if ($endpoint -notmatch '^npipe:/+\./pipe/') { throw 'Select a local Docker Desktop context before installing.' }
    $info = Invoke-Docker @('info','--format','{{.OSType}}/{{.Architecture}}') -Try
    if ($info.Code) { return }
    switch -Regex ($info.Text) {
        '^linux/(amd64|x86_64)$' { return 'amd64' }
        '^linux/(arm64|aarch64)$' { return 'arm64' }
        default { throw 'DataAgent requires Linux containers. Select Linux containers in Docker Desktop, then retry.' }
    }
}

function Start-Engine {
    $desktop = Find-Desktop
    $script:docker = Find-CLI $desktop
    $engine = Get-Engine
    if ($engine) { return $engine }
    if (!$desktop) {
        if (Get-Command podman.exe,rdctl.exe -CommandType Application -ErrorAction SilentlyContinue) {
            throw 'Another runtime was detected. Confirm the intended local Docker environment with IT.'
        }
        Install-Desktop
        $desktop = Find-Desktop
        $script:docker = Find-CLI $desktop
    }
    if (!$desktop -or !$script:docker) { throw 'Finish Docker Desktop setup and reopen PowerShell, then retry.' }
    if (!(Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)) {
        Start-Process -FilePath $desktop
    }
    Write-ProgressLine 'DataAgent: waiting for Docker. Complete first-launch prompts in Docker Desktop.'
    for ($i=0; $i -lt 90; $i++) {
        $engine = Get-Engine
        if ($engine) { return $engine }
        Start-Sleep -Seconds 2
    }
    throw 'Docker is not ready. Check Docker Desktop for a pending prompt, required Windows features or a restart, then rerun this command.'
}

function Assert-NewProject {
    $containers = Invoke-Docker @('ps','-aq','--filter',"label=com.docker.compose.project=$project")
    $volumes = Invoke-Docker @('volume','ls','-q','--filter',"name=^${project}_")
    if ($containers -or $volumes) { throw 'Existing DataAgent project or volumes found. Use the original installation directory. Do not reinitialize.' }
    if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 13000) {
        throw 'Port 13000 is in use. Check the existing service before retrying.'
    }
}

function Assert-Archive($Path, $Item) {
    if ((Get-Item -LiteralPath $Path).Length -ne $Item.bytes) { throw "Incomplete archive: $Path" }
    $manifest = & tar.exe -xOf $Path manifest.json
    if ($LASTEXITCODE) { throw "Cannot read image manifest: $Path" }
    $entries = ConvertFrom-Json -InputObject ($manifest -join "`n")
    if (@($entries).Count -ne 1 -or @($entries[0].RepoTags).Count -ne 1 -or $entries[0].RepoTags[0] -cne $Item.image) {
        throw "Image tag mismatch: $Path. Retry to refresh latest."
    }
}

function Test-Image($Item) {
    $result = Invoke-Docker @('image','inspect','--format','{{.Id}}',$Item.image) -Try
    if (!$result.Code) { return $true }
    if ($result.Text -match 'no such (image|object)') { return $false }
    throw "Cannot inspect $($Item.image): $($result.Text)"
}

function Start-Transfer([string[]]$Options) {
    # Arguments contain only fixed flags, official HTTPS URLs and bare archive names.
    # Pass the (possibly non-ASCII) working directory outside the command line.
    $start = New-Object Diagnostics.ProcessStartInfo
    $start.FileName = $curl
    $start.WorkingDirectory = $work
    $start.Arguments = $Options -join ' '
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    return [Diagnostics.Process]::Start($start)
}

function Receive-Images($Items) {
    $jobs = @()
    try {
        foreach ($item in $Items) {
            $path = Join-Path $work $item.file
            # Never resume a different release into the same latest filename.
            $stamp = "$path.tag"
            if (!(Test-Path -LiteralPath $stamp) -or [IO.File]::ReadAllText($stamp) -cne $item.image) {
                if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
                [IO.File]::WriteAllText($stamp, $item.image)
            }
            $size = 0
            if (Test-Path -LiteralPath $path) { $size = (Get-Item -LiteralPath $path).Length }
            if ($size -eq $item.bytes) { continue }
            $options = @('-q','-fsSL','--proto','=https','--connect-timeout','15','--retry','5','--retry-delay','2','--max-time','1800','-H','Cache-Control:no-cache','-o',$item.file,"$oss/$($item.file)")
            $resume = $size -gt 0 -and $size -lt $item.bytes
            $transfer = $options
            if ($resume) { $transfer += @('-C','-') }
            Write-ProgressLine "DataAgent: downloading $($item.file)..."
            $proc = Start-Transfer $transfer
            $jobs += @{ Process=$proc; Resume=$resume; Options=$options; Name=$item.file }
        }
        foreach ($job in $jobs) {
            while (!$job.Process.WaitForExit(500)) {}
            if ($job.Resume -and $job.Process.ExitCode -eq 33) {
                $job.Process = Start-Transfer $job.Options
                while (!$job.Process.WaitForExit(500)) {}
            }
            if ($job.Process.ExitCode) { throw "Download failed: $($job.Name) (curl $($job.Process.ExitCode)). Rerun from the same directory to resume." }
        }
    } finally {
        foreach ($job in $jobs) {
            if (!$job.Process.HasExited) { $job.Process.Kill(); $job.Process.WaitForExit() }
            $job.Process.Dispose()
        }
    }
}

function Get-Compose($Url, [switch]$AllowFallback) {
    & $curl -q -fsSL --proto '=https' --retry 1 --connect-timeout 10 --max-time 90 -H 'Cache-Control: no-cache' -o $tmp $Url
    if ($LASTEXITCODE) {
        if ($AllowFallback -and $LASTEXITCODE -in 5,6,7,18,22,28,52,55,56,92) { return $false }
        throw "Cannot download Compose (curl $LASTEXITCODE). Check connectivity and TLS."
    }
    if ($Url -eq $hubUrl -and !([IO.File]::ReadAllLines($tmp) -ccontains 'x-app: &app yiask/dataagent3:latest')) {
        throw 'Use the official latest Compose file.'
    }
    $null = Invoke-Docker ($compose + @('-f',$tmp,'config','--quiet'))
    return $true
}

function Get-HubImages {
    if (!(Get-Compose $hubUrl -AllowFallback:($Source -eq 'auto'))) { return $false }
    Write-ProgressLine 'DataAgent: pulling yiask/dataagent3:latest from Docker Hub...'
    $pull = Invoke-Docker ($compose + @('-f',$tmp,'pull','--policy','always','--quiet')) -Try
    if (!$pull.Code) { return $true }
    if ($Source -eq 'auto' -and $pull.Text -notmatch 'permission denied|access denied|unauthorized|no space|disk quota|read-only|checksum|digest mismatch|x509|certificate|cannot connect to the docker daemon' -and
        $pull.Text -match 'timeout|timed out|deadline exceeded|connection (reset|refused|aborted)|unreachable|no such host|no route|network is down|EOF|too many requests|toomanyrequests|rate limit|429|50[0234]|service unavailable|bad gateway|proxyconnect|unexpected status.*(forbidden|403)|dial tcp') { return $false }
    throw "Docker pull failed: $($pull.Text)"
}

function Get-OssImages {
    Write-ProgressLine 'DataAgent: using OSS.'
    $null = Get-Command tar.exe -CommandType Application
    $manifest = Join-Path $work 'manifest.json'
    & $curl -q -fsSL --proto '=https' --retry 2 --connect-timeout 10 --max-time 90 -H 'Cache-Control: no-cache' -o $manifest "$oss/manifest-latest-$arch.json"
    if ($LASTEXITCODE) { throw "Cannot download OSS latest manifest for linux/$arch (curl $LASTEXITCODE)." }
    $release = ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($manifest))
    if ($release.platform -cne "linux/$arch" -or $release.composeFile -cne "compose-latest-$arch.yaml" -or
        $release.images.dataagent.file -cne "dataagent-latest-$arch.tar.gz") {
        throw "Invalid OSS latest manifest for linux/$arch."
    }
    $items = @()
    foreach ($key in 'dataagent','postgres','redis','embedding') {
        $item = $release.images.$key
        $name = if ($key -eq 'postgres') { 'pgvector' } else { $key }
        if ($item.file -isnot [string] -or $item.file -cnotmatch "^$name-[A-Za-z0-9._-]+-$arch\.tar\.gz\z" -or
            $item.image -isnot [string] -or $item.image -cnotmatch "^dataagent-offline/$($name):[A-Za-z0-9._-]+-$arch-[a-f0-9]+\z" -or
            $item.bytes -isnot [long] -and $item.bytes -isnot [int] -or $item.bytes -le 0) {
            throw "Invalid OSS package for $key."
        }
        $items += $item
    }
    $null = Get-Compose "$oss/compose-latest-$arch.yaml"
    Receive-Images $items
    Write-ProgressLine 'DataAgent: checking downloaded packages...'
    $template = [IO.File]::ReadAllLines($tmp)
    $pending = @()
    foreach ($item in $items) {
        $prefix = if ($item.file -clike 'dataagent-*') { 'x-app: &app ' } else { '    image: ' }
        if ($template -cnotcontains ($prefix + $item.image)) { throw 'OSS latest changed during download. Rerun the installer.' }
        $path = Join-Path $work $item.file
        try { Assert-Archive $path $item } catch {
            Remove-Item -LiteralPath $path
            throw
        }
        if (!(Test-Image $item)) { $pending += $item }
    }
    foreach ($item in $pending) {
        if (Test-Image $item) { continue }
        Write-ProgressLine "DataAgent: importing $($item.file)..."
        $null = Invoke-Docker @('image','load','-i',(Join-Path $work $item.file))
        if (!(Test-Image $item)) { throw "Image missing after import: $($item.file)" }
    }
}

# Ask the actual image verifier. It writes only to a disposable tmpfs, never
# to application storage. Do not display the temporary installation code.
function Test-LicenseHost([string]$AppImage) {
    $ErrorActionPreference = 'Continue'
    $PSNativeCommandUseErrorActionPreference = $false
    $request = '{"protocolVersion":1,"id":"probe","method":"license.installation","params":{}}'
    $probe = @('run','--rm','-i','--pull=never','--network=none','--read-only','--tmpfs','/tmp',
        '--mount','type=bind,src=/etc/machine-id,dst=/run/yiwen/machine-id,readonly',
        '-e','YIWEN_LICENSE_DIR=/tmp/license','--entrypoint','/app/dist/node_modules/semanticdb-alisa/alisa-resolver',$AppImage)
    $reply = $request | & $script:docker @probe 2>&1
    $code = $LASTEXITCODE
    $text = $reply -join "`n"
    if ($code -eq 125 -and $text -match 'bind source path does not exist.*machine-id') { return $false }
    if (!$code -and $text -match 'LICENSE_HOST_REQUIRED') { return $false }
    if ($code -or $text -cnotmatch '"installationId":"YW-[0-9A-F]{32}"') {
        throw "Host check failed (exit $code). Check Docker Desktop Linux containers, /etc/machine-id sharing and the DataAgent image. No license data was changed."
    }
    return $true
}

function Set-LicenseMount {
    $content = [IO.File]::ReadAllText($tmp)
    $image = [regex]::Match($content, '(?m)^x-app: &app (yiask/dataagent3:latest|dataagent-offline/dataagent:[a-zA-Z0-9._-]+)\r?$')
    if (!$image.Success) { throw 'Unexpected application image in Compose.' }
    # Older mirrors have the same storage and tmpfs lines but no machine-id.
    $mount = '      - {type: bind, source: /etc/machine-id, target: /run/yiwen/machine-id, read_only: true, bind: {create_host_path: false}}'
    $body = $content.Replace("`r`n","`n")
    $anchor = "      - storage:/app/storage`n    tmpfs:"
    $mounted = "      - storage:/app/storage`n$mount`n    tmpfs:"
    if (Test-LicenseHost $image.Groups[1].Value) {
        if ($body.Contains($mounted)) { return }
        if (!$body.Contains($anchor)) { throw 'Unexpected storage layout. Download the current Compose file.' }
        $body = $body.Replace($anchor, $mounted)
    } else {
        Write-ProgressLine 'WARNING: Docker Desktop has no usable /etc/machine-id. Free edition only; installation code and activation unavailable. Ask IT to check the Docker Linux engine before licensing.'
        if ($body.Contains($anchor)) { return }
        if (!$body.Contains($mounted)) { throw 'Unexpected machine-id mount. Check the Compose template.' }
        $body = $body.Replace($mounted, $anchor)
    }
    [IO.File]::WriteAllText($tmp, $body, (New-Object Text.UTF8Encoding($false)))
    $null = Invoke-Docker ($compose + @('-f',$tmp,'config','--quiet'))
}

function Install-DataAgent {
    if ($env:OS -ne 'Windows_NT') { throw 'Use install.sh outside Windows.' }
    foreach ($key in 'DOCKER_HOST','DOCKER_DEFAULT_PLATFORM','COMPOSE_FILE','COMPOSE_PROJECT_NAME','COMPOSE_ENV_FILES','DATAAGENT_ORIGIN','DATAAGENT_PORT') {
        if ([Environment]::GetEnvironmentVariable($key)) { throw "Use a clean PowerShell session without $key." }
    }
    $curl = (Get-Command curl.exe -CommandType Application | Select-Object -First 1).Source
    $dest = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Dir)
    $work = Join-Path $dest '.download'
    $file = Join-Path $dest 'compose.yaml'
    $marker = Join-Path $work '.dataagent'
    $tmp = Join-Path $work 'compose.yaml'
    $existing = Test-Path -LiteralPath $file -PathType Leaf
    if (Test-Path -LiteralPath $dest) {
        foreach ($path in @($dest,$file,$work)) {
            if ((Test-Path -LiteralPath $path) -and ((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                throw "Refusing linked installation path: $path"
            }
        }
        if ((Test-Path -LiteralPath (Join-Path $dest '.env')) -or
            (!$existing -and !(Test-Path -LiteralPath $marker -PathType Leaf))) { throw 'Directory already exists. Choose a new -Dir; nothing was overwritten.' }
    }
    $arch = Start-Engine
    $null = Invoke-Docker @('compose','version')
    $empty = New-TemporaryFile
    try {
        $compose = @('compose','--env-file',$empty.FullName,'-p',$project)
        if ($existing) {
            if (!([IO.File]::ReadAllLines($file) -ccontains 'name: yiwen-quickstart')) {
                throw 'Existing Compose differs. Nothing was overwritten.'
            }
            Write-ProgressLine 'DataAgent: existing installation, checking status only.'
        } else {
            Assert-NewProject
            if (!(Test-Path -LiteralPath $dest)) {
                $null = New-Item -ItemType Directory -Path $dest
                $null = New-Item -ItemType Directory -Path $work
                $null = New-Item -ItemType File -Path $marker
            }
            if (Get-ChildItem -LiteralPath $work -Force | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }) {
                throw 'Refusing linked files in the download directory.'
            }
            $lock = [IO.File]::Open($marker,'Open','ReadWrite','None')
            try {
                $resume = $Source -eq 'auto' -and (Get-ChildItem -LiteralPath $work -Filter '*.tar.gz')
                if ($Source -eq 'oss' -or $resume -or !(Get-HubImages)) { Get-OssImages }
                Set-LicenseMount
                Assert-NewProject
                [IO.File]::Move($tmp,$file)
            } finally { $lock.Dispose() }
            foreach ($entry in (Get-ChildItem -LiteralPath $work -File)) {
                if ($entry.Name -eq 'manifest.json' -or $entry.Name -match '^(dataagent|pgvector|redis|embedding)-[A-Za-z0-9._-]+\.tar\.gz(\.tag)?$') {
                    Remove-Item -LiteralPath $entry.FullName
                }
            }
            Remove-Item -LiteralPath $marker -Force
            if (!(Get-ChildItem -LiteralPath $work -Force)) { [IO.Directory]::Delete($work) }
            $null = Invoke-Docker ($compose + @('-f',$file,'up','-d','--pull','never'))
        }
        for ($i=0; $i -lt 60; $i++) {
            $state = Invoke-Docker ($compose + @('-f',$file,'exec','-T','dataagent','node','/start.mjs','--status')) -Try
            if (!$state.Code -and $state.Text -match '"web_ready"') {
                if ($Json) { $state.Text } else {
                    Write-ProgressLine "DataAgent: http://localhost:13000/ ($dest)"
                    if (!$existing) { Write-ProgressLine 'Initial account: admin / admin123. Change the password before allowing network access.' }
                }
                return
            }
            Start-Sleep -Seconds 2
        }
        throw 'DataAgent not ready. Inspect docker compose ps -a and service logs in the installation directory; preserve all volumes.'
    } finally { Remove-Item -LiteralPath $empty.FullName }
}

if ($MyInvocation.InvocationName -ne '.') { Install-DataAgent }
