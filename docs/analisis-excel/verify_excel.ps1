$ErrorActionPreference = 'Stop'
$out = $PSScriptRoot
$excel = $null
$book = $null
$results = [System.Collections.Generic.List[object]]::new()

function Check-Cell($name, $sheet, $address, $expected, $tolerance = 0.000001) {
    $actual = $sheet.Range($address).Value2
    $pass = if ($expected -is [string]) { $actual -ceq $expected } else {
        $null -ne $actual -and [Math]::Abs([double]$actual - [double]$expected) -le $tolerance
    }
    $results.Add([pscustomobject]@{
        test = $name; sheet = $sheet.Name; cell = $address
        expected = $expected; actual = $actual; passed = $pass
    })
}

try {
    $excel = New-Object -ComObject Excel.Application
    $excel.Visible = $false
    $excel.DisplayAlerts = $false
    $excel.EnableEvents = $false
    $excel.AutomationSecurity = 3
    $version = $excel.Version
    $baseline = @()
    foreach ($auditFile in Get-ChildItem $out -Filter '*.audit.json') {
        $audit = Get-Content $auditFile.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
        $book = $excel.Workbooks.Open($audit.path, 0, $true)
        $excel.CalculateFullRebuild()
        $sheets = @()
        foreach ($sheetAudit in $audit.sheets) {
            $sheet = $book.Worksheets.Item($sheetAudit.name)
            $range = $sheet.UsedRange
            $matrix = $range.Value2
            $rows = $range.Rows.Count
            $cols = $range.Columns.Count
            $values = @()
            for ($r = 1; $r -le $rows; $r++) {
                for ($c = 1; $c -le $cols; $c++) {
                    $value = $matrix[$r, $c]
                    if ($null -ne $value) {
                        $values += [pscustomobject]@{
                            row = $r + $range.Row - 1; column = $c + $range.Column - 1; value = $value
                        }
                    }
                }
            }
            $sheets += [pscustomobject]@{name = $sheet.Name; values = $values}
        }
        $baseline += [pscustomobject]@{path = $audit.path; sheets = $sheets}

        if ($auditFile.Name -like 'Upah-*') {
            $inputSheet = $book.Worksheets.Item('Input Karyawan')
            $pay = $book.Worksheets.Item('Cek Posisi Gaji')
            $jobs = $book.Worksheets.Item('Evaluasi Jabatan')
            $structure = $book.Worksheets.Item('Struktur Upah')
            $sim = $book.Worksheets.Item('Simulasi UMK')
            Check-Cell 'baseline-score-support' $jobs 'I6' 165
            Check-Cell 'baseline-score-head' $jobs 'I10' 435
            Check-Cell 'baseline-grade-support' $jobs 'J6' 'I'
            Check-Cell 'baseline-grade-head' $jobs 'J10' 'V'
            Check-Cell 'baseline-grade-V-min' $structure 'C10' 10368000
            Check-Cell 'baseline-grade-V-max' $structure 'D10' 14515200
            Check-Cell 'baseline-pay-A' $pay 'H6' 5600000
            Check-Cell 'baseline-status-A' $pay 'J6' 'DI BAWAH SKALA'
            Check-Cell 'baseline-status-B' $pay 'J7' 'SESUAI'
            Check-Cell 'baseline-status-D' $pay 'J9' 'DI ATAS RENTANG'
            $inputSheet.Range('F6').Value2 = 3.0
            $inputSheet.Range('G6').Value2 = 'S1'
            $excel.CalculateFullRebuild()
            Check-Cell 'same-job-S1-three-years' $pay 'H6' 6100000
            $inputSheet.Range('F6').Value2 = 20.0
            $excel.CalculateFullRebuild()
            Check-Cell 'tenure-over-ten-capped' $pay 'H6' 7000000
            $inputSheet.Range('H6').Value2 = 7000000.0
            $excel.CalculateFullRebuild()
            Check-Cell 'salary-at-maximum' $pay 'J6' 'SESUAI'
            $inputSheet.Range('H6').Value2 = 7000001.0
            $excel.CalculateFullRebuild()
            Check-Cell 'salary-one-above-maximum' $pay 'J6' 'DI ATAS RENTANG'
            $inputSheet.Range('F6').Value2 = 0.0
            $inputSheet.Range('G6').Value2 = 'S2'
            $excel.CalculateFullRebuild()
            Check-Cell 'unsupported-education-falls-back-SMA' $pay 'H6' 5000000
            $inputSheet.Range('F6').Value2 = -1.0
            $excel.CalculateFullRebuild()
            Check-Cell 'negative-tenure-produces-below-minimum' $pay 'H6' 4800000
            $inputSheet.Range('D6').Value2 = 'UNKNOWN_JOB'
            $excel.CalculateFullRebuild()
            Check-Cell 'unknown-job-explicit-input-error' $inputSheet 'E6' 'JABATAN TIDAK ADA'
            Check-Cell 'unknown-job-hides-pay-status' $pay 'J6' ''
            $weights = $book.Worksheets.Item('Bobot Faktor')
            $weights.Unprotect()
            $jobs.Unprotect()
            # Isolate exact grade boundaries with a one-factor weight configuration.
            $weights.Range('D6').Value2 = 1.0
            $weights.Range('D7:D10').Value2 = 0.0
            foreach ($score in @(99,100,180,181,260,261,340,341,420,421,500,501)) {
                $jobs.Range('D6').Value2 = [double]$score / 100
                $excel.CalculateFullRebuild()
                $expected = if ($score -lt 100 -or $score -gt 500) {'DI LUAR 100-500'}
                    elseif ($score -le 180) {'I'} elseif ($score -le 260) {'II'}
                    elseif ($score -le 340) {'III'} elseif ($score -le 420) {'IV'} else {'V'}
                Check-Cell "grade-boundary-$score" $jobs 'J6' $expected
            }
        } else {
            $form = $book.Worksheets.Item('Formulir Manpower 2027')
            $projection = $book.Worksheets.Item('Proyeksi Bulanan 2027')
            $hidden = $book.Worksheets.Item('Sheet1')
            $results.Add([pscustomobject]@{
                test = 'hidden-M7-runtime-observation'; actual = $hidden.Range('M7').Text
                formula = $hidden.Range('M7').Formula; kind = 'observation'
            })
            $form.Range('C7').Value2 = 8.0
            $form.Range('C8').Value2 = 4.0
            $form.Range('C10').Value2 = 0.8
            $form.Range('C11').Value2 = 0.1
            foreach ($r in @(15,16)) {
                $form.Range("C$r").Value2 = "Probe-$r"
                $form.Range("D$r").Value2 = 'Kontinu'
                $form.Range("E$r").Value2 = 'Full-time'
                $form.Range("F$r").Value2 = 'Senior/Specialist'
                $form.Range("G$r").Value2 = 'Tidak'
                $form.Range("H$r").Value2 = 1.0
                $form.Range("I$r").Value2 = 10.0
                $form.Range("J$r").Value2 = 1.0
                $form.Range("K$r").Value2 = 12.0
                $form.Range("L$r").Value2 = 1.0
            }
            $excel.CalculateFullRebuild()
            Check-Cell 'capacity-FT' $form 'Q15' 134.4
            Check-Cell 'two-tasks-form-rounds-separately' $form 'S31' 2
            Check-Cell 'two-tasks-monthly-pools-hours' $projection 'D37' 1
            $form.Range('F15').Value2 = 'Junior/Supporting'
            $form.Range('G15').Value2 = 'Ya'
            $excel.CalculateFullRebuild()
            Check-Cell 'junior-with-buffer-hours' $form 'P15' (10 / 0.6 * 1.1)
            $form.Range('J15').Value2 = 2.0
            $form.Range('K15').Value2 = 8.0
            $form.Range('L15').Value2 = 3.0
            $excel.CalculateFullRebuild()
            Check-Cell 'periodic-Jan-inactive' $projection 'D13' 0
            Check-Cell 'periodic-Feb-active' $projection 'E13' (10 / 0.6 * 1.1)
            Check-Cell 'periodic-Mar-inactive' $projection 'F13' 0
            Check-Cell 'periodic-May-active' $projection 'H13' (10 / 0.6 * 1.1)
            Check-Cell 'periodic-Aug-active' $projection 'K13' (10 / 0.6 * 1.1)
            Check-Cell 'periodic-Nov-after-end' $projection 'N13' 0
            $form.Range('E15').Value2 = 'Part-time'
            $excel.CalculateFullRebuild()
            Check-Cell 'capacity-PT' $form 'Q15' 67.2
            $form.Range('C10').Value2 = 0.0
            $excel.CalculateFullRebuild()
            Check-Cell 'zero-capacity-hidden-as-zero-demand-form' $form 'R15' 0
            Check-Cell 'zero-capacity-hidden-as-zero-demand-monthly' $projection 'E36' 0
        }
        $book.Close($false)
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($book)
        $book = $null
    }
    [pscustomobject]@{excel_version = $version; mode = 'read-only source, in-memory edits, no save'; workbooks = $baseline} |
        ConvertTo-Json -Depth 15 | Set-Content "$out\excel-recalculated-baseline.json" -Encoding UTF8
    $results | ConvertTo-Json -Depth 10 | Set-Content "$out\excel-probes.json" -Encoding UTF8
    $failed = @($results | Where-Object { $_.PSObject.Properties.Name -contains 'passed' -and -not $_.passed })
    Write-Output "Excel $version; checks: $(@($results | Where-Object { $_.PSObject.Properties.Name -contains 'passed' }).Count); failed: $($failed.Count)"
    $failed | ConvertTo-Json -Depth 5
} finally {
    if ($null -ne $book) { $book.Close($false) }
    if ($null -ne $excel) {
        $excel.Quit()
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($excel)
    }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
}
