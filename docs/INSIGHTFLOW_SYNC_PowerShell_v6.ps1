# ============================================================================
# 🚀 INSIGHTFLOW SYNC - v6 (Compatible con App Script v6.3 + Frontend)
# ============================================================================
# Query blindada (REPLACE en textos) para evitar falsos positivos de "Z000 MODIFICADA".
# Genera id_unico igual que el backend: CodPedido-Item-CodArticulo-CodColorCorto

$fechaInicio = "01/01/2026"
$fechaFin = "28/02/2026"
$SUPABASE_URL = "https://bsfyfdualztzcwowhnfu.supabase.co"
$SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJzZnlmZHVhbHp0emN3b3dobmZ1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ5MDI2NTYsImV4cCI6MjA5MDQ3ODY1Nn0.zgyr79k73G2CwQke1Ds1ZNDsrw336Mh489JL8GZPBYk"
$ENDPOINT = "$SUPABASE_URL/rest/v1/maestro_pedidos"

$serverIP = "10.9.1.250"
$database = "TEXCORP"
$username = "USR_LOGIN"
$password = "LOGINSISTEMA"
$connectionString = "Server=$serverIP;Database=$database;User Id=$username;Password=$password;"

# Opcional: carpeta para backup CSV
$carpetaSalida = Join-Path $env:USERPROFILE "Downloads"

Write-Host "`n🚀 INSIGHTFLOW SYNC v6`n" -ForegroundColor Cyan

$fechaInicioDate = [DateTime]::ParseExact($fechaInicio, "dd/MM/yyyy", $null)
$fechaFinDate = [DateTime]::ParseExact($fechaFin, "dd/MM/yyyy", $null)
$fechaInicioSQL = $fechaInicioDate.ToString("yyyyMMdd")
$fechaFinSQL = $fechaFinDate.ToString("yyyyMMdd")

Write-Host "📅 Periodo: $fechaInicio al $fechaFin`n" -ForegroundColor Yellow

$connection = New-Object System.Data.SqlClient.SqlConnection($connectionString)
$connection.Open()

# ============================================================================
# QUERY BLINDADA: REPLACE en textos para no disparar "cambio crítico" en sync
# ============================================================================
$query = @"
SELECT 
    c.CodPedido,
    CONVERT(VARCHAR(10), c.FecPedido, 103) as Fecha,
    CONVERT(VARCHAR(8), c.FecPedido, 108) as Hora,
    c.codigocliente as CodCliente,
    REPLACE(REPLACE(ISNULL(cli.APP_CLIE, ''), CHAR(13), ' '), CHAR(10), ' ') as NombreCliente,
    c.CodigoVendedor as CodVendedor,
    REPLACE(REPLACE(ISNULL(vend.NOM_VEND, ''), CHAR(13), ' '), CHAR(10), ' ') as NombreVendedor,
    c.TipoTela,
    c.TipoMercado,
    c.Estado as EstadoPedido,
    REPLACE(REPLACE(ISNULL(c.Observacion, ''), CHAR(13), ' '), CHAR(10), ' ') as ObservacionPedido,
    d.Item,
    d.NumeroArticulo,
    d.CodArticulo,
    REPLACE(REPLACE(ISNULL(spt_art.Descripcion, 
            (SELECT TOP 1 DES_ARTI FROM TMARTICULO WHERE COD_ARTI = d.CodArticulo)), ''), CHAR(13), ' '), CHAR(10), ' ') as DesArticulo,
    REPLACE(REPLACE(ISNULL(spt_art.DesComercial, ''), CHAR(13), ' '), CHAR(10), ' ') as DesComercial,
    d.CodigoColor as CodColorCorto,
    ISNULL(spt_col.ScodColor, '') as CodColorLargo,
    REPLACE(REPLACE(ISNULL(spt_col.DesColor, ''), CHAR(13), ' '), CHAR(10), ' ') as NombreColor,
    REPLACE(REPLACE(ISNULL(d.Combina, ''), CHAR(13), ' '), CHAR(10), ' ') as Combinacion,
    ISNULL(d.CodAcabado, '') as CodAcabado,
    ISNULL(d.CodUso, '') as CodUso,
    CAST(ISNULL(d.Ancho, 0) AS DECIMAL(18,2)) as Ancho,
    CAST(ISNULL(d.Metros, 0) AS DECIMAL(18,2)) as Metros,
    ISNULL(d.Tipotenido, '') as TipoTenido,
    CONVERT(VARCHAR(10), d.FechaSolicitud, 103) as FechaSolicitud,
    CONVERT(VARCHAR(10), d.FechaPrograma, 103) as FechaPrograma,
    CONVERT(VARCHAR(10), d.FechaDespacho, 103) as FechaDespacho,
    CAST(ISNULL(d.precio, 0) AS DECIMAL(18,2)) as Precio,
    CAST(ISNULL(d.Metros, 0) * ISNULL(d.precio, 0) AS DECIMAL(18,2)) as Valor,
    d.Estado as EstadoItem,
    REPLACE(REPLACE(ISNULL(d.Observ, ''), CHAR(13), ' '), CHAR(10), ' ') as ObservacionItem
