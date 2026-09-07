param(
  [string]$xmlPath = "d:\crm byp solutions\wd_latest.xml"
)
[xml]$doc = Get-Content -Raw $xmlPath
$out = @()
foreach ($n in $doc.hierarchy.SelectNodes('//*')) {
  $t = $n.GetAttribute('text')
  if ($t) {
    $out += ("[TEXT] " + $t + " | bounds=" + $n.GetAttribute('bounds') + " | clk=" + $n.GetAttribute('clickable'))
  }
  $cd = $n.GetAttribute('content-desc')
  if ($cd) {
    $out += ("[DESC] " + $cd + " | bounds=" + $n.GetAttribute('bounds') + " | clk=" + $n.GetAttribute('clickable'))
  }
}
$out | Select-Object -Unique