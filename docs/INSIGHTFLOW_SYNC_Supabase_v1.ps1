# ============================================================================
# 🚀 INSIGHTFLOW SYNC SUPABASE v1.0
# Reemplaza el envío a Google AppScript por Supabase REST API
# La lectura del ERP (SQL Server) es idéntica al script original v2.1
# El script original docs/INSIGHTFLOW_SYNC_PowerShell_v6.ps1 queda como backup
# ============================================================================

$fechaInicio = "01/01/2026"
$fechaFin    = "31/12/2100"

$SUPABASE_URL = "https://bsfyfdualztzcwowhnfu.supabase.co"
$SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJzZnlmZHVhbHp0emN3b3dobmZ1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ5MDI2NTYsImV4cCI6MjA5MDQ3ODY1Nn0.zgyr79k73G2CwQke1Ds1ZNDsrw336Mh489JL8GZPBYk"
$ENDPOINT     = "$SUPABASE_URL/rest/v1/maestro_pedidos"

$serverIP         = "10.9.1.250"
$database         = "TEXCORP"
$username         = "USR_LOGIN"
$password         = "LOGINSISTEMA"
$connectionString = "Server=$serverIP;Database=$database;User Id=$username;Password=$password;"

Write-Host "`n🚀 INSIGHTFLOW SYNC → SUPABASE v1.0`n" -ForegroundColor Cyan

$fechaInicioDate = [DateTime]::ParseExact($fechaInicio, "dd/MM/yyyy", $null)
$fechaFinDate    = [DateTime]::ParseExact($fechaFin,    "dd/MM/yyyy", $null)
$fechaInicioSQL  = $fechaInicioDate.ToString("yyyyMMdd")
$fechaFinSQL     = $fechaFinDate.ToString("yyyyMMdd")

Write-Host "📅 Periodo: $fechaInicio al $fechaFin`n" -ForegroundColor Yellow

$connection = New-Object System.Data.SqlClient.SqlConnection($connectionString)
$connection.Open()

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
    ISNULL(spt_art.Descripcion, 
           (SELECT TOP 1 DES_ARTI FROM TMARTICULO WHERE COD_ARTI = d.CodArticulo)
    ) as DesArticulo,
    ISNULL(spt_art.DesComercial, '') as DesComercial,
    d.CodigoColor as CodColorCorto,
    ISNULL(spt_col.ScodColor, '') as CodColorLargo,
    ISNULL(spt_col.DesColor, '') as NombreColor,
    ISNULL(d.Combina, '') as Combinacion,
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

Write-Host "⏳ Consultando ERP (SQL Server)..." -ForegroundColor Yellow

$cmd = New-Object System.Data.SqlClient.SqlCommand($query, $connection)
$cmd.CommandTimeout = 300
$adapter = New-Object System.Data.SqlClient.SqlDataAdapter($cmd)
$table   = New-Object System.Data.DataTable
$adapter.Fill($table) | Out-Null
$connection.Close()

Write-Host "✅ $($table.Rows.Count) registros encontrados en ERP`n" -ForegroundColor Green

if ($table.Rows.Count -eq 0) { Read-Host "Sin datos. Enter para salir"; exit }

# ============================================================================
# PREPARAR DATOS — mapeo PascalCase → snake_case para Supabase
# Se eliminan los apóstrofes de texto forzado (eran solo para Google Sheets)
# ============================================================================
Write-Host "🔧 Mapeando campos ERP → Supabase..." -ForegroundColor Yellow

