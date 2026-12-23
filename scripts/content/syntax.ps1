# Parse only the published samples passed as JSON by check-syntax.ts.
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$rows = [Console]::In.ReadToEnd() | ConvertFrom-Json
if (!$rows.Count) { throw 'No examples received' }
$scriptErrors = 0
$csharpErrors = 0
foreach ($row in $rows) {
    $tokens = $null
    $issues = $null
    $null = [System.Management.Automation.Language.Parser]::ParseInput($row.powershell,[ref]$tokens,[ref]$issues)
    # Accidental $0, $1, etc. parse successfully but indicate a broken literal substitution.
    $numeric = $tokens | Where-Object { $_.Kind -eq 'Variable' -and $_.Text -match '^\$[0-9]' }
    if ($issues.Length -or $numeric) {
        $scriptErrors += 1
        [Console]::Error.WriteLine("$($row.id) $($issues.Message) $($numeric.Text)")
    }
    $tree = [Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText($row.csharp)
    $errors = $tree.GetDiagnostics() | Where-Object { $_.Severity -eq 'Error' }
    if ($errors) {
        $csharpErrors += 1
        [Console]::Error.WriteLine("$($row.id) $errors")
    }
}
Write-Output "PowerShell · $($rows.Count) samples · $scriptErrors invalid snippets"
Write-Output "C# · $($rows.Count) samples · $csharpErrors invalid snippets"
if ($scriptErrors -or $csharpErrors) { exit 1 }
