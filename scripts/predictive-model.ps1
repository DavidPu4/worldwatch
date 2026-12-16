# Windows x64 with a Vulkan GPU. Run this script once from PowerShell to
# install the optional local analyst. Neither dependency runs as a service.
# Qwen3-4B: https://huggingface.co/Qwen/Qwen3-4B-GGUF (Apache-2.0)
# llama.cpp: https://github.com/ggml-org/llama.cpp/releases/tag/b13331 (MIT)
$ErrorActionPreference = 'Stop'
$directory = Join-Path (Split-Path -Parent $PSScriptRoot) '.cache\predictive-ai'
New-Item -ItemType Directory -Path $directory -Force | Out-Null

function Get-VerifiedPredictiveAsset($url, $file, $sha256) {
    $target = Join-Path $directory $file
    if ((Test-Path -LiteralPath $target) -and (Get-FileHash -LiteralPath $target).Hash -eq $sha256) {
        return
    }
    $partial = "$target.part"
    curl.exe --fail --location --retry 3 --proto '=https' --output $partial $url
    if ($LASTEXITCODE -ne 0) { throw "Could not download $file" }
    if ((Get-FileHash -LiteralPath $partial).Hash -ne $sha256) { throw "SHA-256 mismatch for $file" }
    Move-Item -LiteralPath $partial -Destination $target -Force
}

Get-VerifiedPredictiveAsset `
    'https://github.com/ggml-org/llama.cpp/releases/download/b13331/llama-b13331-bin-win-vulkan-x64.zip' `
    'binary.zip' 'b57f05cb6a60f286764aeb308232b0afa639eac00a1d446a2bc3c8c9b5af49d7'
tar.exe -xf (Join-Path $directory 'binary.zip') -C $directory
if ($LASTEXITCODE -ne 0) { throw 'Could not extract llama.cpp' }

Get-VerifiedPredictiveAsset `
    'https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/bc640142c66e1fdd12af0bd68f40445458f3869b/Qwen3-4B-Q4_K_M.gguf' `
    'Qwen3-4B-Q4_K_M.gguf' '7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5'
Write-Output 'Local analyst dependencies verified.'
