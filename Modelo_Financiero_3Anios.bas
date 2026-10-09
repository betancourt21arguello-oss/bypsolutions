' ============================================================================
' MODELO FINANCIERO 3 AÑOS — ByP Solutions BPO
' Estrategia: "La Academia" (EmpowerLink $4/h) + TrainThemAI ($5/h piloto -> $7/h)
' ----------------------------------------------------------------------------
' INSTRUCCIONES:
'   1. Abre Excel y crea un libro nuevo (o usa uno en blanco)
'   2. Alt + F11  ->  Insertar -> Modulo
'   3. Pega TODO este codigo
'   4. F5 (o boton Ejecutar) con el cursor dentro de CrearModeloFinanciero
'   5. Se crean 3 hojas: SUPUESTOS (edita las celdas amarillas),
'      PROYECCION (36 meses, formulas vivas) y RESUMEN (anual + sensibilidad)
'
' TODO recalcula en vivo: cambia cualquier celda amarilla de SUPUESTOS y
' PROYECCION y RESUMEN se actualizan solos.
' ============================================================================

Sub CrearModeloFinanciero()

    Dim wsS As Worksheet, wsP As Worksheet, wsR As Worksheet
    Dim c As Long, r As Long
    Dim pa As String          ' activos del mes anterior
    Dim meta As String        ' meta de agentes segun el año
    Dim steadyC2 As String    ' horas C2 en regimen segun el año
    Dim a7 As String, a8 As String, a9 As String, a10 As String, a11 As String
    Dim a12 As String, a5 As String, a4 As String

    Application.ScreenUpdating = False
    Application.DisplayAlerts = False
    Application.Calculation = xlCalculationAutomatic

    ' --- limpiar ejecuciones previas ---
    On Error Resume Next
    ThisWorkbook.Worksheets("SUPUESTOS").Delete
    ThisWorkbook.Worksheets("PROYECCION").Delete
    ThisWorkbook.Worksheets("RESUMEN").Delete
    On Error GoTo 0

    Set wsS = ThisWorkbook.Worksheets.Add
    wsS.Name = "SUPUESTOS"
    Set wsP = ThisWorkbook.Worksheets.Add
    wsP.Name = "PROYECCION"
    Set wsR = ThisWorkbook.Worksheets.Add
    wsR.Name = "RESUMEN"

    wsS.Tab.Color = RGB(255, 192, 0)
    wsP.Tab.Color = RGB(31, 78, 121)
    wsR.Tab.Color = RGB(0, 128, 0)

    ' ========================================================================
    ' HOJA 1: SUPUESTOS  (col A = etiqueta, col B = valor editable, col C = nota)
    ' ========================================================================
    wsS.Range("A1").Value = "SUPUESTOS DEL MODELO — ByP Solutions BPO"
    wsS.Range("A1").Font.Bold = True
    wsS.Range("A1").Font.Size = 14
    wsS.Range("A2").Value = "Edita SOLO las celdas amarillas. Todo lo demas se recalcula."
    wsS.Range("A2").Font.Italic = True

    ' --- TARIFAS (filas 5-15) ---
    wsS.Range("A4").Value = "TARIFAS ($ por hora aprobada)"
    wsS.Range("A4:C4").Interior.Color = RGB(31, 78, 121)
    wsS.Range("A4:C4").Font.Bold = True
    wsS.Range("A4:C4").Font.Color = RGB(255, 255, 255)

    Dim tarifas As Variant
    tarifas = Array( _
        Array("Cliente 1 — EmpowerLink (Academia)", 4, "Contrato 10.000 h/mes; ellos pagan headmount + envio"), _
        Array("Cliente 2 — TrainThemAI (piloto)", 5, "1.000 h de piloto"), _
        Array("Cliente 2 — TrainThemAI (produccion)", 7, "Tarifa post-piloto acordada"), _
        Array("Agente Tier 1 (Academia)", 3, "Paga TODO nuevo ingreso desde el dia 1"), _
        Array("Agente Tier 2 (base)", 4.5, "Se gradua con 100h + 4 rachas verdes"), _
        Array("Bono calidad Tier 2", 0.5, "Solo si 100% de aprobacion del mes"), _
        Array("% Tier 2 que gana el bono", 0.7, "70% de los graduados lo obtiene"), _
        Array("Supervisor (base, $/h del equipo)", 0.3, "4 supervisores x 25 personas"), _
        Array("Bono retencion supervisor ($/h)", 0.05, "Si retencion del equipo >= 80%"), _
        Array("Override Team Leader — Nivel 1 ($/h)", 0.25, "Sobre horas aprobadas de sus referidos"), _
        Array("Override Team Leader — Nivel 2 ($/h)", 0.1, "Sobre horas de referidos de sus referidos") _
    )
    For r = 5 To 15
        wsS.Range("A" & r).Value = tarifas(r - 5)(0)
        wsS.Range("B" & r).Value = tarifas(r - 5)(1)
        wsS.Range("C" & r).Value = tarifas(r - 5)(2)
        wsS.Range("C" & r).Font.Italic = True
        wsS.Range("B" & r).Interior.Color = RGB(255, 242, 204)
        If r = 11 Or r = 12 Then wsS.Range("B" & r).NumberFormat = "0.00%"
    Next r

    ' --- COSTOS Y OVERHEAD (filas 18-25) ---
    wsS.Range("A17").Value = "COSTOS Y OVERHEAD"
    wsS.Range("A17:C17").Interior.Color = RGB(31, 78, 121)
    wsS.Range("A17:C17").Font.Bold = True
    wsS.Range("A17:C17").Font.Color = RGB(255, 255, 255)

    Dim costos As Variant
    costos = Array( _
        Array("Headmount (unitario, incluye envio)", 20, "$15 equipo + $5 envio"), _
        Array("% de horas producidas por referidos", 0.6, "Base del override L1"), _
        Array("% de horas nivel 2 (red extendida)", 0.15, "Base del override L2"), _
        Array("Publicidad base / mes", 50, "Costo fijo de campañas"), _
        Array("Publicidad por agente activo / mes", 2, "CAC real medido: ~$2"), _
        Array("Community manager / mes", 200, "WhatsApp, rachas, podio, beneficios"), _
        Array("Beneficios por agente / mes", 12, "Cine, podio, racha x4/x5, calidad"), _
        Array("% utilidad Cliente 2 para el inversionista", 0.45, "Split 55% ByP / 45% socio") _
    )
    For r = 18 To 25
        wsS.Range("A" & r).Value = costos(r - 18)(0)
        wsS.Range("B" & r).Value = costos(r - 18)(1)
        wsS.Range("C" & r).Value = costos(r - 18)(2)
        wsS.Range("C" & r).Font.Italic = True
        wsS.Range("B" & r).Interior.Color = RGB(255, 242, 204)
        If r = 19 Or r = 20 Or r = 25 Then wsS.Range("B" & r).NumberFormat = "0.0%"
    Next r

    ' --- OPERACION (filas 28-50) ---
    wsS.Range("A27").Value = "OPERACIÓN — ESCENARIO BASE"
    wsS.Range("A27:C27").Interior.Color = RGB(31, 78, 121)
    wsS.Range("A27:C27").Font.Bold = True
    wsS.Range("A27:C27").Font.Color = RGB(255, 255, 255)

    Dim ops As Variant
    ops = Array( _
        Array("Agentes activos iniciales", 45, "Situacion actual"), _
        Array("Meta de agentes — Año 1 (4 sup x 25)", 100, "Amplia a 6 supervisores en Año 2"), _
        Array("Churn mensual", 0.09, "Baja de 15-20% actual con el nuevo modelo"), _
        Array("Onboarding maximo / mes (M1-M6)", 20, "Capacidad de reclutamiento"), _
        Array("Onboarding maximo / mes (M7+)", 20, "Capacidad de reclutamiento"), _
        Array("Horas por agente — mes 1", 40, "Onboarding + aprendizaje QC"), _
        Array("Horas por agente — mes 2", 70, "Rampa de productividad"), _
        Array("Horas por agente — mes 3+", 100, "Meta 25 h/semana"), _
        Array("Mes del piloto Cliente 2", 4, "1.000 h a $5/h"), _
        Array("Horas totales del piloto", 1000, "Condicion para tarifa $7/h"), _
        Array("Mes de inicio produccion Cliente 2", 5, "Tras piloto exitoso"), _
        Array("Horas C2 en regimen — Año 1", 3000, "Rampa de 4 meses"), _
        Array("Rampa de produccion (meses)", 4, "Lineal hasta regimen"), _
        Array("Tope de horas C1 (contrato)", 10000, "Capacidad contratada EmpowerLink"), _
        Array("Max % de produccion asignado a C2", 0.4, "Prioriza C1; C2 es el margen alto"), _
        Array("Horas C2 en regimen — Año 2", 5000, "Escala con 6 supervisores"), _
        Array("Horas C2 en regimen — Año 3", 7000, "Escala con 8-10 supervisores"), _
        Array("Tarifa Cliente 3 (nuevo)", 6.5, "Tercer cliente de datos (Año 2)"), _
        Array("Horas Cliente 3 — Año 2", 2000, "Diversificacion"), _
        Array("Horas Cliente 3 — Año 3", 4000, "Diversificacion"), _
        Array("Pago agente Cliente 3 ($/h)", 4.5, "Agentes certificados"), _
        Array("Meta de agentes — Año 2", 150, "6 supervisores x 25"), _
        Array("Meta de agentes — Año 3", 200, "8 supervisores x 25") _
    )
    For r = 28 To 50
        wsS.Range("A" & r).Value = ops(r - 28)(0)
        wsS.Range("B" & r).Value = ops(r - 28)(1)
        wsS.Range("C" & r).Value = ops(r - 28)(2)
        wsS.Range("C" & r).Font.Italic = True
        wsS.Range("B" & r).Interior.Color = RGB(255, 242, 204)
        If r = 30 Then wsS.Range("B" & r).NumberFormat = "0.0%"
        If r = 42 Then wsS.Range("B" & r).NumberFormat = "0%"
    Next r

    wsS.Range("A52").Value = "FLUJO DEL MODELO: Academia (C1, Tier 1 a $3/h) -> graduacion (100h + 4 rachas) -> Certificado (C2, Tier 2 a $4.50 + bono)."
    wsS.Range("A52").Font.Bold = True
    wsS.Range("A53").Value = "El piloto de 1.000 h (mes 4) corre con agentes Tier 1. Produccion ($7/h) arranca mes 5 con rampa de 4 meses."
    wsS.Range("A53").Font.Italic = True
    wsS.Range("A54").Value = "Para proyectar otro escenario: cambia metas, tarifas o churn en las celdas amarillas."
    wsS.Range("A54").Font.Italic = True
    wsS.Columns("A").ColumnWidth = 46
    wsS.Columns("B").ColumnWidth = 12
    wsS.Columns("C").ColumnWidth = 52

    ' ========================================================================
    ' HOJA 2: PROYECCION  (cols B..AK = meses 1..36)
    ' ========================================================================
    wsP.Range("A1").Value = "PROYECCIÓN MENSUAL — 36 MESES"
    wsP.Range("A1").Font.Bold = True
    wsP.Range("A1").Font.Size = 14

    ' fila 2 = numero de mes
    For c = 2 To 37
        wsP.Cells(2, c).Value = c - 1
        wsP.Cells(2, c).NumberFormat = """MES ""0"
        wsP.Cells(2, c).Font.Bold = True
        wsP.Cells(2, c).Interior.Color = RGB(31, 78, 121)
        wsP.Cells(2, c).Font.Color = RGB(255, 255, 255)
        wsP.Cells(2, c).HorizontalAlignment = xlCenter
    Next c

    ' etiquetas de filas (4-44)
    Dim etiquetas As Variant
    etiquetas = Array( _
        "AGENTES ACTIVOS (fin de mes)", _
        "Nuevos onboarded", _
        "Horas por agente", _
        "Horas totales producidas", _
        "Horas Cliente 2 (piloto/produccion)", _
        "Horas Cliente 3 (nuevo)", _
        "Horas Cliente 1 (Academia)", _
        "% Tier 2 graduados en C2", _
        "Tarifa efectiva agente C2 ($/h)", _
        "", _
        "INGRESOS Cliente 1 (EmpowerLink)", _
        "INGRESOS Cliente 2 (TrainThemAI)", _
        "INGRESOS Cliente 3 (nuevo)", _
        "INGRESOS TOTALES", _
        "", _
        "Costo agentes C1", _
        "Costo agentes C2", _
        "Costo agentes C3", _
        "Supervisión (base + bono retencion)", _
        "Override Team Leader — Nivel 1", _
        "Override Team Leader — Nivel 2", _
        "Headmounts (nuevos agentes)", _
        "Publicidad", _
        "Community manager", _
        "Beneficios y premios", _
        "OVERHEAD TOTAL", _
        "% overhead asignado a C1", _
        "% overhead asignado a C2", _
        "Costo total C1", _
        "Costo total C2", _
        "Costo total C3", _
        "", _
        "MARGEN NETO C1", _
        "MARGEN NETO C2 (antes de split)", _
        "MARGEN NETO C3", _
        "Split inversionista (45%)", _
        "UTILIDAD NETA USUARIO (mes)", _
        "UTILIDAD NETA PROYECTO (mes)", _
        "Acumulado usuario", _
        "Margen por hora — proyecto", _
        "Margen por hora — usuario" _
    )
    For r = 4 To 44
        wsP.Cells(r, 1).Value = etiquetas(r - 4)
        If Len(wsP.Cells(r, 1).Value) > 0 Then
            Select Case r
                Case 4, 7, 14, 15, 16, 17, 29, 36, 37, 38, 39, 40, 41
                    wsP.Cells(r, 1).Font.Bold = True
            End Select
        End If
    Next r

    ' fórmulas por mes
    For c = 2 To 37
        If c = 2 Then
            pa = "SUPUESTOS!$B$28"
        Else
            pa = wsP.Cells(4, c - 1).Address(False, False)
        End If
        meta = "IF(COLUMN()-1<=12,SUPUESTOS!$B$29,IF(COLUMN()-1<=24,SUPUESTOS!$B$49,SUPUESTOS!$B$50))"
        steadyC2 = "IF(COLUMN()-1<=12,SUPUESTOS!$B$39,IF(COLUMN()-1<=24,SUPUESTOS!$B$43,SUPUESTOS!$B$44))"

        ' r5: nuevos onboarded
        wsP.Cells(5, c).Formula = "=MAX(0,MIN(" & meta & "-" & pa & ",(" & meta & "-" & pa & ")*0.3+" & pa & "*SUPUESTOS!$B$30,IF(COLUMN()-1<=6,SUPUESTOS!$B$31,SUPUESTOS!$B$32)))"

        ' r4: agentes activos
        If c = 2 Then
            wsP.Cells(4, c).Formula = "=SUPUESTOS!$B$28+" & wsP.Cells(5, c).Address(False, False)
        Else
            wsP.Cells(4, c).Formula = "=" & pa & "*(1-SUPUESTOS!$B$30)+" & wsP.Cells(5, c).Address(False, False)
        End If

        ' r6: horas por agente
        wsP.Cells(6, c).Formula = "=IF(COLUMN()-1<=1,SUPUESTOS!$B$33,IF(COLUMN()-1=2,SUPUESTOS!$B$34,SUPUESTOS!$B$35))"

        ' r7: horas totales
        wsP.Cells(7, c).Formula = "=" & wsP.Cells(4, c).Address(False, False) & "*" & wsP.Cells(6, c).Address(False, False)

        ' r8: horas C2
        wsP.Cells(8, c).Formula = "=IF(COLUMN()-1=SUPUESTOS!$B$36,MIN(SUPUESTOS!$B$37," & wsP.Cells(7, c).Address(False, False) & "*SUPUESTOS!$B$42),IF(COLUMN()-1>=SUPUESTOS!$B$38,MIN(" & steadyC2 & "," & steadyC2 & "*(COLUMN()-1-SUPUESTOS!$B$38+1)/SUPUESTOS!$B$40," & wsP.Cells(7, c).Address(False, False) & "*SUPUESTOS!$B$42),0))"

        ' r9: horas C3
        wsP.Cells(9, c).Formula = "=IF(COLUMN()-1>=13,MIN(IF(COLUMN()-1<=24,SUPUESTOS!$B$46,SUPUESTOS!$B$47),(" & wsP.Cells(7, c).Address(False, False) & "-" & wsP.Cells(8, c).Address(False, False) & ")*0.35),0)"

        ' r10: horas C1
        wsP.Cells(10, c).Formula = "=MIN(" & wsP.Cells(7, c).Address(False, False) & "-" & wsP.Cells(8, c).Address(False, False) & "-" & wsP.Cells(9, c).Address(False, False) & ",SUPUESTOS!$B$41)"

        ' r11: % tier 2
        wsP.Cells(11, c).Formula = "=IF(" & wsP.Cells(8, c).Address(False, False) & ">0,MIN(1,MAX(0,(COLUMN()-1-SUPUESTOS!$B$38)/6)),0)"

        ' r12: tarifa efectiva C2
        wsP.Cells(12, c).Formula = "=SUPUESTOS!$B$8*(1-" & wsP.Cells(11, c).Address(False, False) & ")+(SUPUESTOS!$B$9+SUPUESTOS!$B$10*SUPUESTOS!$B$11)*" & wsP.Cells(11, c).Address(False, False)

        ' r14-16: ingresos
        wsP.Cells(14, c).Formula = "=" & wsP.Cells(10, c).Address(False, False) & "*SUPUESTOS!$B$5"
        wsP.Cells(15, c).Formula = "=" & wsP.Cells(8, c).Address(False, False) & "*IF(COLUMN()-1=SUPUESTOS!$B$36,SUPUESTOS!$B$6,SUPUESTOS!$B$7)"
        wsP.Cells(16, c).Formula = "=" & wsP.Cells(9, c).Address(False, False) & "*SUPUESTOS!$B$45"
        wsP.Cells(17, c).Formula = "=SUM(" & wsP.Cells(14, c).Address(False, False) & ":" & wsP.Cells(16, c).Address(False, False) & ")"

        ' r19-21: costo agentes
        wsP.Cells(19, c).Formula = "=" & wsP.Cells(10, c).Address(False, False) & "*SUPUESTOS!$B$8"
        wsP.Cells(20, c).Formula = "=" & wsP.Cells(8, c).Address(False, False) & "*" & wsP.Cells(12, c).Address(False, False)
        wsP.Cells(21, c).Formula = "=" & wsP.Cells(9, c).Address(False, False) & "*SUPUESTOS!$B$48"

        ' r22-28: overhead
        wsP.Cells(22, c).Formula = "=" & wsP.Cells(7, c).Address(False, False) & "*(SUPUESTOS!$B$12+SUPUESTOS!$B$13)"
        wsP.Cells(23, c).Formula = "=" & wsP.Cells(7, c).Address(False, False) & "*SUPUESTOS!$B$19*SUPUESTOS!$B$14"
        wsP.Cells(24, c).Formula = "=" & wsP.Cells(7, c).Address(False, False) & "*SUPUESTOS!$B$20*SUPUESTOS!$B$15"
        wsP.Cells(25, c).Formula = "=" & wsP.Cells(5, c).Address(False, False) & "*SUPUESTOS!$B$18"
        wsP.Cells(26, c).Formula = "=SUPUESTOS!$B$21+" & wsP.Cells(4, c).Address(False, False) & "*SUPUESTOS!$B$22"
        wsP.Cells(27, c).Formula = "=SUPUESTOS!$B$23"
        wsP.Cells(28, c).Formula = "=" & wsP.Cells(4, c).Address(False, False) & "*SUPUESTOS!$B$24"
        wsP.Cells(29, c).Formula = "=SUM(" & wsP.Cells(22, c).Address(False, False) & ":" & wsP.Cells(28, c).Address(False, False) & ")"

        ' r30-31: shares
        wsP.Cells(30, c).Formula = "=IF(" & wsP.Cells(7, c).Address(False, False) & ">0," & wsP.Cells(10, c).Address(False, False) & "/" & wsP.Cells(7, c).Address(False, False) & ",0)"
        wsP.Cells(31, c).Formula = "=IF(" & wsP.Cells(7, c).Address(False, False) & ">0," & wsP.Cells(8, c).Address(False, False) & "/" & wsP.Cells(7, c).Address(False, False) & ",0)"

        ' r32-34: costo total por cliente
        wsP.Cells(32, c).Formula = "=" & wsP.Cells(19, c).Address(False, False) & "+" & wsP.Cells(29, c).Address(False, False) & "*" & wsP.Cells(30, c).Address(False, False)
        wsP.Cells(33, c).Formula = "=" & wsP.Cells(20, c).Address(False, False) & "+" & wsP.Cells(29, c).Address(False, False) & "*" & wsP.Cells(31, c).Address(False, False)
        wsP.Cells(34, c).Formula = "=" & wsP.Cells(21, c).Address(False, False) & "+" & wsP.Cells(29, c).Address(False, False) & "*(1-" & wsP.Cells(30, c).Address(False, False) & "-" & wsP.Cells(31, c).Address(False, False) & ")"

        ' r36-38: margenes
        wsP.Cells(36, c).Formula = "=" & wsP.Cells(14, c).Address(False, False) & "-" & wsP.Cells(32, c).Address(False, False)
        wsP.Cells(37, c).Formula = "=" & wsP.Cells(15, c).Address(False, False) & "-" & wsP.Cells(33, c).Address(False, False)
        wsP.Cells(38, c).Formula = "=" & wsP.Cells(16, c).Address(False, False) & "-" & wsP.Cells(34, c).Address(False, False)

        ' r39-41: split y utilidades
        wsP.Cells(39, c).Formula = "=" & wsP.Cells(37, c).Address(False, False) & "*SUPUESTOS!$B$25"
        wsP.Cells(40, c).Formula = "=" & wsP.Cells(36, c).Address(False, False) & "+" & wsP.Cells(37, c).Address(False, False) & "*(1-SUPUESTOS!$B$25)+" & wsP.Cells(38, c).Address(False, False)
        wsP.Cells(41, c).Formula = "=SUM(" & wsP.Cells(36, c).Address(False, False) & ":" & wsP.Cells(38, c).Address(False, False) & ")"

        ' r42: acumulado usuario
        If c = 2 Then
            wsP.Cells(42, c).Formula = "=" & wsP.Cells(40, c).Address(False, False)
        Else
            wsP.Cells(42, c).Formula = "=" & wsP.Cells(42, c - 1).Address(False, False) & "+" & wsP.Cells(40, c).Address(False, False)
        End If

        ' r43-44: margen por hora
        wsP.Cells(43, c).Formula = "=IF(" & wsP.Cells(7, c).Address(False, False) & ">0," & wsP.Cells(41, c).Address(False, False) & "/" & wsP.Cells(7, c).Address(False, False) & ",0)"
        wsP.Cells(44, c).Formula = "=IF(" & wsP.Cells(7, c).Address(False, False) & ">0," & wsP.Cells(40, c).Address(False, False) & "/" & wsP.Cells(7, c).Address(False, False) & ",0)"

        ' formatos
        wsP.Cells(4, c).NumberFormat = "0"
        wsP.Cells(5, c).NumberFormat = "0"
        wsP.Cells(6, c).NumberFormat = "0"
        wsP.Cells(7, c).NumberFormat = "#,##0"
        wsP.Cells(8, c).NumberFormat = "#,##0"
        wsP.Cells(9, c).NumberFormat = "#,##0"
        wsP.Cells(10, c).NumberFormat = "#,##0"
        wsP.Cells(11, c).NumberFormat = "0%"
        wsP.Cells(12, c).NumberFormat = "$0.00"
        For r = 14 To 17
            wsP.Cells(r, c).NumberFormat = "$#,##0"
        Next r
        For r = 19 To 29
            wsP.Cells(r, c).NumberFormat = "$#,##0"
        Next r
        wsP.Cells(30, c).NumberFormat = "0%"
        wsP.Cells(31, c).NumberFormat = "0%"
        For r = 32 To 42
            wsP.Cells(r, c).NumberFormat = "$#,##0"
        Next r
        wsP.Cells(43, c).NumberFormat = "$0.000"
        wsP.Cells(44, c).NumberFormat = "$0.000"
    Next c

    wsP.Columns("A").ColumnWidth = 40
    wsP.Range("B:AK").ColumnWidth = 11

    ' ========================================================================
    ' HOJA 3: RESUMEN
    ' ========================================================================
    wsR.Range("A1").Value = "RESUMEN ANUAL — 3 AÑOS"
    wsR.Range("A1").Font.Bold = True
    wsR.Range("A1").Font.Size = 14

    wsR.Range("A3").Value = "RESULTADOS ANUALES (según SUPUESTOS actuales)"
    wsR.Range("A3").Font.Bold = True

    wsR.Range("A4").Value = "Métrica"
    wsR.Range("B4").Value = "Año 1"
    wsR.Range("C4").Value = "Año 2"
    wsR.Range("D4").Value = "Año 3"
    wsR.Range("A4:D4").Font.Bold = True
    wsR.Range("A4:D4").Interior.Color = RGB(31, 78, 121)
    wsR.Range("A4:D4").Font.Color = RGB(255, 255, 255)

    Dim filasResumen As Variant
    filasResumen = Array( _
        Array("Horas producidas", "7", "#,##0"), _
        Array("Ingresos totales", "17", "$#,##0"), _
        Array("Costo agentes", "AGENTES", "$#,##0"), _
        Array("Overhead total", "29", "$#,##0"), _
        Array("Utilidad proyecto", "41", "$#,##0"), _
        Array("Utilidad USUARIO", "40", "$#,##0"), _
        Array("Utilidad inversionista", "39", "$#,##0"), _
        Array("Margen por hora — usuario", "MH", "$0.000"), _
        Array("Agentes promedio", "4", "0"), _
        Array("Agentes fin de año", "FIN", "0"), _
        Array("Utilidad usuario — ultimo mes", "UM", "$#,##0"), _
        Array("Anualizado (ultimo mes x 12)", "AN", "$#,##0") _
    )
    For r = 5 To 16
        wsR.Range("A" & r).Value = filasResumen(r - 5)(0)
        wsR.Range("A" & r).Font.Bold = (r = 10)
        Select Case filasResumen(r - 5)(1)
            Case "AGENTES"
                wsR.Range("B" & r).Formula = "=SUM(PROYECCION!B19:M19)+SUM(PROYECCION!B20:M20)+SUM(PROYECCION!B21:M21)"
                wsR.Range("C" & r).Formula = "=SUM(PROYECCION!N19:Y19)+SUM(PROYECCION!N20:Y20)+SUM(PROYECCION!N21:Y21)"
                wsR.Range("D" & r).Formula = "=SUM(PROYECCION!Z19:AK19)+SUM(PROYECCION!Z20:AK20)+SUM(PROYECCION!Z21:AK21)"
            Case "MH"
                wsR.Range("B" & r).Formula = "=B10/B5"
                wsR.Range("C" & r).Formula = "=C10/C5"
                wsR.Range("D" & r).Formula = "=D10/D5"
            Case "FIN"
                wsR.Range("B" & r).Formula = "=PROYECCION!M4"
                wsR.Range("C" & r).Formula = "=PROYECCION!Y4"
                wsR.Range("D" & r).Formula = "=PROYECCION!AK4"
            Case "UM"
                wsR.Range("B" & r).Formula = "=PROYECCION!M40"
                wsR.Range("C" & r).Formula = "=PROYECCION!Y40"
                wsR.Range("D" & r).Formula = "=PROYECCION!AK40"
            Case "AN"
                wsR.Range("B" & r).Formula = "=B15*12"
                wsR.Range("C" & r).Formula = "=C15*12"
                wsR.Range("D" & r).Formula = "=D15*12"
            Case Else
                wsR.Range("B" & r).Formula = "=SUM(PROYECCION!B" & filasResumen(r - 5)(1) & ":M" & filasResumen(r - 5)(1) & ")"
                wsR.Range("C" & r).Formula = "=SUM(PROYECCION!N" & filasResumen(r - 5)(1) & ":Y" & filasResumen(r - 5)(1) & ")"
                wsR.Range("D" & r).Formula = "=SUM(PROYECCION!Z" & filasResumen(r - 5)(1) & ":AK" & filasResumen(r - 5)(1) & ")"
        End Select
        wsR.Range("B" & r).NumberFormat = filasResumen(r - 5)(2)
        wsR.Range("C" & r).NumberFormat = filasResumen(r - 5)(2)
        wsR.Range("D" & r).NumberFormat = filasResumen(r - 5)(2)
    Next r

    ' KPIs
    wsR.Range("A18").Value = "KPIs CLAVE"
    wsR.Range("A18").Font.Bold = True
    wsR.Range("A19").Value = "Ingresos por hora (blended)"
    wsR.Range("A20").Value = "Costo agentes por hora"
    wsR.Range("A21").Value = "Overhead por hora"
    wsR.Range("A22").Value = "Utilidad usuario por hora"
    wsR.Range("A23").Value = "Horas por agente al año"
    wsR.Range("B19").Formula = "=B6/B5"
    wsR.Range("C19").Formula = "=C6/C5"
    wsR.Range("D19").Formula = "=D6/D5"
    wsR.Range("B20").Formula = "=B7/B5"
    wsR.Range("C20").Formula = "=C7/C5"
    wsR.Range("D20").Formula = "=D7/D5"
    wsR.Range("B21").Formula = "=B8/B5"
    wsR.Range("C21").Formula = "=C8/C5"
    wsR.Range("D21").Formula = "=D8/D5"
    wsR.Range("B22").Formula = "=B10/B5"
    wsR.Range("C22").Formula = "=C10/C5"
    wsR.Range("D22").Formula = "=D10/D5"
    wsR.Range("B23").Formula = "=B5/B13"
    wsR.Range("C23").Formula = "=C5/C13"
    wsR.Range("D23").Formula = "=D5/D13"
    For r = 19 To 22
        wsR.Range("B" & r).NumberFormat = "$0.00"
        wsR.Range("C" & r).NumberFormat = "$0.00"
        wsR.Range("D" & r).NumberFormat = "$0.00"
    Next r
    wsR.Range("B23").NumberFormat = "#,##0"
    wsR.Range("C23").NumberFormat = "#,##0"
    wsR.Range("D23").NumberFormat = "#,##0"

    ' Auxiliares
    wsR.Range("A26").Value = "Auxiliar — overhead por hora (regimen, mes 36)"
    wsR.Range("B26").Formula = "=PROYECCION!$AK$29/PROYECCION!$AK$7"
    wsR.Range("B26").NumberFormat = "$0.000"
    wsR.Range("A27").Value = "Auxiliar — margen bruto C2 por hora (regimen)"
    wsR.Range("B27").Formula = "=(SUPUESTOS!$B$7-(SUPUESTOS!$B$9+SUPUESTOS!$B$10*SUPUESTOS!$B$11)-(SUPUESTOS!$B$12+SUPUESTOS!$B$13)-$B$26)"
    wsR.Range("B27").NumberFormat = "$0.000"

    ' Sensibilidad 1
    wsR.Range("A30").Value = "SENSIBILIDAD 1 — Utilidad USUARIO por hora en Cliente 2 (tarifa x pago de agente)"
    wsR.Range("A30").Font.Bold = True
    wsR.Range("A31").Value = "Tarifa C2 (abajo) / Pago agente (derecha) ->"
    wsR.Range("B31").Value = 4.5
    wsR.Range("C31").Value = 5
    wsR.Range("D31").Value = 5.5
    wsR.Range("A31:D31").Font.Bold = True
    wsR.Range("A32").Value = 6.5
    wsR.Range("A33").Value = 7
    wsR.Range("A34").Value = 7.5
    wsR.Range("A32:A34").Font.Bold = True
    For r = 32 To 34
        For c = 2 To 4
            wsR.Cells(r, c).Formula = "=($A" & r & "-" & Chr(64 + c) & "$31-(SUPUESTOS!$B$12+SUPUESTOS!$B$13)-$B$26)*(1-SUPUESTOS!$B$25)"
            wsR.Cells(r, c).NumberFormat = "$0.000"
        Next c
    Next r

    ' Sensibilidad 2
    wsR.Range("A37").Value = "SENSIBILIDAD 2 — Utilidad USUARIO mensual en regimen segun horas de Cliente 2"
    wsR.Range("A37").Font.Bold = True
    wsR.Range("A38").Value = "Horas C2 / mes"
    wsR.Range("B38").Value = "Utilidad usuario / mes"
    wsR.Range("C38").Value = "Anualizado"
    wsR.Range("A38:C38").Font.Bold = True
    wsR.Range("A39").Value = 2000
    wsR.Range("A40").Value = 3000
    wsR.Range("A41").Value = 4000
    wsR.Range("A42").Value = 5000
    For r = 39 To 42
        wsR.Range("B" & r).Formula = "=$B$27*A" & r & "*(1-SUPUESTOS!$B$25)+PROYECCION!$AK$36+PROYECCION!$AK$38"
        wsR.Range("C" & r).Formula = "=B" & r & "*12"
        wsR.Range("B" & r).NumberFormat = "$#,##0"
        wsR.Range("C" & r).NumberFormat = "$#,##0"
    Next r

    wsR.Range("A44").Value = "NOTA: las sensibilidades usan el regimen del mes 36 (overhead por hora y margenes de C1/C3 de ese mes)."
    wsR.Range("A44").Font.Italic = True
    wsR.Range("A45").Value = "El split 55/45 aplica SOLO a Cliente 2. C1 y C3 son 100% del usuario."
    wsR.Range("A45").Font.Italic = True

    wsR.Columns("A").ColumnWidth = 44
    wsR.Columns("B").ColumnWidth = 16
    wsR.Columns("C").ColumnWidth = 16
    wsR.Columns("D").ColumnWidth = 16

    ' --- vista final ---
    wsP.Activate
    wsP.Range("B4").Select
    ActiveWindow.FreezePanes = False
    ActiveWindow.FreezePanes = True

    Application.ScreenUpdating = True
    MsgBox "Modelo creado: SUPUESTOS + PROYECCION (36 meses) + RESUMEN." & vbCrLf & _
           "Edita las celdas amarillas de SUPUESTOS para probar escenarios.", vbInformation, "ByP Solutions BPO"

End Sub
