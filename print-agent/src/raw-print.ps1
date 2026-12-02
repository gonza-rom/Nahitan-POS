param(
  [Parameter(Mandatory = $true)][string]$PrinterName,
  [Parameter(Mandatory = $true)][string]$Path
)
# Envía bytes crudos (ESC/POS) a una impresora de Windows sin pasar por el driver gráfico.
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class RawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
  }
  [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern bool OpenPrinter(string name, out IntPtr h, IntPtr defaults);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern int StartDocPrinter(IntPtr h, int level, [In] DOCINFO di);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)]
  static extern bool WritePrinter(IntPtr h, byte[] buf, int count, out int written);

  static Win32Exception Err(string what) {
    return new Win32Exception(Marshal.GetLastWin32Error(), what);
  }

  public static void Send(string printer, byte[] data) {
    IntPtr h;
    if (!OpenPrinter(printer, out h, IntPtr.Zero)) throw Err("No se pudo abrir la impresora '" + printer + "'");
    try {
      var di = new DOCINFO { pDocName = "Ticket POS", pDataType = "RAW" };
      if (StartDocPrinter(h, 1, di) == 0) throw Err("StartDocPrinter");
      try {
        if (!StartPagePrinter(h)) throw Err("StartPagePrinter");
        int written;
        if (!WritePrinter(h, data, data.Length, out written)) throw Err("WritePrinter");
        if (written != data.Length) throw new Exception("Se escribieron " + written + " de " + data.Length + " bytes");
        EndPagePrinter(h);
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
'@

try {
  [RawPrinter]::Send($PrinterName, [IO.File]::ReadAllBytes($Path))
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
