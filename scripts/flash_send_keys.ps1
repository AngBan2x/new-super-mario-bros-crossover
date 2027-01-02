param([string[]]$Keys=@('X'),[int]$HoldMs=4000,[string]$WindowTitlePattern='Adobe Flash Player 32')
$ErrorActionPreference='Stop'
$Keys=@($Keys|ForEach-Object{$_ -split ','})
if($HoldMs -lt 1 -or $HoldMs -gt 60000){throw 'HoldMs must be 1..60000'}
$virtualKeys=@{X=0x58;Z=0x5A;LEFT=0x25;UP=0x26;RIGHT=0x27;DOWN=0x28;SPACE=0x20;ENTER=0x0D;SHIFT=0x10;CTRL=0x11;ALT=0x12}
foreach($key in $Keys){if(-not $virtualKeys.ContainsKey($key.ToUpperInvariant())){throw "Unsupported key $key"}}
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class FlashInputNative {
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
$p=Get-Process|Where-Object{$_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -match $WindowTitlePattern}|Select-Object -First 1
if(-not $p){throw "No visible Flash window matched $WindowTitlePattern"}
[void][FlashInputNative]::SetForegroundWindow($p.MainWindowHandle)
Start-Sleep -Milliseconds 250
foreach($key in $Keys){$vk=[byte]$virtualKeys[$key.ToUpperInvariant()];$down=$false;try{[FlashInputNative]::keybd_event($vk,0,0,[UIntPtr]::Zero);$down=$true;Write-Output "KEY_DOWN $key hold=$HoldMs ms";Start-Sleep -Milliseconds $HoldMs}finally{if($down){[FlashInputNative]::keybd_event($vk,0,2,[UIntPtr]::Zero);Write-Output "KEY_UP $key"}};Start-Sleep -Milliseconds 150}
