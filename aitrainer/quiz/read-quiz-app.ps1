$f = Get-Content src/components/quiz-app.tsx
Write-Host "Total lines: $($f.Count)"
for ($i = 0; $i -lt $f.Count; $i++) {
    if ($f[$i] -match 'const row:|origen:|created_at:|confirmo_compromiso_horas|entrega_headmount|fit_score|trackPixel|insertAitrainerLeadClient|name:|whatsapp:|email:|id_number:|dispositivo:') {
        Write-Host "$($i+1): $($f[$i])"
    }
}