$pedidos = @()
foreach ($row in $table.Rows) {

    # Leer todos los valores como string limpio (sin apóstrofe de Sheets)
    $get = { param($col)
        $v = $row[$col]
        if ($v -is [DBNull]) { return "" }
        return [string]$v
    }

    $codPed  = (& $get "CodPedido") -replace '/', '-'
    $item    = (& $get "Item").TrimStart("'")
    $art     = (& $get "CodArticulo").TrimStart("'")
    $col     = (& $get "CodColorCorto").TrimStart("'")
    $idUnico = "$codPed-$item-$art-$col"

    $pedidoSupabase = [ordered]@{
        id_unico           = $idUnico
        cod_pedido         = (& $get "CodPedido")
        fecha              = (& $get "Fecha")
        hora               = (& $get "Hora")
        cod_cliente        = (& $get "CodCliente").TrimStart("'")
        nombre_cliente     = (& $get "NombreCliente")
        cod_vendedor       = (& $get "CodVendedor").TrimStart("'")
        nombre_vendedor    = (& $get "NombreVendedor")
        tipo_tela          = (& $get "TipoTela")
        tipo_mercado       = (& $get "TipoMercado")
        estado_pedido      = (& $get "EstadoPedido").TrimStart("'")
        observacion_pedido = (& $get "ObservacionPedido")
        item               = $item
        numero_articulo    = (& $get "NumeroArticulo").TrimStart("'")
        cod_articulo       = $art
        des_articulo       = (& $get "DesArticulo")
        cod_color_largo    = (& $get "CodColorLargo").TrimStart("'")
        nombre_color       = (& $get "NombreColor")
        combinacion        = (& $get "Combinacion").TrimStart("'")
        cod_acabado        = (& $get "CodAcabado").TrimStart("'")
        cod_uso            = (& $get "CodUso").TrimStart("'")
        ancho              = (& $get "Ancho")
        metros             = (& $get "Metros")
        tipo_tenido        = (& $get "TipoTenido")
        fecha_solicitud    = (& $get "FechaSolicitud")
        fecha_programa     = (& $get "FechaPrograma")
        fecha_despacho     = (& $get "FechaDespacho")
        precio             = (& $get "Precio")
        valor              = (& $get "Valor")
        estado_item        = (& $get "EstadoItem").TrimStart("'")
        observacion_item   = (& $get "ObservacionItem")
        estado_erp         = "ACTIVO"
        fecha_ultimo_sync  = (Get-Date -Format "dd/MM/yyyy HH:mm:ss")
    }

    $pedidos += $pedidoSupabase
}

# ============================================================================
# ENVIAR A SUPABASE EN LOTES DE 50
# ============================================================================
Write-Host "📤 Enviando $($pedidos.Count) registros a Supabase..." -ForegroundColor Yellow

$headers = @{
    apikey        = $SUPABASE_KEY
    Authorization = "Bearer $SUPABASE_KEY"
    "Content-Type" = "application/json; charset=utf-8"
    Prefer        = "resolution=merge-duplicates"
}

$tamLote     = 50
$total       = $pedidos.Count
$sincronizados = 0
$errores     = 0

for ($i = 0; $i -lt $total; $i += $tamLote) {
    $fin  = [Math]::Min($i + $tamLote - 1, $total - 1)
    $lote = $pedidos[$i..$fin]

    try {
        $body = $lote | ConvertTo-Json -Depth 10 -Compress
        Invoke-RestMethod `
            -Uri      $ENDPOINT `
            -Method   POST `
            -Headers  $headers `
            -Body     $body `
            -TimeoutSec 60 | Out-Null

        $sincronizados += $lote.Count
        Write-Host "  ✅ Lote $([Math]::Floor($i/$tamLote)+1): $($lote.Count) registros (total: $sincronizados/$total)" -ForegroundColor DarkCyan
    }
    catch {
        $errores += $lote.Count
        Write-Host "  ❌ Error en lote $([Math]::Floor($i/$tamLote)+1): $_" -ForegroundColor Red
    }
}

Write-Host "`n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Green
Write-Host "✅ SYNC COMPLETADO" -ForegroundColor White -BackgroundColor DarkGreen
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Green
Write-Host "📊 Total ERP         : $total"          -ForegroundColor Cyan
Write-Host "✅ Sincronizados     : $sincronizados"   -ForegroundColor Green
if ($errores -gt 0) {
Write-Host "❌ Con errores       : $errores"         -ForegroundColor Red
}
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`n" -ForegroundColor Green

Read-Host "Presiona Enter para cerrar"
