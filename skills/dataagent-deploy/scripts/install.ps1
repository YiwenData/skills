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
# BEGIN generated release
$hubUrl = 'https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.10/deploy/compose.yaml'
$hubHash = '6ce742d5187657f3ae297acb2c748aa9fadbab9567a1b060e1e3de8d7eb16f28'
$pins = @'
{
  "amd64": {
    "version": "3.0.0-alpha.1",
    "buildVersion": "3.0.0-alpha.1.20261224185657",
    "platform": "linux/amd64",
    "composeFile": "compose-3.0.0-alpha.1-amd64.yaml",
    "composeSha256": "8f2b7b3f774210ccf9537f70b11038af56baa9a285d234b3bd3df3ba0738ec06",
    "images": {
      "dataagent": {
        "tag": "3.0.0-alpha.1",
        "file": "dataagent-3.0.0-alpha.1-amd64.tar.gz",
        "image": "dataagent-offline/dataagent:3.0.0-alpha.1-amd64-108a6ebcd3a6",
        "id": "sha256:b6e5fc23df2f471a42c6a916a5a15d10c0d5204584be87a17879989034d1badb",
        "source": "yiask/dataagent3@sha256:108a6ebcd3a6f6b99ab91e4b455c95e0144dfb4aaeaa2872ead7285f4fcf3dbd",
        "sha256": "c1d6be3e17450c5a7e7c24fb95892ab9958dcc3f5967d5002004c01e31f4e78a",
        "bytes": 1496700154
      },
      "postgres": {
        "tag": "pg17-trixie",
        "file": "pgvector-pg17-trixie-amd64.tar.gz",
        "image": "dataagent-offline/pgvector:pg17-trixie-amd64-5b07d56d9dff",
        "id": "sha256:25a59eecd5c6c754984ff5d2517a951d08a6d26911992e8a0579ac276a42b18d",
        "source": "pgvector/pgvector@sha256:5b07d56d9dff59b4dcfa6bb385f1870c9c4a2f30389bab4444e8d361e0739061",
        "sha256": "36cc0fa91673c43c5ff8f8e3b845fea50c334dfddae834336029ba7140527937",
        "bytes": 187689866
      },
      "redis": {
        "tag": "7.4-alpine",
        "file": "redis-7.4-alpine-amd64.tar.gz",
        "image": "dataagent-offline/redis:7.4-alpine-amd64-7f7d30b7fdd0",
        "id": "sha256:bb8953020f6597e47d5d699a9910a25d77a69608dbd58e0f722940598ed85fc0",
        "source": "redis@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe",
        "sha256": "0c2a9dea30c53d3067ebcafff0c2d44db9ca3fc7a2b63f89c0dfe7fec01db57b",
        "bytes": 17442561
      },
      "embedding": {
        "tag": "embedding-bge-small-zh-v1.5-int8-1",
        "file": "embedding-bge-small-zh-v1.5-int8-1-amd64.tar.gz",
        "image": "dataagent-offline/embedding:embedding-bge-small-zh-v1.5-int8-1-amd64-4b02443f17ee",
        "id": "sha256:28fa09cf77520fe3e45739dd76fe864b864d280626bd826764a55e88bdcc5aa8",
        "source": "yiask/dataagent3@sha256:4b02443f17ee0e17c0ec0b98e870cf1600d57e47c6b474c2be8d2b57e4faba4e",
        "sha256": "69bc1dd8e9da2352eb73e67ebd098f3745dae8523775d37fb6c2e923ee8ef7d9",
        "bytes": 126897589
      }
    }
  },
  "arm64": {
    "version": "3.0.0-alpha.1",
    "buildVersion": "3.0.0-alpha.1.20261224185657",
    "platform": "linux/arm64",
    "composeFile": "compose-3.0.0-alpha.1-arm64.yaml",
    "composeSha256": "fee06b8b4b4a8b9ea89b9b828bef605aa12fab7e474da766efb0301f19a49154",
    "images": {
      "dataagent": {
        "tag": "3.0.0-alpha.1",
        "file": "dataagent-3.0.0-alpha.1-arm64.tar.gz",
        "image": "dataagent-offline/dataagent:3.0.0-alpha.1-arm64-108a6ebcd3a6",
        "id": "sha256:2155799dcabc8e6a5187a8ce4a208cc063250756583df5e5e2ad73b7e9c97803",
        "source": "yiask/dataagent3@sha256:108a6ebcd3a6f6b99ab91e4b455c95e0144dfb4aaeaa2872ead7285f4fcf3dbd",
        "sha256": "7dc24fa5e4a6641202f998f277025b78b08d24cf028f5e8f5a4f732e92bf1c67",
        "bytes": 1467130097
      },
      "postgres": {
        "tag": "pg17-trixie",
        "file": "pgvector-pg17-trixie-arm64.tar.gz",
        "image": "dataagent-offline/pgvector:pg17-trixie-arm64-5b07d56d9dff",
        "id": "sha256:c5f237d9901d28ee60f1619eda8f0546c26e7d2429933d14364becee78eae9b9",
        "source": "pgvector/pgvector@sha256:5b07d56d9dff59b4dcfa6bb385f1870c9c4a2f30389bab4444e8d361e0739061",
        "sha256": "d6a9bd4243bf8e55e03a8fc885aafbb20c7f0fb798877ac8ccdbeec3c92bc311",
        "bytes": 185206312
      },
      "redis": {
        "tag": "7.4-alpine",
        "file": "redis-7.4-alpine-arm64.tar.gz",
        "image": "dataagent-offline/redis:7.4-alpine-arm64-7f7d30b7fdd0",
        "id": "sha256:eab78b9649d5ca8b91192621c91136c9c1465a81338fb686fbc02bac4dd851ae",
        "source": "redis@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe",
        "sha256": "c618c2dc6d5627561f37863701dbd0a8f1cca84bfddaf15d24af80a52220beaf",
        "bytes": 17890540
      },
      "embedding": {
        "tag": "embedding-bge-small-zh-v1.5-int8-1",
        "file": "embedding-bge-small-zh-v1.5-int8-1-arm64.tar.gz",
        "image": "dataagent-offline/embedding:embedding-bge-small-zh-v1.5-int8-1-arm64-4b02443f17ee",
        "id": "sha256:d8356aed31684b11fd1a709095b41567b92e538d8ad6f01556cb5a6fc51ee24c",
        "source": "yiask/dataagent3@sha256:4b02443f17ee0e17c0ec0b98e870cf1600d57e47c6b474c2be8d2b57e4faba4e",
        "sha256": "ab82f6e4c996d96cdc59fa573b2bbf03054bc40370a225aab4b745c11e38173e",
        "bytes": 120318988
      }
    }
  }
}
'@ | ConvertFrom-Json
# END generated release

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