FROM [dbo].[spt_PedidoComercial] c
INNER JOIN [dbo].[spt_PedidoComercial_Detalle] d 
    ON c.CodEmpresa = d.CodEmpresa 
    AND c.CodPedido = d.CodPedido
    AND d.Estado = '1'
LEFT JOIN [dbo].[TMCLIENTE] cli 
    ON c.codigocliente = cli.COD_CLIE
LEFT JOIN [dbo].[TMVENDEDORES] vend 
    ON c.CodigoVendedor = vend.COD_VEND
LEFT JOIN [dbo].[SPT_Color] spt_col
    ON d.CodigoColor = spt_col.CodigoColor
    AND c.CodEmpresa = spt_col.CodigoEmpresa
LEFT JOIN [dbo].[SPT_Articulo] spt_art
    ON d.NumeroArticulo = spt_art.NumeroArticulo
    AND c.CodEmpresa = spt_art.CodigoEmpresa
WHERE c.FecPedido >= '$fechaInicioSQL'
  AND c.FecPedido < DATEADD(day, 1, '$fechaFinSQL')
  AND c.Estado = '1'
ORDER BY c.FecPedido DESC, c.CodPedido, d.Item
"@

Write-Host "⏳ Consultando base de datos..." -ForegroundColor Yellow

$cmd = New-Object System.Data.SqlClient.SqlCommand($query, $connection)
$cmd.CommandTimeout = 300
$adapter = New-Object System.Data.SqlClient.SqlDataAdapter($cmd)
$table = New-Object System.Data.DataTable
$adapter.Fill($table) | Out-Null
$connection.Close()

if ($table.Rows.Count -eq 0) {
    Write-Host "❌ No hay pedidos en el periodo." -ForegroundColor Red
    Read-Host "Presiona Enter para cerrar"
    exit
}

Write-Host "✅ $($table.Rows.Count) registros encontrados`n" -ForegroundColor Green

# Respaldo CSV (opcional)
$nombreArchivo = "Pedidos_Backup_$(Get-Date -Format 'yyyyMMdd_HHmmss').csv"
$ArchivoSalida = Join-Path $carpetaSalida $nombreArchivo
Write-Host "💾 Respaldo: $ArchivoSalida" -ForegroundColor Gray
$table | Export-Csv -Path $ArchivoSalida -NoTypeInformation -Encoding UTF8 -Delimiter ";"

