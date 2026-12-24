# No network, Docker, WSL or local configuration changes. Run with Windows PowerShell 5.1 or pwsh.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '../deploy/install.ps1')
function Equal($Actual, $Expected) {
    if (($Actual -join ' ') -cne $Expected) { throw "Expected [$Expected], got [$Actual]" }
}
function Refuses([scriptblock]$Operation, $Message) {
    try { & $Operation } catch {
        if ($_.Exception.Message -notmatch $Message) { throw }
        return
    }
    throw "Expected failure: $Message"
}

$modern = [version]'4.97'
$vmm = @('VirtualMachinePlatform','HypervisorPlatform')
$hyper = @('Containers','Microsoft-Hyper-V-All')
Equal (Get-InstallOptions amd64 $vmm $true $modern) 'install --user --backend=docker-vmm'
Equal (Get-InstallOptions amd64 $hyper $true $modern) 'install --backend=hyper-v'
Equal (Get-InstallOptions amd64 @() $false $modern) 'install --user --backend=wsl-2'
Equal (Get-InstallOptions amd64 @() $true $modern) 'install --user --backend=docker-vmm'
Equal (Get-InstallOptions arm64 $vmm $false $modern) 'install --user --backend=wsl-2'
Equal (Get-InstallOptions amd64 $vmm $false ([version]'4.96')) 'install --user --backend=wsl-2'
Refuses { Get-InstallOptions arm64 $vmm $true $modern } 'No supported'
Refuses { Get-InstallOptions amd64 $vmm $true ([version]'4.96') } 'No supported'

function Invoke-Docker([string[]]$Command, [switch]$Try) {
    switch ($Command[0]) {
        context { return $endpoint }
        info { return @{ Code=$code; Text=$platform } }
        ps { return '' }
        volume { return 'yiwen-quickstart_postgres-data' }
        default { throw "Unexpected Docker operation: $Command" }
    }
}
$script:docker = 'test-only'
$endpoint = 'npipe:////./pipe/dockerDesktopLinuxEngine'
$code = 0
$platform = 'linux/x86_64'
Equal (Get-Engine) 'amd64'
$platform = 'linux/aarch64'
Equal (Get-Engine) 'arm64'
$platform = 'windows/amd64'
Refuses { Get-Engine } 'Linux containers'
$endpoint = 'ssh://other-host'
Refuses { Get-Engine } 'local Docker'
Refuses { Assert-NewProject } 'Existing DataAgent'
$endpoint = 'npipe:////./pipe/docker_engine'
$platform = 'linux/amd64'
$script:installed = 0
$script:started = 0
function Find-CLI($Desktop) { if ($Desktop) { return 'test-cli' } }
function Find-Desktop { if ($script:installed) { return 'test-desktop' } }
function Install-Desktop { $script:installed++ }
function Get-Command { return $null }
function Get-Process { return $null }
function Start-Process { $script:started++; $script:code = 0 }
$code = 1
Equal (Start-Engine) 'amd64'
Equal (Start-Engine) 'amd64'
Equal $installed '1'
Equal $started '1'
Write-Host 'PASS: Windows backend selection, guards, install, start, reuse'
