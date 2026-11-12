# Official 30-sample createOrder() latency run on Sepolia, with the machine kept awake.
#
# - Keeps Windows awake (SetThreadExecutionState ES_CONTINUOUS | ES_SYSTEM_REQUIRED) for exactly the
#   lifetime of the measurement process, then restores the normal power policy.
# - Signs with the buyer key from .env (SEPOLIA_BUYER_PRIVATE_KEY), passed to the child process as
#   SEPOLIA_PRIVATE_KEY; dotenv does not override variables that are already set. The key is never printed.
# - Same parameters as the pilot run: 30 tx, uniform 60-600 s delays, 1 confirmation,
#   order value 0.000001 ETH, fees from the RPC's getFeeData() for every tx.
#
# Run from last-mile-smart-contract/:
#   powershell -ExecutionPolicy Bypass -File scripts/run-sepolia-latency-keepawake.ps1
# The official run was started detached (WMI Win32_Process.Create, hidden window) so that it did not
# depend on the lifetime of the terminal session that launched it.
param(
  [string]$Contract = "0x3188d803430fE73ed04cF4127FC9452F7Ae8E9B7",
  [string]$OutDir = "results/sepolia-v1.1",
  [string]$LogFile = "results/sepolia-v1.1/run-console.log"
)
function Log([string]$s) { $s | Out-File -FilePath $LogFile -Append -Encoding utf8 }
$ErrorActionPreference = "Stop"

$line = Select-String -Path ".env" -Pattern '^SEPOLIA_BUYER_PRIVATE_KEY=(.+)$' | Select-Object -First 1
if (-not $line) { throw "SEPOLIA_BUYER_PRIVATE_KEY missing from .env" }

Add-Type -Namespace Power -Name Native -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint esFlags);
'@
$ES_CONTINUOUS = [uint32]"0x80000000"; $ES_SYSTEM_REQUIRED = [uint32]"0x00000001"

$env:SEPOLIA_PRIVATE_KEY = $line.Matches[0].Groups[1].Value.Trim()
$env:NUM_TX = "30"; $env:MIN_DELAY_SEC = "60"; $env:MAX_DELAY_SEC = "600"; $env:CONFIRMATIONS = "1"
$env:ORDER_VALUE_ETH = "0.000001"; $env:FEE_FROM_RPC = "1"
$env:CONTRACT_ADDRESS = $Contract; $env:LATENCY_OUT_DIR = $OutDir

$prev = [Power.Native]::SetThreadExecutionState($ES_CONTINUOUS -bor $ES_SYSTEM_REQUIRED)
Log ("keep-awake ON  {0:o} (previous state 0x{1:X})" -f (Get-Date).ToUniversalTime(), $prev)
$code = 1
$ErrorActionPreference = "Continue"   # node writes warnings to stderr; they must not stop the run
try {
  # node + Hardhat CLI directly (not npx.cmd): a batch wrapper can receive a console Ctrl+C when detached
  & node node_modules/hardhat/internal/cli/cli.js run scripts/measure-sepolia-latency.js --network sepolia 2>&1 |
    ForEach-Object { Log "$_" }
  $code = $LASTEXITCODE
} finally {
  [void][Power.Native]::SetThreadExecutionState($ES_CONTINUOUS)
  Remove-Item Env:SEPOLIA_PRIVATE_KEY -ErrorAction SilentlyContinue
  Log ("keep-awake OFF {0:o} exit={1}" -f (Get-Date).ToUniversalTime(), $code)
}
exit $code