# Preparar payload (id_unico = CodPedido-Item-CodArticulo-CodColorCorto, igual que App Script)
Write-Host "🔧 Preparando datos..." -ForegroundColor Yellow
$pedidos = @()
foreach ($row in $table.Rows) {
    $obj = @{}
    foreach ($column in $table.Columns) {
        $val = $row[$column.ColumnName]
        if ($val -is [DBNull]) { $val = "" }
        else { $val = [string]$val }
        $obj[$column.ColumnName] = $val
    }
    $codPed = ($obj["CodPedido"] -replace '/', '-')
    $item = $obj["Item"]
    $art = $obj["CodArticulo"]
    $col = $obj["CodColorCorto"]
    $obj["id_unico"] = "$codPed-$item-$art-$col"
    $pedidoSupabase = @{
        id_unico = $obj["id_unico"]
        cod_pedido = $obj["CodPedido"]
        fecha = $obj["Fecha"]
        hora = $obj["Hora"]
        cod_cliente = ($obj["CodCliente"] -replace "^'", "")
        nombre_cliente = $obj["NombreCliente"]
        cod_vendedor = ($obj["CodVendedor"] -replace "^'", "")
        nombre_vendedor = $obj["NombreVendedor"]
        tipo_tela = $obj["TipoTela"]
        tipo_mercado = $obj["TipoMercado"]
        estado_pedido = ($obj["EstadoPedido"] -replace "^'", "")
        observacion_pedido = $obj["ObservacionPedido"]
        item = ($obj["Item"] -replace "^'", "")
        numero_articulo = ($obj["NumeroArticulo"] -replace "^'", "")
        cod_articulo = ($obj["CodArticulo"] -replace "^'", "")
        des_articulo = $obj["DesArticulo"]
        cod_color_largo = ($obj["CodColorLargo"] -replace "^'", "")
        nombre_color = $obj["NombreColor"]
        combinacion = ($obj["Combinacion"] -replace "^'", "")
        cod_acabado = ($obj["CodAcabado"] -replace "^'", "")
        cod_uso = ($obj["CodUso"] -replace "^'", "")
        ancho = $obj["Ancho"]
        metros = $obj["Metros"]
        tipo_tenido = $obj["TipoTenido"]
        fecha_solicitud = $obj["FechaSolicitud"]
        fecha_programa = $obj["FechaPrograma"]
        fecha_despacho = $obj["FechaDespacho"]
        precio = $obj["Precio"]
        valor = $obj["Valor"]
        estado_item = ($obj["EstadoItem"] -replace "^'", "")
        observacion_item = $obj["ObservacionItem"]
        estado_erp = "ACTIVO"
        fecha_ultimo_sync = (Get-Date -Format "dd/MM/yyyy HH:mm:ss")
    }
    $pedidos += $pedidoSupabase
}

Write-Host "📤 Enviando $($pedidos.Count) registros a Supabase..." -ForegroundColor Yellow

$headers = @{
    "apikey" = $SUPABASE_KEY
    "Authorization" = "Bearer $SUPABASE_KEY"
    "Content-Type" = "application/json; charset=utf-8"
    "Prefer" = "resolution=merge-duplicates"
}

$tamLote = 50
$total = $pedidos.Count
$sincronizados = 0
$errores = 0

for ($i = 0; $i -lt $total; $i += $tamLote) {
    $fin = [Math]::Min($i + $tamLote - 1, $total - 1)
    $lote = $pedidos[$i..$fin]
    $loteNum = [Math]::Floor($i / $tamLote) + 1
    try {
        $body = $lote | ConvertTo-Json -Depth 10 -Compress
        Invoke-RestMethod -Uri $ENDPOINT -Method POST -Headers $headers -Body $body -TimeoutSec 60 | Out-Null
        $sincronizados += $lote.Count
        Write-Host "  ✅ Lote $loteNum`: $($lote.Count) registros ($sincronizados/$total)" -ForegroundColor DarkCyan
    } catch {
        $errores += $lote.Count
        Write-Host "  ❌ Error lote $loteNum`: $_" -ForegroundColor Red
    }
}

Write-Host "`n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Green
Write-Host "✅ SYNC COMPLETADO" -ForegroundColor White -BackgroundColor DarkGreen
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Green
Write-Host "📊 Total ERP     : $total" -ForegroundColor Cyan
Write-Host "✅ Sincronizados : $sincronizados" -ForegroundColor Green
if ($errores -gt 0) { Write-Host "❌ Con errores   : $errores" -ForegroundColor Red }
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`n" -ForegroundColor Green

Read-Host "Presiona Enter para cerrar"
