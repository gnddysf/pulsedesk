# Lists the shell's desktop layers from front to back, marking the given window as "effects".
param([int64]$Handle)
$env:LIB = ''
Add-Type @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Desk {
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  static string Name(IntPtr h) { var s = new StringBuilder(99); GetClassName(h, s, 99); return s.ToString(); }
  public static string Stack(IntPtr h) {
    var parent = GetAncestor(h, 1);
    var names = new List<string>();
    for (var c = GetWindow(parent, 5); c != IntPtr.Zero; c = GetWindow(c, 2))
      if (IsWindowVisible(c)) names.Add(c == h ? "effects" : Name(c));
    return Name(parent) + ": " + String.Join(" > ", names);
  }
}
"@
[Desk]::Stack([IntPtr]$Handle)
