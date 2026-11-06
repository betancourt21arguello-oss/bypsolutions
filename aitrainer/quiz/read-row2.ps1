$f = Get-Content src/components/quiz-app.tsx
Write-Host "=== BLOQUE row (líneas 190-225) ==="
for ($i = 190; $i -le 225; $i++) {
    Write-Host "$i`: $($f[$i-1])"
}