function Assert-Hash($Path, $Expected) {
    if ((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -ne $Expected) {
        throw "SHA-256 mismatch: $(Split-Path $Path -Leaf). Obtain a matching installer; do not mix releases."
    }
}

function Assert-Archive($Path, $Id) {
    # Extract only the named config blob; PS 5.1 pipelines do not preserve binary bytes.
    $manifest = & tar.exe -xOf $Path manifest.json
    if ($LASTEXITCODE) { throw "Cannot read image manifest: $Path" }
    $entries = ConvertFrom-Json -InputObject ($manifest -join "`n")
    $entries = @($entries)
    $config = $entries[0].Config
    $hex = $Id.Substring(7)
    if ($entries.Count -ne 1 -or $config -isnot [string]) { throw "Unexpected manifest in $Path" }
    if ($config -cne "blobs/sha256/$hex" -and $config -cne "$hex.json") {
        throw "Image content digest mismatch: $Path"
    }
    $scratch = New-Item -ItemType Directory -Path (Join-Path $work ([guid]::NewGuid().ToString()))
    try {
        & tar.exe -xf $Path -C $scratch.FullName $config
        if ($LASTEXITCODE) { throw "Cannot read image config: $Path" }
        Assert-Hash (Join-Path $scratch.FullName $config) $hex
    } finally { Remove-Item -LiteralPath $scratch.FullName -Recurse -Force }
}

function Test-Image($Item) {
    $result = Invoke-Docker @('image','inspect','--format','{{.Id}}',$Item.image) -Try
    if ($result.Code) {
        if ($result.Text -match 'no such (image|object)') { return $false }
        throw "Cannot inspect $($Item.image): $($result.Text)"
    }
    if ($result.Text -ne $Item.id) {
        $saved = Join-Path $work 'verify.tar'
        try {
            $null = Invoke-Docker @('image','save','-o',$saved,$Item.image)
            Assert-Archive $saved $Item.id
        } finally { if (Test-Path -LiteralPath $saved) { Remove-Item -LiteralPath $saved } }
    }
    return $true
}

function Start-Transfer([string[]]$Options) {
    # Arguments contain only fixed flags, pinned HTTPS URLs and bare archive names.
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
            $size = 0
            if (Test-Path -LiteralPath $path) { $size = (Get-Item -LiteralPath $path).Length }
            if ($size -eq $item.bytes) { continue }
            $options = @('-q','-fsSL','--proto','=https','--connect-timeout','15','--retry','5','--retry-delay','2','--max-time','1800','-o',$item.file,"$oss/$($item.file)")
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

function Get-Compose($Url, $Hash, [switch]$AllowFallback) {
    & $curl -q -fsSL --proto '=https' --retry 1 --connect-timeout 10 --max-time 90 -o $tmp $Url
    if ($LASTEXITCODE) {
        if ($AllowFallback -and $LASTEXITCODE -in 5,6,7,18,22,28,52,55,56,92) { return $false }
        throw "Cannot download Compose (curl $LASTEXITCODE). Check connectivity and TLS."
    }
    Assert-Hash $tmp $Hash
    $null = Invoke-Docker ($compose + @('-f',$tmp,'config','--quiet'))
    return $true
}

function Get-HubImages {
    if (!(Get-Compose $hubUrl $hubHash -AllowFallback:($Source -eq 'auto'))) { return $false }
    Write-ProgressLine 'DataAgent: checking Docker Hub images...'
    $pull = Invoke-Docker ($compose + @('-f',$tmp,'pull','--policy','missing','--quiet')) -Try
    if (!$pull.Code) { return $true }
    if ($Source -eq 'auto' -and $pull.Text -notmatch 'permission denied|access denied|unauthorized|no space|disk quota|read-only|checksum|digest mismatch|x509|certificate|cannot connect to the docker daemon' -and
        $pull.Text -match 'timeout|timed out|deadline exceeded|connection (reset|refused|aborted)|unreachable|no such host|no route|network is down|EOF|too many requests|toomanyrequests|rate limit|429|50[0234]|service unavailable|bad gateway|proxyconnect|unexpected status.*(forbidden|403)|dial tcp') { return $false }
    throw "Docker pull failed: $($pull.Text)"
}

function Get-OssImages {
    Write-ProgressLine 'DataAgent: using OSS.'
    $null = Get-Command tar.exe -CommandType Application
    $items = @($pin.images.dataagent,$pin.images.postgres,$pin.images.redis,$pin.images.embedding)
    Receive-Images $items
    Write-ProgressLine 'DataAgent: verifying Compose and all image packages...'
    $null = Get-Compose "$oss/$($pin.composeFile)" $pin.composeSha256
    $pending = @()
    foreach ($item in $items) {
        $path = Join-Path $work $item.file
        if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $item.sha256) {
            Remove-Item -LiteralPath $path
            throw "OSS checksum mismatch: $($item.file). Obtain the matching installer."
        }
        Assert-Archive $path $item.id
        if (!(Test-Image $item)) { $pending += $item }
    }
    foreach ($item in $pending) {
        if (Test-Image $item) { continue }
        Write-ProgressLine "DataAgent: importing $($item.file)..."
        $null = Invoke-Docker @('image','load','-i',(Join-Path $work $item.file))
        if (!(Test-Image $item)) { throw "Image missing after import: $($item.file)" }
    }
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
    $pin = $pins.$arch
    $null = Invoke-Docker @('compose','version')
    $empty = New-TemporaryFile
    try {
        $compose = @('compose','--env-file',$empty.FullName,'-p',$project)
        if ($existing) {
            $actual = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
            if ($actual -notin $hubHash,$pin.composeSha256) { throw 'Existing Compose differs. Nothing was overwritten.' }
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
                Assert-NewProject
                [IO.File]::Move($tmp,$file)
            } finally { $lock.Dispose() }
            foreach ($entry in $pin.images.PSObject.Properties) {
                $archive = Join-Path $work $entry.Value.file
                if (Test-Path -LiteralPath $archive -PathType Leaf) { Remove-Item -LiteralPath $archive }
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
