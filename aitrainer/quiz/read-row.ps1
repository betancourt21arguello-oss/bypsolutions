$f = Get-Content src/components/quiz-app.tsx
for ($i = 190; $i -le 225; $i++) {
    Write-Host "$i`: $($f[$i-1])"
}
