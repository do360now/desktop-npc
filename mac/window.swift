// Ai-01's window helper for macOS (S19): prints one JSON line whenever the frontmost app
// or its front window's bounds change, checked every second. Same fields as the Windows
// helper in src/windows.js, without the title: window titles need Screen Recording
// permission on the Mac, so only the app name is sent. Coordinates are global points,
// top-left origin, as Electron's screen module uses.
import AppKit
import CoreGraphics
import Foundation

setvbuf(stdout, nil, _IOLBF, 0)

func esc(_ s: String) -> String {
  var out = ""
  for ch in s.unicodeScalars {
    switch ch {
    case "\"": out += "\\\""
    case "\\": out += "\\\\"
    default: out += ch.value < 0x20 ? " " : String(ch)
    }
  }
  return out
}

// The main screen's height flips Cocoa's bottom-left origin to the top-left one.
func flipped(_ r: NSRect) -> [Int] {
  let h = NSScreen.screens.first?.frame.height ?? 0
  return [Int(r.minX), Int(h - r.maxY), Int(r.width), Int(r.height)]
}

func frontWindowBounds(pid: pid_t) -> [Int]? {
  guard let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else { return nil }
  for w in list {
    guard (w[kCGWindowOwnerPID as String] as? pid_t) == pid, (w[kCGWindowLayer as String] as? Int) == 0,
          let b = w[kCGWindowBounds as String] as? [String: CGFloat] else { continue }
    return [Int(b["X"] ?? 0), Int(b["Y"] ?? 0), Int(b["Width"] ?? 0), Int(b["Height"] ?? 0)]
  }
  return nil
}

func monitorBounds(for b: [Int]) -> [Int] {
  let cx = CGFloat(b[0]) + CGFloat(b[2]) / 2, cy = CGFloat(b[1]) + CGFloat(b[3]) / 2
  for s in NSScreen.screens {
    let f = flipped(s.frame)
    if cx >= CGFloat(f[0]) && cx < CGFloat(f[0] + f[2]) && cy >= CGFloat(f[1]) && cy < CGFloat(f[1] + f[3]) { return f }
  }
  return flipped(NSScreen.main?.frame ?? .zero)
}

var last = ""
Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { _ in
  var line = "{\"none\":true}"
  if let app = NSWorkspace.shared.frontmostApplication, let b = frontWindowBounds(pid: app.processIdentifier) {
    let name = esc(app.localizedName ?? "")
    let exe = esc(app.executableURL?.lastPathComponent ?? "")
    let m = monitorBounds(for: b)
    line = "{\"pid\":\(app.processIdentifier),\"exe\":\"\(exe)\",\"app\":\"\(name)\",\"title\":\"\",\"cls\":\"\",\"min\":\(app.isHidden),\"bounds\":[\(b.map(String.init).joined(separator: ","))],\"monitor\":[\(m.map(String.init).joined(separator: ","))]}"
  }
  if line != last { print(line); last = line }
}
RunLoop.main.run()
