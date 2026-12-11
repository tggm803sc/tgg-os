[CmdletBinding()]
param(
    [string]$ExistingTggmCheckout,
    [uri]$StudioCloudUrl,
    [switch]$CheckLocal
)

$ErrorActionPreference = 'Stop'

# Stay within the existing browser session. Local service checks are opt-in
# and delegated to the Studio Cloud script already installed by the operator.
if (!$CheckLocal) {
    Start-Process 'https://tggm803sc.github.io/tgg-os/'
    return
}

if (!$ExistingTggmCheckout) {
    throw 'Supply -ExistingTggmCheckout with the path to the existing official tggm checkout.'
}

$checkout = Get-Item -LiteralPath $ExistingTggmCheckout -ErrorAction Stop
if (!$checkout.PSIsContainer) {
    throw 'The existing tggm checkout must be a directory.'
}
$studioLauncher = Join-Path $checkout.FullName 'world\studio-cloud\Start-TGG.ps1'
if (!(Test-Path -LiteralPath $studioLauncher -PathType Leaf)) {
    throw 'The existing Studio Cloud launcher was not found in this tggm checkout.'
}

$checks = @{}
if ($StudioCloudUrl) { $checks.StudioCloudUrl = $StudioCloudUrl }
& $studioLauncher @checks
