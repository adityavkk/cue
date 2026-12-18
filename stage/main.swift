import AppKit
import Carbon.HIToolbox
import Foundation
import IOKit.pwr_mgt
import Network
import QuartzCore
import Security
import UniformTypeIdentifiers
import WebKit

// MARK: - CLI Parsing & Display Identity

struct LaunchConfig {
    var targetURL: URL?
    var isLocalFile: Bool
    var readAccessDir: URL?
    var screenIndex: Int?
    var presenterMode: Bool
    var allowMenuHover: Bool
    var startWindowed: Bool
}

extension NSScreen {
    var displayID: CGDirectDisplayID? {
        (deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)
            .map { CGDirectDisplayID($0.uint32Value) }
    }
}

func printUsage() {
    let text = """
    Cue - Native macOS Keynote-grade stage presenter for HTML slide decks.

    Usage:
      cue [<url-or-html-file>] [options]
      cue check <deck.html> [options]    Run headless deck auditor (via mcp/bin/cue-check.mjs)
      (Run with no arguments or double-click Cue.app to open the GUI Launcher.)

    Options:
      --presenter         Open synced Presenter Console alongside Audience Stage
      --screen <index>    Place Audience Stage on a specific display (0, 1, ...)
      --allow-menu-hover  Allow macOS menu bar to appear on top-edge mouse hover
      --windowed          Start in a normal resizable window instead of Stage Lock
      --list-screens      Print available displays (with stable display IDs) and exit
      --help, -h          Show this help

    Controls while presenting:
      Hover top-right / Cmd+K   Show floating Stage Bar (works even over iframes)
      Cmd+L                     Open Deck Launcher (pick URL, file, screen, mode)
      Cmd+[ / Cmd+]             Previous / Next slide (escapes embedded iframes)
      l / d / h / i             Laser+fading ink / Pen / Highlighter / Spotlight (in-deck)
      1..4 / Cmd+Z / x          Ink color (when drawing) / Undo / Clear slide ink
      b or .                    Toggle black curtain (Logitech clicker compatible)
      Shift+C                   Copy current slide as 2x PNG
      Cmd+P                     Open / focus Presenter Console
      Cmd+Shift+F               Toggle zero-chrome Stage Lock vs. Windowed
      Cmd+D                     Move Stage to next display
      Cmd+R                     Reload deck
      Cmd+O                     Open current deck in default browser
      Cmd+Q                     Quit Cue

    Global live-demo overlay hotkeys (zero macOS permissions required):
      Ctrl+Option+L             Toggle click-through laser over any live demo
      Ctrl+Option+D             Toggle draw mode over live demo (Shift=arrow, Opt=box)
      Ctrl+Option+I             Toggle click-through spotlight over live demo
      Ctrl+Option+X             Clear live-demo overlay ink
      Ctrl+Option+B             Toggle native black curtain over live demo
      Ctrl+Option+Return        Dismiss overlay and return to Cue slides
    """
    fputs(text + "\n", stderr)
}

func resolveTarget(_ raw: String) -> (url: URL, isLocalFile: Bool, readAccessDir: URL?)? {
    let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else { return nil }
    if trimmed.hasPrefix("http://") || trimmed.hasPrefix("https://") {
        guard let url = URL(string: trimmed) else { return nil }
        return (url, false, nil)
    }
    let expanded = (trimmed as NSString).expandingTildeInPath
    let fileURL = URL(fileURLWithPath: expanded).standardizedFileURL
    var isDir: ObjCBool = false
    guard FileManager.default.fileExists(atPath: fileURL.path, isDirectory: &isDir) else {
        return nil
    }
    let resolvedFile = isDir.boolValue ? fileURL.appendingPathComponent("index.html") : fileURL
    guard FileManager.default.fileExists(atPath: resolvedFile.path) else {
        return nil
    }
    var accessDir = resolvedFile.deletingLastPathComponent()
    if let html = try? String(contentsOf: resolvedFile, encoding: .utf8),
       let regex = try? NSRegularExpression(pattern: #"(?:src|href|data-src)\s*=\s*["']((?:\.\./)+)"#, options: [.caseInsensitive]) {
        let ns = html as NSString
        var maxDepth = 0
        for m in regex.matches(in: html, range: NSRange(location: 0, length: ns.length)) {
            let prefix = ns.substring(with: m.range(at: 1))
            let depth = prefix.components(separatedBy: "../").count - 1
            if depth > maxDepth { maxDepth = depth }
        }
        for _ in 0..<min(maxDepth, 6) {
            let parent = accessDir.deletingLastPathComponent()
            if parent.path == accessDir.path || parent.path == "/" { break }
            accessDir = parent
        }
    }
    return (resolvedFile, true, accessDir)
}

func parseArgs() -> LaunchConfig? {
    // Strip macOS LaunchServices -psn_* argument when double-clicked from Finder/Spotlight
    let args = Array(CommandLine.arguments.dropFirst()).filter { !$0.hasPrefix("-psn_") }

    if args.contains("--help") || args.contains("-h") {
        printUsage()
        return nil
    }
    if args.contains("--list-screens") {
        _ = NSApplication.shared
        for (i, screen) in NSScreen.screens.enumerated() {
            let f = screen.frame
            let name = screen.localizedName.isEmpty ? "Display \(i + 1)" : screen.localizedName
            let primary = (i == 0) ? " [primary]" : ""
            let idStr = screen.displayID.map { " id=\($0)" } ?? ""
            let scale = String(format: "%.0fx", screen.backingScaleFactor)
            print("[\(i)] \(name): \(Int(f.width))x\(Int(f.height)) @\(scale) at (\(Int(f.origin.x)), \(Int(f.origin.y)))\(idStr)\(primary)")
        }
        return nil
    }

    var targetArg: String?
    var screenIndex: Int?
    var presenterMode = false
    var allowMenuHover = false
    var startWindowed = false

    var i = 0
    while i < args.count {
        let a = args[i]
        switch a {
        case "--presenter":
            presenterMode = true
        case "--allow-menu-hover":
            allowMenuHover = true
        case "--windowed":
            startWindowed = true
        case "--screen":
            if i + 1 < args.count, let idx = Int(args[i + 1]) {
                screenIndex = idx
                i += 1
            } else {
                fputs("error: --screen requires an integer index\n", stderr)
                exit(2)
            }
        default:
            if a.hasPrefix("-") {
                fputs("error: unknown option '\(a)'\n", stderr)
                exit(2)
            }
            if targetArg == nil {
                targetArg = a
            }
        }
        i += 1
    }

    // No target passed -> launch GUI Launcher window
    guard let rawTarget = targetArg else {
        return LaunchConfig(
            targetURL: nil,
            isLocalFile: false,
            readAccessDir: nil,
            screenIndex: screenIndex,
            presenterMode: presenterMode,
            allowMenuHover: allowMenuHover,
            startWindowed: startWindowed
        )
    }

    guard let resolved = resolveTarget(rawTarget) else {
        fputs("error: invalid URL or file not found: \(rawTarget)\n", stderr)
        exit(2)
    }

    return LaunchConfig(
        targetURL: resolved.url,
        isLocalFile: resolved.isLocalFile,
        readAccessDir: resolved.readAccessDir,
        screenIndex: screenIndex,
        presenterMode: presenterMode,
        allowMenuHover: allowMenuHover,
        startWindowed: startWindowed
    )
}

// MARK: - Stage Scene & Display Sleep Assertion

indirect enum StageScene: Equatable {
    case deck
    case external
    case curtain(over: StageScene)

    var baseScene: StageScene {
        switch self {
        case .curtain(let inner):
            return inner.baseScene
        default:
            return self
        }
    }

    var isCurtain: Bool {
        if case .curtain = self { return true }
        return false
    }
}

@MainActor
final class DisplayAwake {
    private var assertionID: IOPMAssertionID = 0

    func enable() {
        guard assertionID == 0 else { return }
        let res = IOPMAssertionCreateWithName(
            kIOPMAssertionTypePreventUserIdleDisplaySleep as CFString,
            IOPMAssertionLevel(kIOPMAssertionLevelOn),
            "Presenting with Cue" as CFString,
            &assertionID
        )
        if res != kIOReturnSuccess {
            fputs("cue: warning: could not acquire display sleep assertion (status \(res))\n", stderr)
            assertionID = 0
        }
    }

    func disable() {
        guard assertionID != 0 else { return }
        IOPMAssertionRelease(assertionID)
        assertionID = 0
    }
}

// MARK: - Zero-Permission Carbon Global Hotkeys

@MainActor
final class HotKeyManager {
    private var eventHandler: EventHandlerRef?
    private var refs: [EventHotKeyRef?] = []
    private static var handlers: [UInt32: () -> Void] = [:]
    private(set) var conflicts: [String] = []

    init() {
        var spec = EventTypeSpec(
            eventClass: OSType(kEventClassKeyboard),
            eventKind: UInt32(kEventHotKeyPressed)
        )
        InstallEventHandler(
            GetApplicationEventTarget(),
            { _, event, _ -> OSStatus in
                var hkID = EventHotKeyID()
                let status = GetEventParameter(
                    event,
                    EventParamName(kEventParamDirectObject),
                    EventParamType(typeEventHotKeyID),
                    nil,
                    MemoryLayout<EventHotKeyID>.size,
                    nil,
                    &hkID
                )
                guard status == noErr else { return status }
                MainActor.assumeIsolated {
                    HotKeyManager.handlers[hkID.id]?()
                }
                return noErr
            },
            1,
            &spec,
            nil,
            &eventHandler
        )
    }

    @discardableResult
    func register(label: String, keyCode: Int, modifiers: Int, action: @escaping () -> Void) -> Bool {
        let id = UInt32(refs.count + 1)
        var ref: EventHotKeyRef?
        let hkID = EventHotKeyID(signature: 0x44535447, id: id) // 'DSTG'
        let status = RegisterEventHotKey(
            UInt32(keyCode),
            UInt32(modifiers),
            hkID,
            GetApplicationEventTarget(),
            0,
            &ref
        )
        refs.append(ref)
        if status == noErr {
            HotKeyManager.handlers[id] = action
            return true
        }
        conflicts.append(label)
        fputs("cue: warning: could not register global hotkey \(label) (OSStatus \(status))\n", stderr)
        return false
    }

    func unregisterAll() {
        for ref in refs {
            if let ref { UnregisterEventHotKey(ref) }
        }
        refs.removeAll()
        HotKeyManager.handlers.removeAll()
        if let handler = eventHandler {
            RemoveEventHandler(handler)
            eventHandler = nil
        }
    }
}

// MARK: - Zero-Permission Live-Demo Overlay Panel & Native CoreGraphics Renderer

enum OverlayTool: Equatable {
    case off
    case laser
    case draw
    case highlighter
    case eraser
    case arrow
    case rect
    case ellipse
    case spotlight

    var capturesMouse: Bool {
        switch self {
        case .draw, .highlighter, .eraser, .arrow, .rect, .ellipse: return true
        case .off, .laser, .spotlight: return false
        }
    }

    var isInkTool: Bool {
        switch self {
        case .laser, .draw, .highlighter, .arrow, .rect, .ellipse: return true
        case .off, .eraser, .spotlight: return false
        }
    }
}

enum OverlayShapeKind: Equatable {
    case freehand
    case highlighter
    case arrow
    case rect
    case ellipse
}

struct OverlayStroke {
    let kind: OverlayShapeKind
    var points: [(point: CGPoint, time: CFTimeInterval)]
    let color: NSColor
    let lineWidth: CGFloat
}

enum OverlayUndoOp {
    case add
    case remove([OverlayStroke])
}

@MainActor
final class OverlayPanel: NSPanel {
    init(screen: NSScreen) {
        super.init(
            contentRect: screen.frame,
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        isOpaque = false
        backgroundColor = .clear
        hasShadow = false
        hidesOnDeactivate = false
        level = .screenSaver
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        ignoresMouseEvents = true
        becomesKeyOnlyIfNeeded = true
        setFrame(screen.frame, display: false)
    }

    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

@MainActor
final class OverlayCanvasView: NSView {
    var tool: OverlayTool = .off
    var curtainActive: Bool = false
    var cursorInPanel: CGPoint?
    var laserTail: [(point: CGPoint, time: CFTimeInterval)] = []
    var strokes: [OverlayStroke] = []
    private var undoStack: [OverlayUndoOp] = []
    private var activeStroke: OverlayStroke?
    private var isErasing: Bool = false
    private var activeEraseBatch: [OverlayStroke] = []
    var onInteractionChange: ((Bool) -> Void)?
    var onStrokesChange: (() -> Void)?

    // Longhand ink palette slots (1: crimson, 2: fjord steel, 3: ochre, 4: iron-pine/stone)
    let palette: [NSColor] = [
        NSColor(srgbRed: 0.85, green: 0.21, blue: 0.18, alpha: 1.0),
        NSColor(srgbRed: 0.20, green: 0.56, blue: 0.74, alpha: 1.0),
        NSColor(srgbRed: 0.82, green: 0.56, blue: 0.18, alpha: 1.0),
        NSColor(srgbRed: 0.10, green: 0.16, blue: 0.13, alpha: 1.0),
    ]
    var colorSlot: Int = 1
    private var alertColor: NSColor { palette[0] }
    private var activeInkColor: NSColor { palette[max(0, min(palette.count - 1, colorSlot - 1))] }
    private let paperRingColor = NSColor(srgbRed: 0.957, green: 0.976, blue: 0.965, alpha: 1.0)

    var canUndo: Bool {
        !undoStack.isEmpty || !strokes.isEmpty
    }

    override var isOpaque: Bool { false }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool {
        true
    }

    override func resetCursorRects() {
        super.resetCursorRects()
        if !curtainActive && tool.capturesMouse && tool != .eraser {
            addCursorRect(bounds, cursor: .crosshair)
        }
    }

    func undoStroke() {
        if let op = undoStack.popLast() {
            switch op {
            case .add:
                if !strokes.isEmpty { strokes.removeLast() }
            case .remove(let removed):
                strokes.append(contentsOf: removed)
            }
            needsDisplay = true
            onStrokesChange?()
            return
        }
        guard !strokes.isEmpty else { return }
        strokes.removeLast()
        needsDisplay = true
        onStrokesChange?()
    }

    func clearStrokes(recordUndo: Bool = true) {
        if recordUndo && !strokes.isEmpty {
            undoStack.append(.remove(strokes))
            if undoStack.count > 60 { undoStack.removeFirst() }
        } else if !recordUndo {
            undoStack.removeAll()
        }
        strokes.removeAll()
        activeStroke = nil
        isErasing = false
        activeEraseBatch.removeAll()
        needsDisplay = true
        onStrokesChange?()
    }

    private func distToSegment(_ p: CGPoint, _ a: CGPoint, _ b: CGPoint) -> CGFloat {
        let dx = b.x - a.x
        let dy = b.y - a.y
        let len2 = dx * dx + dy * dy
        if len2 <= 1e-6 { return hypot(p.x - a.x, p.y - a.y) }
        let t = max(0, min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
        return hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
    }

    private func hitTest(stroke: OverlayStroke, at pt: CGPoint) -> Bool {
        guard !stroke.points.isEmpty else { return false }
        let tol = max(16.0, stroke.lineWidth * 1.35)
        switch stroke.kind {
        case .rect:
            guard let p0 = stroke.points.first?.point, let p1 = stroke.points.last?.point else { return false }
            let x1 = min(p0.x, p1.x)
            let x2 = max(p0.x, p1.x)
            let y1 = min(p0.y, p1.y)
            let y2 = max(p0.y, p1.y)
            return distToSegment(pt, CGPoint(x: x1, y: y1), CGPoint(x: x2, y: y1)) <= tol
                || distToSegment(pt, CGPoint(x: x2, y: y1), CGPoint(x: x2, y: y2)) <= tol
                || distToSegment(pt, CGPoint(x: x2, y: y2), CGPoint(x: x1, y: y2)) <= tol
                || distToSegment(pt, CGPoint(x: x1, y: y2), CGPoint(x: x1, y: y1)) <= tol

        case .ellipse:
            guard let p0 = stroke.points.first?.point, let p1 = stroke.points.last?.point else { return false }
            let cx = (p0.x + p1.x) * 0.5
            let cy = (p0.y + p1.y) * 0.5
            let rx = max(6.0, abs(p1.x - p0.x) * 0.5)
            let ry = max(6.0, abs(p1.y - p0.y) * 0.5)
            let norm = hypot((pt.x - cx) / rx, (pt.y - cy) / ry)
            let avgR = (rx + ry) * 0.5
            return abs(norm - 1.0) * avgR <= tol

        case .arrow:
            guard let p0 = stroke.points.first?.point, let p1 = stroke.points.last?.point else { return false }
            return distToSegment(pt, p0, p1) <= tol

        case .freehand, .highlighter:
            if stroke.points.count == 1 {
                return hypot(pt.x - stroke.points[0].point.x, pt.y - stroke.points[0].point.y) <= tol
            }
            for i in 1..<stroke.points.count {
                if distToSegment(pt, stroke.points[i - 1].point, stroke.points[i].point) <= tol {
                    return true
                }
            }
            return false
        }
    }

    private func erase(at pt: CGPoint) {
        var remaining: [OverlayStroke] = []
        var removedAny = false
        for s in strokes {
            if hitTest(stroke: s, at: pt) {
                activeEraseBatch.append(s)
                removedAny = true
            } else {
                remaining.append(s)
            }
        }
        if removedAny {
            strokes = remaining
            needsDisplay = true
            onStrokesChange?()
        }
    }

    private func constrainedPoint(_ pt: CGPoint, from origin: CGPoint, constrain: Bool) -> CGPoint {
        guard constrain else { return pt }
        let dx = pt.x - origin.x
        let dy = pt.y - origin.y
        let side = max(abs(dx), abs(dy))
        return CGPoint(
            x: origin.x + (dx >= 0 ? side : -side),
            y: origin.y + (dy >= 0 ? side : -side)
        )
    }

    override func mouseDown(with event: NSEvent) {
        guard !curtainActive && tool.capturesMouse else { return }
        let pt = convert(event.locationInWindow, from: nil)
        cursorInPanel = pt

        if tool == .eraser {
            isErasing = true
            activeEraseBatch.removeAll()
            onInteractionChange?(true)
            erase(at: pt)
            needsDisplay = true
            return
        }

        let mods = event.modifierFlags
        let kind: OverlayShapeKind
        switch tool {
        case .arrow: kind = .arrow
        case .rect: kind = .rect
        case .ellipse: kind = .ellipse
        case .highlighter: kind = .highlighter
        case .draw:
            if mods.contains(.shift) {
                kind = .arrow
            } else if mods.contains(.option) {
                kind = .rect
            } else {
                kind = .freehand
            }
        default:
            return
        }
        let baseWidth: CGFloat = (kind == .highlighter)
            ? max(18.0, bounds.height * 0.028)
            : max(3.5, bounds.height * 0.0055)
        activeStroke = OverlayStroke(
            kind: kind,
            points: [(pt, CACurrentMediaTime())],
            color: activeInkColor,
            lineWidth: baseWidth
        )
        onInteractionChange?(true)
        needsDisplay = true
    }

    override func mouseDragged(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        cursorInPanel = pt
        if isErasing {
            erase(at: pt)
            needsDisplay = true
            return
        }
        guard var stroke = activeStroke else { return }
        let now = CACurrentMediaTime()
        if stroke.kind == .freehand || stroke.kind == .highlighter {
            if let last = stroke.points.last, hypot(pt.x - last.point.x, pt.y - last.point.y) < 1.5 {
                return
            }
            stroke.points.append((pt, now))
        } else {
            let origin = stroke.points.first?.point ?? pt
            let useShiftSquare = event.modifierFlags.contains(.shift) && (stroke.kind == .rect || stroke.kind == .ellipse)
            let endPt = constrainedPoint(pt, from: origin, constrain: useShiftSquare)
            if stroke.points.count <= 1 {
                stroke.points.append((endPt, now))
            } else {
                stroke.points[1] = (endPt, now)
            }
        }
        activeStroke = stroke
        needsDisplay = true
    }

    override func mouseUp(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        cursorInPanel = pt
        if isErasing {
            isErasing = false
            if !activeEraseBatch.isEmpty {
                undoStack.append(.remove(activeEraseBatch))
                if undoStack.count > 60 { undoStack.removeFirst() }
                activeEraseBatch.removeAll()
            }
            onInteractionChange?(false)
            onStrokesChange?()
            needsDisplay = true
            return
        }
        guard var stroke = activeStroke else { return }
        let now = CACurrentMediaTime()
        if stroke.kind == .freehand || stroke.kind == .highlighter {
            stroke.points.append((pt, now))
        } else {
            let origin = stroke.points.first?.point ?? pt
            let useShiftSquare = event.modifierFlags.contains(.shift) && (stroke.kind == .rect || stroke.kind == .ellipse)
            let endPt = constrainedPoint(pt, from: origin, constrain: useShiftSquare)
            if stroke.points.count <= 1 {
                stroke.points.append((endPt, now))
            } else {
                stroke.points[1] = (endPt, now)
            }
        }
        strokes.append(stroke)
        undoStack.append(.add)
        if undoStack.count > 60 { undoStack.removeFirst() }
        activeStroke = nil
        onInteractionChange?(false)
        onStrokesChange?()
        needsDisplay = true
    }

    override func draw(_ dirtyRect: NSRect) {
        guard let ctx = NSGraphicsContext.current?.cgContext else { return }
        ctx.clear(bounds)

        if curtainActive {
            ctx.setFillColor(NSColor.black.cgColor)
            ctx.fill(bounds)
            return
        }

        // AppKit/WindowServer skips alpha==0 pixels for mouse hit-testing even with ignoresMouseEvents=false.
        // Paint a visually imperceptible 1/255 scrim when capturing drags so events capture cleanly everywhere.
        if tool.capturesMouse {
            ctx.setFillColor(NSColor(white: 0, alpha: 0.005).cgColor)
            ctx.fill(bounds)
        }

        if tool == .spotlight {
            drawSpotlight(in: ctx)
        }

        for stroke in strokes {
            drawStroke(stroke, in: ctx)
        }
        if let active = activeStroke {
            drawStroke(active, in: ctx)
        }

        if tool == .laser || !laserTail.isEmpty {
            drawLaser(in: ctx)
        }

        if tool == .eraser, let center = cursorInPanel {
            drawEraserCursor(at: center, in: ctx)
        }
    }

    private func drawEraserCursor(at center: CGPoint, in ctx: CGContext) {
        let r: CGFloat = max(12.0, bounds.height * 0.015)
        let rect = CGRect(x: center.x - r, y: center.y - r, width: r * 2, height: r * 2)
        ctx.saveGState()
        ctx.setFillColor((isErasing ? alertColor.withAlphaComponent(0.18) : NSColor(white: 0.5, alpha: 0.12)).cgColor)
        ctx.fillEllipse(in: rect)
        ctx.setStrokeColor(NSColor.white.withAlphaComponent(0.85).cgColor)
        ctx.setLineWidth(2.0)
        ctx.strokeEllipse(in: rect)
        ctx.setStrokeColor((isErasing ? alertColor : NSColor(white: 0.1, alpha: 0.9)).cgColor)
        ctx.setLineWidth(1.3)
        ctx.setLineDash(phase: 0, lengths: [4, 3])
        ctx.strokeEllipse(in: rect)
        ctx.restoreGState()
    }

    private func drawSpotlight(in ctx: CGContext) {
        let path = CGMutablePath()
        path.addRect(bounds)
        if let center = cursorInPanel {
            let radius = max(72, bounds.height * 0.14)
            let holeRect = CGRect(
                x: center.x - radius,
                y: center.y - radius,
                width: radius * 2,
                height: radius * 2
            )
            path.addEllipse(in: holeRect)
        }
        ctx.saveGState()
        ctx.addPath(path)
        ctx.setFillColor(NSColor(srgbRed: 0.03, green: 0.047, blue: 0.039, alpha: 0.70).cgColor)
        ctx.fillPath(using: .evenOdd)
        if let center = cursorInPanel {
            let radius = max(72, bounds.height * 0.14)
            let holeRect = CGRect(
                x: center.x - radius,
                y: center.y - radius,
                width: radius * 2,
                height: radius * 2
            )
            ctx.setStrokeColor(paperRingColor.withAlphaComponent(0.32).cgColor)
            ctx.setLineWidth(1.5)
            ctx.strokeEllipse(in: holeRect)
        }
        ctx.restoreGState()
    }

    private func drawLaser(in ctx: CGContext) {
        let now = CACurrentMediaTime()
        let tailWindow: CFTimeInterval = 0.30
        let coreR = max(5.0, bounds.height * 0.0075)

        if laserTail.count > 1 {
            ctx.saveGState()
            ctx.setLineCap(.round)
            ctx.setLineJoin(.round)
            ctx.setShadow(offset: .zero, blur: coreR * 1.4, color: alertColor.withAlphaComponent(0.75).cgColor)
            for i in 1..<laserTail.count {
                let p0 = laserTail[i - 1]
                let p1 = laserTail[i]
                let age = now - p1.time
                let frac = CGFloat(max(0, 1 - age / tailWindow))
                if frac <= 0 { continue }
                ctx.setStrokeColor(alertColor.withAlphaComponent(frac * frac * 0.65).cgColor)
                ctx.setLineWidth(max(1.5, coreR * 1.15 * frac))
                ctx.beginPath()
                ctx.move(to: p0.point)
                ctx.addLine(to: p1.point)
                ctx.strokePath()
            }
            ctx.restoreGState()
        }

        guard tool == .laser, let center = cursorInPanel else { return }

        ctx.saveGState()
        let glowR = coreR * 2.5
        if let gradient = CGGradient(
            colorsSpace: CGColorSpaceCreateDeviceRGB(),
            colors: [
                alertColor.withAlphaComponent(0.42).cgColor,
                alertColor.withAlphaComponent(0.0).cgColor,
            ] as CFArray,
            locations: [0.25, 1.0]
        ) {
            ctx.drawRadialGradient(
                gradient,
                startCenter: center,
                startRadius: coreR * 0.5,
                endCenter: center,
                endRadius: glowR,
                options: []
            )
        }

        let dotRect = CGRect(x: center.x - coreR, y: center.y - coreR, width: coreR * 2, height: coreR * 2)
        ctx.setFillColor(alertColor.cgColor)
        ctx.fillEllipse(in: dotRect)
        ctx.setStrokeColor(paperRingColor.cgColor)
        ctx.setLineWidth(max(2.0, bounds.height * 0.0022))
        ctx.strokeEllipse(in: dotRect)
        ctx.restoreGState()
    }

    private func drawStroke(_ stroke: OverlayStroke, in ctx: CGContext) {
        guard !stroke.points.isEmpty else { return }
        ctx.saveGState()
        ctx.setLineCap(.round)
        ctx.setLineJoin(.round)
        ctx.setStrokeColor(stroke.color.withAlphaComponent(0.95).cgColor)
        ctx.setFillColor(stroke.color.withAlphaComponent(0.95).cgColor)
        ctx.setShadow(offset: .zero, blur: stroke.lineWidth * 1.6, color: stroke.color.withAlphaComponent(0.42).cgColor)

        switch stroke.kind {
        case .arrow:
            guard let first = stroke.points.first?.point, let last = stroke.points.last?.point else { break }
            let dx = last.x - first.x
            let dy = last.y - first.y
            let dist = hypot(dx, dy)
            if dist < 2 { break }
            let angle = atan2(dy, dx)
            let headLen = max(stroke.lineWidth * 3.2, min(stroke.lineWidth * 5.2, dist * 0.34))
            let headAngle: CGFloat = 0.46
            let shaftEnd = CGPoint(
                x: last.x - cos(angle) * headLen * 0.45,
                y: last.y - sin(angle) * headLen * 0.45
            )
            ctx.setLineWidth(stroke.lineWidth)
            ctx.beginPath()
            ctx.move(to: first)
            ctx.addLine(to: shaftEnd)
            ctx.strokePath()

            ctx.beginPath()
            ctx.move(to: last)
            ctx.addLine(to: CGPoint(x: last.x - headLen * cos(angle - headAngle), y: last.y - headLen * sin(angle - headAngle)))
            ctx.addLine(to: CGPoint(x: last.x - headLen * cos(angle + headAngle), y: last.y - headLen * sin(angle + headAngle)))
            ctx.closePath()
            ctx.fillPath()

        case .rect:
            guard let first = stroke.points.first?.point, let last = stroke.points.last?.point else { break }
            let rect = CGRect(
                x: min(first.x, last.x),
                y: min(first.y, last.y),
                width: abs(last.x - first.x),
                height: abs(last.y - first.y)
            )
            if rect.width < 2 && rect.height < 2 { break }
            let r = min(16, max(4, min(rect.width, rect.height) * 0.14))
            let path = CGPath(roundedRect: rect, cornerWidth: r, cornerHeight: r, transform: nil)
            ctx.setLineWidth(stroke.lineWidth)
            ctx.addPath(path)
            ctx.strokePath()

        case .ellipse:
            guard let first = stroke.points.first?.point, let last = stroke.points.last?.point else { break }
            let rect = CGRect(
                x: min(first.x, last.x),
                y: min(first.y, last.y),
                width: abs(last.x - first.x),
                height: abs(last.y - first.y)
            )
            if rect.width < 2 && rect.height < 2 { break }
            ctx.setLineWidth(stroke.lineWidth)
            ctx.strokeEllipse(in: rect)

        case .highlighter:
            ctx.setShadow(offset: .zero, blur: 0, color: nil)
            ctx.setStrokeColor(stroke.color.withAlphaComponent(0.36).cgColor)
            ctx.setFillColor(stroke.color.withAlphaComponent(0.36).cgColor)
            ctx.setLineWidth(stroke.lineWidth)
            if stroke.points.count == 1 {
                let p = stroke.points[0].point
                let r = stroke.lineWidth * 0.5
                ctx.fillEllipse(in: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2))
                break
            }
            ctx.beginPath()
            ctx.move(to: stroke.points[0].point)
            for i in 1..<stroke.points.count {
                ctx.addLine(to: stroke.points[i].point)
            }
            ctx.strokePath()

        case .freehand:
            if stroke.points.count == 1 {
                let p = stroke.points[0].point
                let r = stroke.lineWidth * 0.55
                ctx.fillEllipse(in: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2))
                break
            }
            for i in 1..<stroke.points.count {
                let prev = stroke.points[i - 1]
                let curr = stroke.points[i]
                let dist = hypot(curr.point.x - prev.point.x, curr.point.y - prev.point.y)
                let dt = max(0.004, curr.time - prev.time)
                let speed = dist / CGFloat(dt)
                let speedFactor = max(0.62, min(1.22, 1.18 - speed / 2200.0))
                let taperStart = min(1.0, CGFloat(i) / 3.0)
                let taperEnd = min(1.0, CGFloat(stroke.points.count - i) / 3.0)
                let taper = max(0.45, min(taperStart, taperEnd))
                ctx.setLineWidth(stroke.lineWidth * speedFactor * taper)

                let mid = CGPoint(x: (prev.point.x + curr.point.x) * 0.5, y: (prev.point.y + curr.point.y) * 0.5)
                let segStart: CGPoint = i == 1
                    ? prev.point
                    : CGPoint(
                        x: (stroke.points[i - 2].point.x + prev.point.x) * 0.5,
                        y: (stroke.points[i - 2].point.y + prev.point.y) * 0.5
                    )
                ctx.beginPath()
                ctx.move(to: segStart)
                ctx.addQuadCurve(to: mid, control: prev.point)
                if i == stroke.points.count - 1 {
                    ctx.addLine(to: curr.point)
                }
                ctx.strokePath()
            }
        }
        ctx.restoreGState()
    }
}

@MainActor
final class OverlayDockPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

@MainActor
final class OverlayController: NSObject {
    private var panel: OverlayPanel?
    private var canvas: OverlayCanvasView?
    private var dockPanel: OverlayDockPanel?
    private var dockToolButtons: [(OverlayTool, NSButton)] = []
    private var dockColorButtons: [(Int, NSButton)] = []
    private var dockUndoButton: NSButton?
    private var dockClearButton: NSButton?
    private var currentScreen: NSScreen?
    private var tickTimer: Timer?
    private var globalMouseMonitor: Any?
    private(set) var tool: OverlayTool = .off
    private(set) var curtainActive: Bool = false
    var onStateChange: (() -> Void)?

    var isVisible: Bool {
        curtainActive || tool != .off || (canvas?.strokes.isEmpty == false)
    }

    private func ensurePanel(on screen: NSScreen) -> (OverlayPanel, OverlayCanvasView) {
        currentScreen = screen
        if let panel, let canvas {
            panel.setFrame(screen.frame, display: false)
            canvas.frame = NSRect(origin: .zero, size: screen.frame.size)
            return (panel, canvas)
        }
        let p = OverlayPanel(screen: screen)
        let v = OverlayCanvasView(frame: NSRect(origin: .zero, size: screen.frame.size))
        v.autoresizingMask = [.width, .height]
        v.onInteractionChange = { [weak self] drawing in
            self?.setDockDimmed(drawing)
        }
        v.onStrokesChange = { [weak self] in
            self?.syncDockVisuals()
        }
        p.contentView = v
        panel = p
        canvas = v
        return (p, v)
    }

    private func ensureDock(on screen: NSScreen) -> OverlayDockPanel {
        if let dockPanel {
            repositionDock(dockPanel, on: screen)
            return dockPanel
        }
        let dock = OverlayDockPanel(
            contentRect: NSRect(x: 0, y: 0, width: 44, height: 390),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        dock.isOpaque = false
        dock.backgroundColor = .clear
        dock.hasShadow = true
        dock.hidesOnDeactivate = false
        dock.level = NSWindow.Level(rawValue: NSWindow.Level.screenSaver.rawValue + 1)
        dock.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        dock.ignoresMouseEvents = false

        let fx = NSVisualEffectView(frame: NSRect(x: 0, y: 0, width: 44, height: 390))
        fx.material = .hudWindow
        fx.blendingMode = .behindWindow
        fx.state = .active
        fx.appearance = NSAppearance(named: .darkAqua)
        fx.wantsLayer = true
        fx.layer?.cornerRadius = 14
        fx.layer?.masksToBounds = true
        fx.layer?.borderWidth = 1
        fx.layer?.borderColor = NSColor(white: 1.0, alpha: 0.16).cgColor
        fx.autoresizingMask = [.width, .height]
        dock.contentView = fx

        let stack = NSStackView()
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 2
        stack.edgeInsets = NSEdgeInsets(top: 7, left: 6, bottom: 7, right: 6)
        stack.translatesAutoresizingMaskIntoConstraints = false
        fx.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: fx.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: fx.trailingAnchor),
            stack.topAnchor.constraint(equalTo: fx.topAnchor),
            stack.bottomAnchor.constraint(equalTo: fx.bottomAnchor),
        ])

        func makeIconButton(symbol: String, fallback: String, tip: String, tag: Int = 0, action: Selector) -> NSButton {
            let btn = NSButton()
            btn.isBordered = false
            btn.wantsLayer = true
            btn.layer?.cornerRadius = 8
            btn.toolTip = tip
            btn.tag = tag
            btn.target = self
            btn.action = action
            if let img = NSImage(systemSymbolName: symbol, accessibilityDescription: tip) {
                let cfg = NSImage.SymbolConfiguration(pointSize: 13, weight: .medium)
                btn.image = img.withSymbolConfiguration(cfg) ?? img
                btn.imagePosition = .imageOnly
            } else {
                btn.title = fallback
                btn.font = NSFont.systemFont(ofSize: 12, weight: .medium)
            }
            btn.contentTintColor = NSColor(white: 0.94, alpha: 0.90)
            btn.translatesAutoresizingMaskIntoConstraints = false
            NSLayoutConstraint.activate([
                btn.widthAnchor.constraint(equalToConstant: 32),
                btn.heightAnchor.constraint(equalToConstant: 28),
            ])
            return btn
        }

        func addSep() {
            let sep = NSView()
            sep.wantsLayer = true
            sep.layer?.backgroundColor = NSColor(white: 1.0, alpha: 0.16).cgColor
            sep.translatesAutoresizingMaskIntoConstraints = false
            NSLayoutConstraint.activate([
                sep.widthAnchor.constraint(equalToConstant: 20),
                sep.heightAnchor.constraint(equalToConstant: 1),
            ])
            stack.addArrangedSubview(sep)
            stack.setCustomSpacing(4, after: sep)
        }

        dockToolButtons.removeAll()
        let primaryTools: [(OverlayTool, String, String, String, Int)] = [
            (.laser, "smallcircle.filled.circle", "L", "Laser (l)", 1),
            (.draw, "pencil.tip", "D", "Pen (d)", 2),
            (.highlighter, "highlighter", "H", "Highlighter (h)", 3),
            (.eraser, "eraser", "E", "Eraser (e)", 4),
        ]
        for (t, sym, fb, tip, tag) in primaryTools {
            let b = makeIconButton(symbol: sym, fallback: fb, tip: tip, tag: tag, action: #selector(dockToolClicked(_:)))
            stack.addArrangedSubview(b)
            dockToolButtons.append((t, b))
        }
        addSep()

        let shapeTools: [(OverlayTool, String, String, String, Int)] = [
            (.arrow, "arrow.up.right", "↗", "Arrow (a)", 5),
            (.rect, "rectangle", "□", "Box (r)", 6),
            (.ellipse, "circle", "○", "Circle (c)", 7),
            (.spotlight, "viewfinder.circle", "◎", "Spotlight (i)", 8),
        ]
        for (t, sym, fb, tip, tag) in shapeTools {
            let b = makeIconButton(symbol: sym, fallback: fb, tip: tip, tag: tag, action: #selector(dockToolClicked(_:)))
            stack.addArrangedSubview(b)
            dockToolButtons.append((t, b))
        }
        addSep()

        dockColorButtons.removeAll()
        let swatchColors: [(Int, NSColor, String)] = [
            (1, NSColor(srgbRed: 0.85, green: 0.21, blue: 0.18, alpha: 1.0), "Crimson (1)"),
            (2, NSColor(srgbRed: 0.20, green: 0.56, blue: 0.74, alpha: 1.0), "Fjord (2)"),
            (3, NSColor(srgbRed: 0.82, green: 0.56, blue: 0.18, alpha: 1.0), "Ochre (3)"),
            (4, NSColor(srgbRed: 0.92, green: 0.96, blue: 0.94, alpha: 1.0), "Ink (4)"),
        ]
        let row1 = NSStackView()
        row1.orientation = .horizontal
        row1.spacing = 4
        let row2 = NSStackView()
        row2.orientation = .horizontal
        row2.spacing = 4
        for (idx, (slot, col, tip)) in swatchColors.enumerated() {
            let sw = NSButton()
            sw.title = ""
            sw.isBordered = false
            sw.wantsLayer = true
            sw.layer?.cornerRadius = 7
            sw.layer?.backgroundColor = col.cgColor
            sw.toolTip = tip
            sw.tag = slot
            sw.target = self
            sw.action = #selector(dockColorClicked(_:))
            sw.translatesAutoresizingMaskIntoConstraints = false
            NSLayoutConstraint.activate([
                sw.widthAnchor.constraint(equalToConstant: 14),
                sw.heightAnchor.constraint(equalToConstant: 14),
            ])
            (idx < 2 ? row1 : row2).addArrangedSubview(sw)
            dockColorButtons.append((slot, sw))
        }
        let colorBox = NSStackView(views: [row1, row2])
        colorBox.orientation = .vertical
        colorBox.spacing = 4
        colorBox.edgeInsets = NSEdgeInsets(top: 2, left: 0, bottom: 2, right: 0)
        stack.addArrangedSubview(colorBox)
        addSep()

        let undoBtn = makeIconButton(symbol: "arrow.uturn.backward", fallback: "↶", tip: "Undo (⌘Z)", action: #selector(dockUndoClicked))
        let clearBtn = makeIconButton(symbol: "trash", fallback: "⌫", tip: "Clear All (x)", action: #selector(dockClearClicked))
        let closeBtn = makeIconButton(symbol: "xmark", fallback: "×", tip: "Done (Esc)", action: #selector(dockCloseClicked))
        stack.addArrangedSubview(undoBtn)
        stack.addArrangedSubview(clearBtn)
        stack.addArrangedSubview(closeBtn)
        dockUndoButton = undoBtn
        dockClearButton = clearBtn

        dock.setContentSize(stack.fittingSize)
        repositionDock(dock, on: screen)
        dockPanel = dock
        syncDockVisuals()
        return dock
    }

    private func repositionDock(_ dock: OverlayDockPanel, on screen: NSScreen) {
        let f = screen.frame
        let size = dock.frame.size
        let x = f.minX + 14
        let y = f.midY - size.height * 0.5
        dock.setFrameOrigin(NSPoint(x: x, y: y))
    }

    private func setDockDimmed(_ dimmed: Bool) {
        guard let dockPanel, dockPanel.isVisible else { return }
        dockPanel.ignoresMouseEvents = dimmed
        NSAnimationContext.runAnimationGroup { ctx in
            ctx.duration = 0.14
            dockPanel.animator().alphaValue = dimmed ? 0.22 : 0.96
        }
    }

    private func syncDockVisuals() {
        let activeSlot = canvas?.colorSlot ?? 1
        for (t, btn) in dockToolButtons {
            let active = (t == tool)
            if active {
                if t == .laser {
                    btn.layer?.backgroundColor = NSColor.systemRed.cgColor
                    btn.contentTintColor = .white
                } else {
                    btn.layer?.backgroundColor = NSColor(white: 0.96, alpha: 0.95).cgColor
                    btn.contentTintColor = NSColor(srgbRed: 0.08, green: 0.12, blue: 0.10, alpha: 1.0)
                }
            } else {
                btn.layer?.backgroundColor = NSColor.clear.cgColor
                btn.contentTintColor = NSColor(white: 0.92, alpha: 0.88)
            }
        }
        for (slot, btn) in dockColorButtons {
            let active = (slot == activeSlot)
            btn.layer?.borderWidth = active ? 2.0 : 0.0
            btn.layer?.borderColor = active ? NSColor.white.cgColor : NSColor.clear.cgColor
        }
        let canUndo = canvas?.canUndo ?? false
        let hasInk = !(canvas?.strokes.isEmpty ?? true)
        dockUndoButton?.isEnabled = canUndo
        dockUndoButton?.alphaValue = canUndo ? 1.0 : 0.32
        dockClearButton?.isEnabled = hasInk
        dockClearButton?.alphaValue = hasInk ? 1.0 : 0.32
    }

    @objc private func dockToolClicked(_ sender: NSButton) {
        guard let screen = currentScreen ?? NSScreen.main else { return }
        let target: OverlayTool
        switch sender.tag {
        case 1: target = .laser
        case 2: target = .draw
        case 3: target = .highlighter
        case 4: target = .eraser
        case 5: target = .arrow
        case 6: target = .rect
        case 7: target = .ellipse
        case 8: target = .spotlight
        default: return
        }
        toggle(tool: target, on: screen)
    }

    @objc private func dockColorClicked(_ sender: NSButton) {
        setColorSlot(sender.tag)
        if !tool.isInkTool, let screen = currentScreen ?? NSScreen.main {
            toggle(tool: .draw, on: screen)
        }
    }

    @objc private func dockUndoClicked() {
        undoStroke()
    }

    @objc private func dockClearClicked() {
        clearInk()
    }

    @objc private func dockCloseClicked() {
        exitToolsKeepingInk()
    }

    func exitToolsKeepingInk() {
        tool = .off
        curtainActive = false
        canvas?.laserTail.removeAll()
        canvas?.cursorInPanel = nil
        if let screen = currentScreen ?? NSScreen.main {
            syncOverlayState(on: screen)
        } else {
            teardownOrderOut()
        }
        onStateChange?()
    }

    func updateScreen(_ screen: NSScreen) {
        currentScreen = screen
        if let panel, let canvas {
            panel.setFrame(screen.frame, display: false)
            canvas.frame = NSRect(origin: .zero, size: screen.frame.size)
            canvas.needsDisplay = true
        }
        if let dockPanel, dockPanel.isVisible {
            repositionDock(dockPanel, on: screen)
        }
    }

    func setColorSlot(_ slot: Int) {
        guard slot >= 1 && slot <= 4 else { return }
        canvas?.colorSlot = slot
        canvas?.needsDisplay = true
        syncDockVisuals()
    }

    func undoStroke() {
        canvas?.undoStroke()
        if !curtainActive && tool == .off && (canvas?.strokes.isEmpty ?? true) {
            teardownOrderOut()
        }
        syncDockVisuals()
        onStateChange?()
    }

    func toggle(tool target: OverlayTool, on screen: NSScreen) {
        tool = (tool == target) ? .off : target
        syncOverlayState(on: screen)
        onStateChange?()
    }

    func toggleCurtain(on screen: NSScreen) {
        curtainActive.toggle()
        syncOverlayState(on: screen)
        onStateChange?()
    }

    func clearInk() {
        canvas?.clearStrokes(recordUndo: true)
        if !curtainActive && tool == .off {
            teardownOrderOut()
        }
        syncDockVisuals()
        onStateChange?()
    }

    func dismissAll() {
        tool = .off
        curtainActive = false
        canvas?.clearStrokes(recordUndo: false)
        canvas?.laserTail.removeAll()
        canvas?.cursorInPanel = nil
        teardownOrderOut()
        onStateChange?()
    }

    private func stopTicker() {
        tickTimer?.invalidate()
        tickTimer = nil
        if let globalMouseMonitor {
            NSEvent.removeMonitor(globalMouseMonitor)
            self.globalMouseMonitor = nil
        }
    }

    private func teardownOrderOut() {
        stopTicker()
        panel?.backgroundColor = .clear
        panel?.ignoresMouseEvents = true
        panel?.orderOut(nil)
        dockPanel?.orderOut(nil)
    }

    private func syncOverlayState(on screen: NSScreen) {
        currentScreen = screen
        let shouldShow = curtainActive || tool != .off || (canvas?.strokes.isEmpty == false)
        guard shouldShow else {
            teardownOrderOut()
            return
        }

        let (p, v) = ensurePanel(on: screen)
        v.tool = tool
        v.curtainActive = curtainActive
        if tool != .laser {
            v.laserTail.removeAll()
        }
        let captureMouse = (tool.capturesMouse && !curtainActive)
        p.backgroundColor = captureMouse ? NSColor(white: 0, alpha: 0.005) : .clear
        p.ignoresMouseEvents = !captureMouse
        p.invalidateCursorRects(for: v)
        p.orderFrontRegardless()
        v.needsDisplay = true

        if tool != .off && !curtainActive {
            let dock = ensureDock(on: screen)
            dock.alphaValue = 0.96
            dock.ignoresMouseEvents = false
            dock.orderFrontRegardless()
            syncDockVisuals()
        } else {
            dockPanel?.orderOut(nil)
        }

        let needsTicker = !curtainActive && (tool == .laser || tool == .spotlight || tool == .eraser)
        if needsTicker {
            if tickTimer == nil {
                let t = Timer(timeInterval: 1.0 / 60.0, repeats: true) { [weak self] _ in
                    Task { @MainActor in
                        self?.onTick()
                    }
                }
                RunLoop.main.add(t, forMode: .common)
                tickTimer = t
            }
            if globalMouseMonitor == nil {
                globalMouseMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.mouseMoved, .leftMouseDragged]) { [weak self] _ in
                    Task { @MainActor in
                        self?.onTick()
                    }
                }
            }
            onTick()
        } else {
            stopTicker()
        }
    }

    @objc private func onTick() {
        guard let panel, let canvas else { return }
        let now = CACurrentMediaTime()
        let mouse = NSEvent.mouseLocation
        let frame = panel.frame
        let inside = NSMouseInRect(mouse, frame, false)

        if inside {
            let local = CGPoint(x: mouse.x - frame.minX, y: mouse.y - frame.minY)
            canvas.cursorInPanel = local
            if tool == .laser {
                if let last = canvas.laserTail.last {
                    if hypot(local.x - last.point.x, local.y - last.point.y) >= 1.0 {
                        canvas.laserTail.append((local, now))
                    }
                } else {
                    canvas.laserTail.append((local, now))
                }
            }
        } else {
            canvas.cursorInPanel = nil
        }

        canvas.laserTail.removeAll { now - $0.time > 0.30 }
        canvas.needsDisplay = true
    }
}

// MARK: - Borderless Keynote-Grade Stage Window & Non-Activating HUD Panel

final class StageWindow: NSWindow {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }

    // Prevent AppKit from clamping borderless full-screen windows beneath the macOS menu bar / notch.
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect {
        styleMask.contains(.borderless) ? frameRect : super.constrainFrameRect(frameRect, to: screen)
    }
}

final class StageHudPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

// MARK: - Local Loopback Stage Control Server (for cue-mcp live-drive)

@MainActor
final class StageControlServer {
    private var listener: NWListener?
    private let queue = DispatchQueue(label: "dev.adityavkk.cue.ipc")
    private let token: String
    private var port: UInt16 = 0
    private var currentURL: String = ""
    private var presenterOpen: Bool = false

    var onStatus: ((@escaping @Sendable ([String: Any]) -> Void) -> Void)?
    var onCommand: ((String, [String: Any], @escaping @Sendable ([String: Any]) -> Void) -> Void)?

    init() {
        var bytes = [UInt8](repeating: 0, count: 16)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        self.token = bytes.map { String(format: "%02x", $0) }.joined()
    }

    private var stageInfoURL: URL {
        if let env = ProcessInfo.processInfo.environment["CUE_STAGE_INFO_PATH"], !env.isEmpty {
            return URL(fileURLWithPath: (env as NSString).expandingTildeInPath)
        }
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first!
        return caches.appendingPathComponent("Cue/stage.json")
    }

    func start() {
        guard listener == nil else { return }
        let params = NWParameters.tcp
        params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: .any)
        guard let listener = try? NWListener(using: params) else {
            fputs("cue: warning: could not create loopback stage control listener\n", stderr)
            return
        }
        self.listener = listener
        listener.stateUpdateHandler = { [weak self] state in
            if case .ready = state, let actualPort = listener.port?.rawValue {
                Task { @MainActor in
                    self?.port = actualPort
                    self?.writeStageInfo()
                }
            }
        }
        listener.newConnectionHandler = { [weak self] conn in
            self?.handleConnection(conn)
        }
        listener.start(queue: queue)
    }

    func updateMetadata(url: String?, presenterOpen: Bool) {
        self.currentURL = url ?? ""
        self.presenterOpen = presenterOpen
        if port > 0 {
            writeStageInfo()
        }
    }

    func stop() {
        listener?.cancel()
        listener = nil
        try? FileManager.default.removeItem(at: stageInfoURL)
    }

    private func writeStageInfo() {
        guard port > 0 else { return }
        let target = stageInfoURL
        let dir = target.deletingLastPathComponent()
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let payload: [String: Any] = [
            "pid": Int(ProcessInfo.processInfo.processIdentifier),
            "port": Int(port),
            "token": token,
            "url": currentURL,
            "presenter": presenterOpen,
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: payload, options: [.prettyPrinted]) else { return }
        try? data.write(to: target, options: .atomic)
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: target.path)
    }

    nonisolated private func handleConnection(_ conn: NWConnection) {
        conn.start(queue: DispatchQueue.global(qos: .userInitiated))
        var buffer = Data()
        func readMore() {
            conn.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
                if let data { buffer.append(data) }
                if let parsed = StageControlServer.tryParseHTTP(buffer) {
                    Task { @MainActor in
                        self?.dispatchHTTP(parsed, over: conn)
                    }
                    return
                }
                if isComplete || error != nil || buffer.count > 262_144 {
                    StageControlServer.sendJSON(conn: conn, status: "400 Bad Request", body: ["ok": false, "error": "malformed request"])
                    return
                }
                readMore()
            }
        }
        readMore()
    }

    private struct HTTPReq {
        let method: String
        let path: String
        let headers: [String: String]
        let body: Data
    }

    nonisolated private static func tryParseHTTP(_ data: Data) -> HTTPReq? {
        let sep = Data([0x0D, 0x0A, 0x0D, 0x0A])
        guard let range = data.range(of: sep) else { return nil }
        guard let headStr = String(data: data[..<range.lowerBound], encoding: .utf8) else { return nil }
        let lines = headStr.components(separatedBy: "\r\n")
        guard let first = lines.first else { return nil }
        let parts = first.split(separator: " ")
        guard parts.count >= 2 else { return nil }
        let method = String(parts[0]).uppercased()
        let path = String(parts[1]).split(separator: "?").first.map(String.init) ?? "/"
        var headers: [String: String] = [:]
        for line in lines.dropFirst() {
            if let colon = line.firstIndex(of: ":") {
                let k = line[..<colon].trimmingCharacters(in: .whitespaces).lowercased()
                let v = line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
                headers[k] = v
            }
        }
        let bodyStart = range.upperBound
        let expectedLen = Int(headers["content-length"] ?? "0") ?? 0
        if data.count - bodyStart < expectedLen { return nil }
        let body = expectedLen > 0 ? data[bodyStart..<(bodyStart + expectedLen)] : Data()
        return HTTPReq(method: method, path: path, headers: headers, body: Data(body))
    }

    private func dispatchHTTP(_ req: HTTPReq, over conn: NWConnection) {
        let expectedAuth = "Bearer \(token)"
        guard req.headers["authorization"] == expectedAuth else {
            StageControlServer.sendJSON(conn: conn, status: "401 Unauthorized", body: ["ok": false, "error": "unauthorized"])
            return
        }
        if req.method == "GET" && req.path == "/status" {
            if let onStatus {
                onStatus { statusDict in
                    StageControlServer.sendJSON(conn: conn, status: "200 OK", body: statusDict)
                }
            } else {
                StageControlServer.sendJSON(conn: conn, status: "200 OK", body: ["ok": true, "url": currentURL, "presenterOpen": presenterOpen])
            }
            return
        }
        if req.method == "POST" && req.path == "/command" {
            guard let jsonObj = (try? JSONSerialization.jsonObject(with: req.body)) as? [String: Any],
                  let cmd = jsonObj["cmd"] as? String, !cmd.isEmpty
            else {
                StageControlServer.sendJSON(conn: conn, status: "400 Bad Request", body: ["ok": false, "error": "missing cmd"])
                return
            }
            if let onCommand {
                onCommand(cmd, jsonObj) { resp in
                    StageControlServer.sendJSON(conn: conn, status: "200 OK", body: resp)
                }
            } else {
                StageControlServer.sendJSON(conn: conn, status: "503 Service Unavailable", body: ["ok": false, "error": "no handler"])
            }
            return
        }
        StageControlServer.sendJSON(conn: conn, status: "404 Not Found", body: ["ok": false, "error": "not found"])
    }

    nonisolated private static func sendJSON(conn: NWConnection, status: String, body: [String: Any]) {
        let jsonData = (try? JSONSerialization.data(withJSONObject: body)) ?? Data("{\"ok\":false}".utf8)
        let header = "HTTP/1.1 \(status)\r\nContent-Type: application/json\r\nContent-Length: \(jsonData.count)\r\nConnection: close\r\n\r\n"
        var out = Data(header.utf8)
        out.append(jsonData)
        conn.send(content: out, completion: .contentProcessed { _ in
            conn.cancel()
        })
    }
}

// MARK: - Recent Decks Store

enum RecentDecks {
    private static let key = "Cue.recentDecks.v1"
    static let defaults: [String] = [
        "https://adityavkk.github.io/cue/kit/starter/",
        "https://adityavkk.github.io/fleacircus/deck.html",
        "https://adityavkk.github.io/cue/references/decks/diagrams/",
    ]

    static func load() -> [String] {
        let saved = UserDefaults.standard.stringArray(forKey: key) ?? []
        if saved.isEmpty { return defaults }
        return saved
    }

    static func record(_ entry: String) {
        let trimmed = entry.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        var list = load().filter { $0 != trimmed }
        list.insert(trimmed, at: 0)
        if list.count > 8 { list = Array(list.prefix(8)) }
        UserDefaults.standard.set(list, forKey: key)
    }
}

// MARK: - Cue Application Delegate

@MainActor
final class CueApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private var config: LaunchConfig
    private var audienceWindow: NSWindow?
    private var audienceWebView: WKWebView?
    private var presenterWindow: NSWindow?
    private var presenterWebView: WKWebView?

    private var launcherWindow: NSWindow?
    private var launcherURLField: NSTextField?
    private var launcherScreenPopup: NSPopUpButton?
    private var launcherPresenterCheck: NSButton?
    private var launcherWindowedCheck: NSButton?
    private var launcherRecentStack: NSStackView?
    private var launcherErrorLabel: NSTextField?

    private var hudPanel: StageHudPanel?
    private var hudMoreButton: NSButton?
    private var hudLaserButton: NSButton?
    private var hudDrawButton: NSButton?
    private var hudFullScreenButton: NSButton?
    private var fullScreenMenuItem: NSMenuItem?
    private var toolbarMenuItem: NSMenuItem?
    private var hudVisible = false
    private var hudPinned = false
    private var hudHideTimer: Timer?
    private var mouseMonitor: Any?
    private var keyMonitor: Any?
    private var audienceSupportsAnnotations = false
    private var audienceOnEmbedSlide = false

    private var stageModeActive: Bool
    private var scene: StageScene = .deck
    private var targetAudienceDisplayID: CGDirectDisplayID?
    private var preferredAudienceDisplayID: CGDirectDisplayID?
    private var audienceWaitingForDisplay = false

    private let sharedDataStore = WKWebsiteDataStore.default()
    private let displayAwake = DisplayAwake()
    private let hotKeys = HotKeyManager()
    private let overlay = OverlayController()
    private let controlServer = StageControlServer()

    init(config: LaunchConfig) {
        self.config = config
        self.stageModeActive = !config.startWindowed
        super.init()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        displayAwake.enable()
        setupMenus()
        installMouseMonitor()
        installKeyMonitor()
        registerGlobalOverlayHotKeys()
        setupControlServer()
        overlay.onStateChange = { [weak self] in
            self?.syncHudAnnotationButtons()
        }

        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleScreenParametersDidChange),
            name: NSApplication.didChangeScreenParametersNotification,
            object: nil
        )

        if config.targetURL != nil {
            launchCurrentConfig()
        } else {
            showLauncher()
        }
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        guard let first = urls.first else { return }
        let target = first.isFileURL ? first.path : first.absoluteString
        if let resolved = resolveTarget(target) {
            config.targetURL = resolved.url
            config.isLocalFile = resolved.isLocalFile
            config.readAccessDir = resolved.readAccessDir
            RecentDecks.record(target)
            launchCurrentConfig()
        }
    }

    func applicationDidBecomeActive(_ notification: Notification) {
        applyPresentationState(appIsActive: true)
    }

    func applicationDidResignActive(_ notification: Notification) {
        setHudVisible(false, pinned: false)
        applyPresentationState(appIsActive: false)
    }

    func applicationWillTerminate(_ notification: Notification) {
        controlServer.stop()
        overlay.dismissAll()
        hotKeys.unregisterAll()
        displayAwake.disable()
    }

    // MARK: - Live-Drive Local Control Server (for cue-mcp)

    private func setupControlServer() {
        controlServer.onStatus = { [weak self] reply in
            Task { @MainActor in
                guard let self else {
                    reply(["ok": false, "error": "app unavailable"])
                    return
                }
                let urlStr = self.config.targetURL?.absoluteString ?? ""
                let presOpen = self.presenterWindow != nil
                guard let wv = self.audienceWebView else {
                    reply(["ok": true, "url": urlStr, "presenterOpen": presOpen])
                    return
                }
                let js = "JSON.stringify((window.__cueState || window.__deckstageState)?.() || {})"
                let val = try? await wv.evaluateJavaScript(js)
                var out: [String: Any] = ["ok": true, "url": urlStr, "presenterOpen": presOpen]
                if let s = val as? String,
                   let data = s.data(using: .utf8),
                   let parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
                    for (k, v) in parsed { out[k] = v }
                }
                reply(out)
            }
        }
        controlServer.onCommand = { [weak self] cmd, body, reply in
            Task { @MainActor in
                guard let self else {
                    reply(["ok": false, "error": "app unavailable"])
                    return
                }
                if cmd == "reload" {
                    self.reloadDeck()
                    reply(["ok": true, "cmd": cmd])
                    return
                }
                if self.useNativeOverlayForAnnotations() {
                    switch cmd {
                    case "laser":
                        self.toggleStageLaser()
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true, "tool": "\(self.overlay.tool)"])
                        return
                    case "pen", "draw":
                        self.toggleStageDraw()
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true, "tool": "\(self.overlay.tool)"])
                        return
                    case "highlighter":
                        self.overlay.toggle(tool: .highlighter, on: self.resolvedAudienceScreen())
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true, "tool": "\(self.overlay.tool)"])
                        return
                    case "eraser":
                        self.overlay.toggle(tool: .eraser, on: self.resolvedAudienceScreen())
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true, "tool": "\(self.overlay.tool)"])
                        return
                    case "arrow":
                        self.overlay.toggle(tool: .arrow, on: self.resolvedAudienceScreen())
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true, "tool": "\(self.overlay.tool)"])
                        return
                    case "rect":
                        self.overlay.toggle(tool: .rect, on: self.resolvedAudienceScreen())
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true, "tool": "\(self.overlay.tool)"])
                        return
                    case "ellipse":
                        self.overlay.toggle(tool: .ellipse, on: self.resolvedAudienceScreen())
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true, "tool": "\(self.overlay.tool)"])
                        return
                    case "undo":
                        self.overlay.undoStroke()
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true])
                        return
                    case "spotlight":
                        self.toggleStageSpotlight()
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true, "tool": "\(self.overlay.tool)"])
                        return
                    case "curtain":
                        self.toggleStageCurtain()
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true, "curtain": self.overlay.curtainActive])
                        return
                    case "clearInk":
                        self.clearStageInk()
                        reply(["ok": true, "cmd": cmd, "nativeOverlay": true])
                        return
                    default:
                        break
                    }
                }
                guard let wv = self.audienceWebView ?? self.presenterWebView else {
                    reply(["ok": false, "error": "no deck loaded"])
                    return
                }
                let optsData = (try? JSONSerialization.data(withJSONObject: body)) ?? Data("{}".utf8)
                let optsJSON = String(data: optsData, encoding: .utf8) ?? "{}"
                let cmdEscaped = cmd.replacingOccurrences(of: "'", with: "\\'")
                let js = """
                (function() {
                  var fn = window.__cueCommand || window.__deckstageCommand || window.__deckstageNav;
                  if (typeof fn === 'function') { fn('\(cmdEscaped)', \(optsJSON)); }
                  var st = (window.__cueState || window.__deckstageState);
                  return JSON.stringify(typeof st === 'function' ? st() : {});
                })();
                """
                do {
                    let val = try await wv.evaluateJavaScript(js)
                    var out: [String: Any] = ["ok": true, "cmd": cmd]
                    if let s = val as? String,
                       let data = s.data(using: .utf8),
                       let parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
                        out["state"] = parsed
                    }
                    reply(out)
                } catch {
                    reply(["ok": false, "error": error.localizedDescription])
                }
            }
        }
        controlServer.start()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    // MARK: - Global Live-Demo Overlay Hotkeys (Zero Permissions)

    private func registerGlobalOverlayHotKeys() {
        let mods = controlKey | optionKey
        hotKeys.register(label: "Ctrl+Option+L", keyCode: kVK_ANSI_L, modifiers: mods) { [weak self] in
            guard let self else { return }
            self.overlay.toggle(tool: .laser, on: self.resolvedAudienceScreen())
        }
        hotKeys.register(label: "Ctrl+Option+D", keyCode: kVK_ANSI_D, modifiers: mods) { [weak self] in
            guard let self else { return }
            self.overlay.toggle(tool: .draw, on: self.resolvedAudienceScreen())
        }
        hotKeys.register(label: "Ctrl+Option+I", keyCode: kVK_ANSI_I, modifiers: mods) { [weak self] in
            guard let self else { return }
            self.overlay.toggle(tool: .spotlight, on: self.resolvedAudienceScreen())
        }
        hotKeys.register(label: "Ctrl+Option+X", keyCode: kVK_ANSI_X, modifiers: mods) { [weak self] in
            self?.overlay.clearInk()
        }
        hotKeys.register(label: "Ctrl+Option+B", keyCode: kVK_ANSI_B, modifiers: mods) { [weak self] in
            guard let self else { return }
            self.overlay.toggleCurtain(on: self.resolvedAudienceScreen())
            if self.overlay.curtainActive {
                if !self.scene.isCurtain { self.scene = .curtain(over: self.scene) }
            } else if case .curtain(let inner) = self.scene {
                self.scene = inner
            }
        }
        hotKeys.register(label: "Ctrl+Option+Return", keyCode: kVK_Return, modifiers: mods) { [weak self] in
            self?.returnToSlides()
        }
    }

    private func pushNativeStatusToPresenter() {
        guard !hotKeys.conflicts.isEmpty,
              let presenterWebView,
              let data = try? JSONSerialization.data(withJSONObject: [
                "type": "nativeStatus",
                "hotkeyConflicts": hotKeys.conflicts,
              ]),
              let json = String(data: data, encoding: .utf8)
        else { return }
        presenterWebView.evaluateJavaScript("window.__deckSyncReceive && window.__deckSyncReceive(\(json));", completionHandler: nil)
    }

    // MARK: - GUI Launcher Window

    @objc private func showLauncher() {
        setHudVisible(false, pinned: false)
        overlay.dismissAll()
        NSApp.presentationOptions = []
        audienceWindow?.level = .normal

        if let existing = launcherWindow {
            refreshLauncherDynamicFields()
            existing.center()
            existing.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
            return
        }

        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 580, height: 470),
            styleMask: [.titled, .closable, .miniaturizable],
            backing: .buffered,
            defer: false
        )
        win.title = "Cue"
        win.isReleasedWhenClosed = false
        win.center()

        let content = NSView(frame: win.contentView!.bounds)
        content.autoresizingMask = [.width, .height]
        win.contentView = content

        let root = NSStackView()
        root.orientation = .vertical
        root.alignment = .leading
        root.spacing = 14
        root.translatesAutoresizingMaskIntoConstraints = false
        content.addSubview(root)
        NSLayoutConstraint.activate([
            root.topAnchor.constraint(equalTo: content.topAnchor, constant: 22),
            root.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 24),
            root.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -24),
            root.bottomAnchor.constraint(lessThanOrEqualTo: content.bottomAnchor, constant: -20),
        ])

        let titleLabel = NSTextField(labelWithString: "Cue")
        titleLabel.font = NSFont.systemFont(ofSize: 22, weight: .semibold)
        let subLabel = NSTextField(labelWithString: "Present any HTML slide deck in clean, distraction-free full screen.")
        subLabel.font = NSFont.systemFont(ofSize: 12.5)
        subLabel.textColor = .secondaryLabelColor
        root.addArrangedSubview(titleLabel)
        root.addArrangedSubview(subLabel)
        root.setCustomSpacing(4, after: titleLabel)

        let urlLabel = NSTextField(labelWithString: "Presentation URL or local HTML file")
        urlLabel.font = NSFont.systemFont(ofSize: 12, weight: .medium)
        root.addArrangedSubview(urlLabel)
        root.setCustomSpacing(6, after: urlLabel)

        let urlRow = NSStackView()
        urlRow.orientation = .horizontal
        urlRow.spacing = 8
        urlRow.translatesAutoresizingMaskIntoConstraints = false
        let field = NSTextField()
        field.placeholderString = "https://adityavkk.github.io/fleacircus/deck.html or /path/to/deck.html"
        field.font = NSFont.monospacedSystemFont(ofSize: 12, weight: .regular)
        field.lineBreakMode = .byTruncatingHead
        field.target = self
        field.action = #selector(launchFromLauncher)
        let browseBtn = NSButton(title: "Choose File…", target: self, action: #selector(chooseDeckFile))
        browseBtn.bezelStyle = .rounded
        browseBtn.setContentHuggingPriority(.required, for: .horizontal)
        urlRow.addArrangedSubview(field)
        urlRow.addArrangedSubview(browseBtn)
        root.addArrangedSubview(urlRow)
        urlRow.widthAnchor.constraint(equalTo: root.widthAnchor).isActive = true
        launcherURLField = field

        let errLabel = NSTextField(labelWithString: "")
        errLabel.font = NSFont.systemFont(ofSize: 11.5)
        errLabel.textColor = .systemRed
        errLabel.isHidden = true
        root.addArrangedSubview(errLabel)
        launcherErrorLabel = errLabel

        let optRow = NSStackView()
        optRow.orientation = .horizontal
        optRow.alignment = .centerY
        optRow.spacing = 12
        let screenLbl = NSTextField(labelWithString: "Display:")
        screenLbl.font = NSFont.systemFont(ofSize: 12, weight: .medium)
        let popup = NSPopUpButton()
        popup.widthAnchor.constraint(greaterThanOrEqualToConstant: 240).isActive = true
        optRow.addArrangedSubview(screenLbl)
        optRow.addArrangedSubview(popup)
        root.addArrangedSubview(optRow)
        launcherScreenPopup = popup

        let checksRow = NSStackView()
        checksRow.orientation = .horizontal
        checksRow.spacing = 18
        let presenterCheck = NSButton(checkboxWithTitle: "Open Presenter View", target: nil, action: nil)
        let windowedCheck = NSButton(checkboxWithTitle: "Open in a window", target: nil, action: nil)
        checksRow.addArrangedSubview(presenterCheck)
        checksRow.addArrangedSubview(windowedCheck)
        root.addArrangedSubview(checksRow)
        launcherPresenterCheck = presenterCheck
        launcherWindowedCheck = windowedCheck

        let recentLbl = NSTextField(labelWithString: "Recent presentations")
        recentLbl.font = NSFont.systemFont(ofSize: 12, weight: .medium)
        recentLbl.textColor = .secondaryLabelColor
        root.addArrangedSubview(recentLbl)
        root.setCustomSpacing(6, after: recentLbl)

        let recentStack = NSStackView()
        recentStack.orientation = .vertical
        recentStack.alignment = .leading
        recentStack.spacing = 5
        recentStack.translatesAutoresizingMaskIntoConstraints = false
        root.addArrangedSubview(recentStack)
        recentStack.widthAnchor.constraint(equalTo: root.widthAnchor).isActive = true
        launcherRecentStack = recentStack

        let sep = NSBox()
        sep.boxType = .separator
        sep.translatesAutoresizingMaskIntoConstraints = false
        root.addArrangedSubview(sep)
        sep.widthAnchor.constraint(equalTo: root.widthAnchor).isActive = true

        let footer = NSStackView()
        footer.orientation = .horizontal
        footer.alignment = .centerY
        footer.distribution = .fill
        footer.translatesAutoresizingMaskIntoConstraints = false
        let hint = NSTextField(labelWithString: "Hover top-right (⌘K) for controls · F or ⌘⇧F for Full Screen · ⌃⌥L/D over any app")
        hint.font = NSFont.systemFont(ofSize: 11)
        hint.textColor = .secondaryLabelColor
        let spacer = NSView()
        spacer.setContentHuggingPriority(.defaultLow, for: .horizontal)
        let presentBtn = NSButton(title: "Present", target: self, action: #selector(launchFromLauncher))
        presentBtn.bezelStyle = .rounded
        presentBtn.keyEquivalent = "\r"
        presentBtn.setContentHuggingPriority(.required, for: .horizontal)
        footer.addArrangedSubview(hint)
        footer.addArrangedSubview(spacer)
        footer.addArrangedSubview(presentBtn)
        root.addArrangedSubview(footer)
        footer.widthAnchor.constraint(equalTo: root.widthAnchor).isActive = true

        launcherWindow = win
        refreshLauncherDynamicFields()
        win.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func refreshLauncherDynamicFields() {
        let recents = RecentDecks.load()
        if let field = launcherURLField {
            if let current = config.targetURL {
                field.stringValue = current.isFileURL ? current.path : current.absoluteString
            } else if field.stringValue.isEmpty, let first = recents.first {
                field.stringValue = first
            }
        }
        launcherErrorLabel?.isHidden = true
        launcherPresenterCheck?.state = config.presenterMode ? .on : .off
        launcherWindowedCheck?.state = config.startWindowed ? .on : .off

        if let popup = launcherScreenPopup {
            popup.removeAllItems()
            popup.addItem(withTitle: "Auto (external display if connected)")
            for (i, screen) in NSScreen.screens.enumerated() {
                let f = screen.frame
                let name = screen.localizedName.isEmpty ? "Display \(i + 1)" : screen.localizedName
                popup.addItem(withTitle: "[\(i)] \(name) (\(Int(f.width))×\(Int(f.height)))")
            }
            if let idx = config.screenIndex, idx + 1 < popup.numberOfItems {
                popup.selectItem(at: idx + 1)
            } else {
                popup.selectItem(at: 0)
            }
        }

        if let stack = launcherRecentStack {
            for v in stack.arrangedSubviews {
                stack.removeArrangedSubview(v)
                v.removeFromSuperview()
            }
            for entry in recents.prefix(5) {
                let btn = NSButton(title: entry, target: self, action: #selector(pickRecentDeck(_:)))
                btn.bezelStyle = .recessed
                btn.font = NSFont.monospacedSystemFont(ofSize: 11.5, weight: .regular)
                btn.alignment = .left
                btn.lineBreakMode = .byTruncatingMiddle
                btn.toolTip = entry
                stack.addArrangedSubview(btn)
                btn.widthAnchor.constraint(equalTo: stack.widthAnchor).isActive = true
            }
        }
    }

    @objc private func chooseDeckFile() {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.allowedContentTypes = [.html]
        panel.message = "Choose an HTML slide deck to present in Cue"
        if panel.runModal() == .OK, let url = panel.url {
            launcherURLField?.stringValue = url.path
            launcherErrorLabel?.isHidden = true
        }
    }

    @objc private func pickRecentDeck(_ sender: NSButton) {
        launcherURLField?.stringValue = sender.title
        launcherErrorLabel?.isHidden = true
        launchFromLauncher()
    }

    @objc private func launchFromLauncher() {
        let raw = launcherURLField?.stringValue.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard let resolved = resolveTarget(raw) else {
            launcherErrorLabel?.stringValue = "Could not open '\(raw)'. Enter an https:// URL or an existing HTML file."
            launcherErrorLabel?.isHidden = false
            return
        }
        launcherErrorLabel?.isHidden = true
        RecentDecks.record(raw)

        config.targetURL = resolved.url
        config.isLocalFile = resolved.isLocalFile
        config.readAccessDir = resolved.readAccessDir
        config.presenterMode = (launcherPresenterCheck?.state == .on)
        config.startWindowed = (launcherWindowedCheck?.state == .on)
        stageModeActive = !config.startWindowed

        if let popup = launcherScreenPopup {
            let sel = popup.indexOfSelectedItem
            config.screenIndex = (sel > 0) ? (sel - 1) : nil
        }

        launcherWindow?.orderOut(nil)
        launchCurrentConfig()
    }

    private func launchCurrentConfig() {
        guard config.targetURL != nil else { return }
        if let url = config.targetURL {
            RecentDecks.record(url.isFileURL ? url.path : url.absoluteString)
        }
        scene = .deck
        audienceWaitingForDisplay = false
        let initialScreen = resolveInitialAudienceScreen()
        targetAudienceDisplayID = initialScreen.displayID
        preferredAudienceDisplayID = initialScreen.displayID

        if let existingWin = audienceWindow, let existingWV = audienceWebView {
            audienceSupportsAnnotations = false
            loadDeck(into: existingWV, isPresenter: false)
            applyWindowChromeForStageMode()
            existingWin.makeKeyAndOrderFront(nil)
            existingWin.makeFirstResponder(existingWV)
            if let pWV = presenterWebView {
                loadDeck(into: pWV, isPresenter: true)
            } else if config.presenterMode {
                openOrFocusPresenterWindow()
            }
        } else {
            audienceSupportsAnnotations = false
            createAudienceWindow()
            if config.presenterMode {
                openOrFocusPresenterWindow()
            }
        }

        ensureHudPanel()
        overlay.updateScreen(resolvedAudienceScreen())
        controlServer.updateMetadata(url: config.targetURL?.absoluteString, presenterOpen: presenterWindow != nil)
        NSApp.activate(ignoringOtherApps: true)
        applyPresentationState(appIsActive: true)
    }

    // MARK: - Stable Display Resolution, Hot-Plug Recovery & StageScene Presentation Lock

    private func resolveInitialAudienceScreen() -> NSScreen {
        let screens = NSScreen.screens
        guard !screens.isEmpty else { return NSScreen.main! }
        if let requested = config.screenIndex, requested >= 0, requested < screens.count {
            return screens[requested]
        }
        if config.presenterMode && screens.count > 1 {
            return screens[1]
        }
        let mouse = NSEvent.mouseLocation
        if let hit = screens.firstIndex(where: { NSMouseInRect(mouse, $0.frame, false) }) {
            return screens[hit]
        }
        return screens[0]
    }

    private func screen(for displayID: CGDirectDisplayID?) -> NSScreen? {
        guard let displayID else { return nil }
        return NSScreen.screens.first(where: { $0.displayID == displayID })
    }

    private func resolvedAudienceScreen() -> NSScreen {
        if let match = screen(for: targetAudienceDisplayID) {
            return match
        }
        if let preferred = screen(for: preferredAudienceDisplayID) {
            targetAudienceDisplayID = preferred.displayID
            return preferred
        }
        let screens = NSScreen.screens
        if let presenterID = presenterWindow?.screen?.displayID,
           let external = screens.first(where: { $0.displayID != presenterID }) {
            targetAudienceDisplayID = external.displayID
            return external
        }
        return screens.first ?? NSScreen.main!
    }

    private func isMultiScreenPresenter() -> Bool {
        guard let presenterWindow, NSScreen.screens.count > 1 else { return false }
        let audID = resolvedAudienceScreen().displayID
        let presID = presenterWindow.screen?.displayID
        if let audID, let presID {
            return audID != presID
        }
        return true
    }

    @objc private func handleScreenParametersDidChange() {
        let screens = NSScreen.screens
        guard !screens.isEmpty else { return }

        if let preferredID = preferredAudienceDisplayID, let returned = screen(for: preferredID) {
            // Replugged projector returned: restore audience stage automatically.
            targetAudienceDisplayID = returned.displayID
            audienceWaitingForDisplay = false
            audienceWindow?.orderFrontRegardless()
        } else if screen(for: targetAudienceDisplayID) == nil {
            // Active audience display disconnected.
            let presID = presenterWindow?.screen?.displayID ?? screens[0].displayID
            if let replacement = screens.first(where: { $0.displayID != presID }) {
                targetAudienceDisplayID = replacement.displayID
                audienceWaitingForDisplay = false
                audienceWindow?.orderFrontRegardless()
            } else if presenterWindow != nil {
                // Only laptop screen left: keep Presenter Console usable and park Audience safely.
                audienceWaitingForDisplay = true
                audienceWindow?.level = .normal
                audienceWindow?.orderBack(nil)
                if let pWin = presenterWindow {
                    let vf = screens[0].visibleFrame
                    if !vf.intersects(pWin.frame) {
                        pWin.setFrame(
                            NSRect(
                                x: vf.minX + 40,
                                y: vf.minY + 40,
                                width: min(1240, vf.width - 80),
                                height: min(820, vf.height - 80)
                            ),
                            display: true
                        )
                    }
                    pWin.makeKeyAndOrderFront(nil)
                }
            } else {
                targetAudienceDisplayID = screens[0].displayID
                audienceWaitingForDisplay = false
            }
        } else if audienceWaitingForDisplay && screens.count > 1 {
            let presID = presenterWindow?.screen?.displayID ?? screens[0].displayID
            if let external = screens.first(where: { $0.displayID != presID }) {
                targetAudienceDisplayID = external.displayID
                preferredAudienceDisplayID = external.displayID
                audienceWaitingForDisplay = false
                audienceWindow?.orderFrontRegardless()
            }
        }

        overlay.updateScreen(resolvedAudienceScreen())
        if launcherWindow?.isVisible == true {
            refreshLauncherDynamicFields()
        }
        applyPresentationState(appIsActive: NSApp.isActive)
        repositionHudPanel()
    }

    private func applyPresentationState(appIsActive: Bool) {
        guard let audienceWindow else { return }
        let launcherOpen = (launcherWindow?.isVisible == true)

        if audienceWaitingForDisplay || !stageModeActive || launcherOpen {
            NSApp.presentationOptions = []
            audienceWindow.level = .normal
            syncFullScreenControls()
            return
        }

        let targetScreen = resolvedAudienceScreen()
        let multiScreen = isMultiScreenPresenter()

        if multiScreen {
            // Multi-display presenter: keep laptop menu bar normal while keeping Audience Stage locked
            // above the projector menu bar even when speaker clicks another app (lowers only for .external).
            NSApp.presentationOptions = []
            if scene.baseScene == .external {
                audienceWindow.level = .normal
            } else {
                audienceWindow.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.mainMenuWindow)) + 1)
                audienceWindow.setFrame(targetScreen.frame, display: true)
            }
        } else {
            // 1-screen stage: drop cleanly on Cmd+Tab or external demo; lock above menu bar & Dock while active.
            if !appIsActive || scene.baseScene == .external {
                NSApp.presentationOptions = []
                audienceWindow.level = .normal
            } else {
                // Set presentationOptions and window level BEFORE setFrame so macOS never clamps beneath the menu bar.
                NSApp.presentationOptions = config.allowMenuHover
                    ? [.autoHideMenuBar, .autoHideDock]
                    : [.hideMenuBar, .hideDock]
                audienceWindow.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.mainMenuWindow)) + 1)
                audienceWindow.setFrame(targetScreen.frame, display: true)
                audienceWindow.orderFrontRegardless()
            }
        }
        syncFullScreenControls()
        repositionHudPanel()
    }

    // MARK: - Native Floating Stage Bar HUD (invisible at rest; top-right hover or Cmd+K)

    private func ensureHudPanel() {
        if hudPanel != nil { return }

        let panel = StageHudPanel(
            contentRect: NSRect(x: 0, y: 0, width: 470, height: 38),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = true
        panel.hidesOnDeactivate = true
        panel.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
        // Keep the floating Stage Bar above OverlayPanel (.screenSaver) so Draw/Curtain stay toggleable.
        panel.level = NSWindow.Level(rawValue: NSWindow.Level.screenSaver.rawValue + 1)
        panel.alphaValue = 0
        panel.ignoresMouseEvents = true

        let effect = NSVisualEffectView(frame: panel.contentView!.bounds)
        effect.autoresizingMask = [.width, .height]
        effect.material = .hudWindow
        effect.blendingMode = .behindWindow
        effect.state = .active
        effect.wantsLayer = true
        effect.layer?.cornerRadius = 8
        effect.layer?.borderWidth = 1
        effect.layer?.borderColor = NSColor.white.withAlphaComponent(0.16).cgColor
        effect.appearance = NSAppearance(named: .darkAqua)
        panel.contentView = effect

        let stack = NSStackView()
        stack.orientation = .horizontal
        stack.alignment = .centerY
        stack.spacing = 4
        stack.edgeInsets = NSEdgeInsets(top: 5, left: 8, bottom: 5, right: 8)
        stack.translatesAutoresizingMaskIntoConstraints = false
        effect.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: effect.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: effect.trailingAnchor),
            stack.topAnchor.constraint(equalTo: effect.topAnchor),
            stack.bottomAnchor.constraint(equalTo: effect.bottomAnchor),
        ])

        func hudButton(_ title: String, tip: String, action: Selector) -> NSButton {
            let b = NSButton(title: title, target: self, action: action)
            b.bezelStyle = .recessed
            b.isBordered = false
            b.font = NSFont.systemFont(ofSize: 12, weight: .medium)
            b.contentTintColor = .white
            b.toolTip = tip
            b.setContentHuggingPriority(.required, for: .horizontal)
            return b
        }

        func hudSep() -> NSView {
            let v = NSView()
            v.wantsLayer = true
            v.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.18).cgColor
            v.translatesAutoresizingMaskIntoConstraints = false
            NSLayoutConstraint.activate([
                v.widthAnchor.constraint(equalToConstant: 1),
                v.heightAnchor.constraint(equalToConstant: 16),
            ])
            return v
        }

        stack.addArrangedSubview(hudButton("←", tip: "Previous Slide (⌘[)", action: #selector(navPrevSlide)))
        stack.addArrangedSubview(hudButton("→", tip: "Next Slide (⌘])", action: #selector(navNextSlide)))
        stack.addArrangedSubview(hudSep())
        let laserBtn = hudButton("Laser", tip: "Laser Pointer (l · ⌃⌥L)", action: #selector(toggleStageLaser))
        let drawBtn = hudButton("Draw", tip: "Draw & Shapes (d · ⌃⌥D)", action: #selector(toggleStageDraw))
        hudLaserButton = laserBtn
        hudDrawButton = drawBtn
        stack.addArrangedSubview(laserBtn)
        stack.addArrangedSubview(drawBtn)
        stack.addArrangedSubview(hudSep())
        stack.addArrangedSubview(hudButton("Overview", tip: "Slide Overview (o)", action: #selector(navOverview)))
        stack.addArrangedSubview(hudButton("Presenter", tip: "Presenter View (⌘P)", action: #selector(openOrFocusPresenterWindow)))
        stack.addArrangedSubview(hudButton("Notes", tip: "Speaker Notes (s)", action: #selector(navNotes)))
        stack.addArrangedSubview(hudButton("Theme", tip: "Switch Dark / Light Theme (t)", action: #selector(navTheme)))
        stack.addArrangedSubview(hudSep())

        let fsBtn = hudButton(stageModeActive ? "Window" : "Full Screen", tip: "Enter / Exit Full Screen (f or ⌘⇧F)", action: #selector(toggleStageMode))
        hudFullScreenButton = fsBtn
        stack.addArrangedSubview(fsBtn)

        let moreBtn = hudButton("More ▾", tip: "All options (⌘K)", action: #selector(showHudMenu(_:)))
        stack.addArrangedSubview(moreBtn)
        hudMoreButton = moreBtn

        panel.setContentSize(stack.fittingSize)
        hudPanel = panel
        syncHudAnnotationButtons()
        syncFullScreenControls()
        repositionHudPanel()
    }

    private func syncFullScreenControls() {
        fullScreenMenuItem?.title = stageModeActive ? "Exit Full Screen" : "Enter Full Screen"
        toolbarMenuItem?.title = hudVisible ? "Hide Toolbar" : "Show Toolbar"
        if let fsBtn = hudFullScreenButton {
            let nextTitle = stageModeActive ? "Window" : "Full Screen"
            if fsBtn.title != nextTitle {
                fsBtn.title = nextTitle
                if let stack = fsBtn.superview as? NSStackView, let panel = hudPanel {
                    panel.setContentSize(stack.fittingSize)
                    repositionHudPanel()
                }
            }
        }
    }

    private func syncHudAnnotationButtons() {
        hudLaserButton?.contentTintColor = (overlay.tool == .laser) ? .systemRed : .white
        hudDrawButton?.contentTintColor = overlay.tool.capturesMouse ? .systemRed : .white
    }

    private func repositionHudPanel() {
        guard let panel = hudPanel, let win = audienceWindow else { return }
        let frame = win.frame
        let size = panel.frame.size
        let x = frame.maxX - size.width - 14
        let y = frame.maxY - size.height - 14
        panel.setFrameOrigin(NSPoint(x: x, y: y))
    }

    private func setHudVisible(_ visible: Bool, pinned: Bool = false) {
        guard let panel = hudPanel else { return }
        hudHideTimer?.invalidate()
        hudHideTimer = nil
        hudPinned = visible && pinned

        if visible {
            repositionHudPanel()
            if !panel.isVisible {
                panel.orderFront(nil)
            }
            panel.ignoresMouseEvents = false
            if !hudVisible {
                hudVisible = true
                NSAnimationContext.runAnimationGroup { ctx in
                    ctx.duration = 0.14
                    panel.animator().alphaValue = 1
                }
            }
        } else {
            if hudVisible || panel.alphaValue > 0 {
                hudVisible = false
                panel.ignoresMouseEvents = true
                NSAnimationContext.runAnimationGroup { ctx in
                    ctx.duration = 0.16
                    panel.animator().alphaValue = 0
                }
            }
        }
        syncFullScreenControls()
    }

    private func scheduleHudAutoHide() {
        guard !hudPinned else { return }
        hudHideTimer?.invalidate()
        hudHideTimer = Timer.scheduledTimer(withTimeInterval: 0.55, repeats: false) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self else { return }
                let mouse = NSEvent.mouseLocation
                if let panel = self.hudPanel, panel.frame.insetBy(dx: -16, dy: -16).contains(mouse) {
                    return
                }
                self.setHudVisible(false, pinned: false)
            }
        }
    }

    private func installMouseMonitor() {
        mouseMonitor = NSEvent.addLocalMonitorForEvents(matching: [.mouseMoved]) { [weak self] event in
            MainActor.assumeIsolated {
                self?.handleMouseMoved()
            }
            return event
        }
    }

    private func installKeyMonitor() {
        keyMonitor = NSEvent.addLocalMonitorForEvents(matching: [.keyDown]) { [weak self] event in
            var consumed = false
            MainActor.assumeIsolated {
                consumed = self?.handleLocalKeyDown(event) ?? false
            }
            return consumed ? nil : event
        }
    }

    private func handleLocalKeyDown(_ event: NSEvent) -> Bool {
        if launcherWindow?.isKeyWindow == true { return false }
        if let firstResp = NSApp.keyWindow?.firstResponder, firstResp is NSTextView { return false }

        let mods = event.modifierFlags.intersection([.command, .control, .option])
        let ch = event.charactersIgnoringModifiers?.lowercased() ?? ""

        // When native OverlayPanel is active, handle Esc, undo, colors, clear, and tool toggles directly.
        if overlay.isVisible {
            if event.keyCode == UInt16(kVK_Escape) {
                if overlay.tool != .off || overlay.curtainActive {
                    overlay.exitToolsKeepingInk()
                } else {
                    overlay.dismissAll()
                }
                if case .curtain(let inner) = scene { scene = inner }
                return true
            }
            if mods == [.command] && ch == "z" {
                overlay.undoStroke()
                return true
            }
            if mods.isEmpty {
                switch ch {
                case "1": overlay.setColorSlot(1); return true
                case "2": overlay.setColorSlot(2); return true
                case "3": overlay.setColorSlot(3); return true
                case "4": overlay.setColorSlot(4); return true
                case "x": overlay.clearInk(); return true
                case "l": overlay.toggle(tool: .laser, on: resolvedAudienceScreen()); return true
                case "d": overlay.toggle(tool: .draw, on: resolvedAudienceScreen()); return true
                case "h": overlay.toggle(tool: .highlighter, on: resolvedAudienceScreen()); return true
                case "e": overlay.toggle(tool: .eraser, on: resolvedAudienceScreen()); return true
                case "a": overlay.toggle(tool: .arrow, on: resolvedAudienceScreen()); return true
                case "r": overlay.toggle(tool: .rect, on: resolvedAudienceScreen()); return true
                case "c": overlay.toggle(tool: .ellipse, on: resolvedAudienceScreen()); return true
                case "i": overlay.toggle(tool: .spotlight, on: resolvedAudienceScreen()); return true
                case "b", ".":
                    overlay.toggleCurtain(on: resolvedAudienceScreen())
                    if overlay.curtainActive {
                        if !scene.isCurtain { scene = .curtain(over: scene) }
                    } else if case .curtain(let inner) = scene {
                        scene = inner
                    }
                    return true
                default: break
                }
            }
            return false
        }

        // On embedded webpage slides, Esc always reclaims focus from cross-origin iframes back to Cue controls.
        if audienceOnEmbedSlide && audienceSupportsAnnotations && mods.isEmpty && event.keyCode == UInt16(kVK_Escape) {
            sendDeckCommand("escapeEmbed")
            return true
        }

        // Plain 'f' toggles Full Screen (matching the browser shortcut), unless typing in an embedded page.
        if !audienceOnEmbedSlide && mods.isEmpty && ch == "f" {
            toggleStageMode()
            return true
        }

        // For decks without built-in Cue annotation runtime (e.g. older decks, diagrams, external URLs),
        // route l / d / i / b / . / x directly to Cue's native OverlayPanel so tools work on EVERY deck.
        if !audienceSupportsAnnotations && mods.isEmpty {
            switch ch {
            case "l": overlay.toggle(tool: .laser, on: resolvedAudienceScreen()); return true
            case "d": overlay.toggle(tool: .draw, on: resolvedAudienceScreen()); return true
            case "h": overlay.toggle(tool: .highlighter, on: resolvedAudienceScreen()); return true
            case "e": overlay.toggle(tool: .eraser, on: resolvedAudienceScreen()); return true
            case "a": overlay.toggle(tool: .arrow, on: resolvedAudienceScreen()); return true
            case "i": overlay.toggle(tool: .spotlight, on: resolvedAudienceScreen()); return true
            case "x": overlay.clearInk(); return true
            case "b", ".":
                overlay.toggleCurtain(on: resolvedAudienceScreen())
                if overlay.curtainActive {
                    if !scene.isCurtain { scene = .curtain(over: scene) }
                } else if case .curtain(let inner) = scene {
                    scene = inner
                }
                return true
            default: break
            }
        }
        return false
    }

    private func handleMouseMoved() {
        guard NSApp.isActive, let win = audienceWindow, win.isVisible, launcherWindow?.isVisible != true else {
            return
        }
        let mouse = NSEvent.mouseLocation
        let f = win.frame
        let hotzone = NSRect(x: f.maxX - 180, y: f.maxY - 64, width: 180, height: 64)
        let overPanel = hudPanel?.frame.insetBy(dx: -18, dy: -18).contains(mouse) ?? false

        if hotzone.contains(mouse) || (hudVisible && overPanel) {
            hudHideTimer?.invalidate()
            if !hudVisible {
                setHudVisible(true, pinned: false)
            }
        } else if hudVisible && !hudPinned {
            scheduleHudAutoHide()
        }
    }

    @objc private func toggleHudPinned() {
        ensureHudPanel()
        if hudVisible {
            setHudVisible(false, pinned: false)
        } else {
            setHudVisible(true, pinned: true)
        }
    }

    @objc private func showHudMenu(_ sender: NSButton) {
        let menu = NSMenu()
        menu.autoenablesItems = false

        func add(_ title: String, key: String = "", mods: NSEvent.ModifierFlags = [.command], action: Selector, enabled: Bool = true) {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
            item.keyEquivalentModifierMask = mods
            item.target = self
            item.isEnabled = enabled
            menu.addItem(item)
        }

        add("Open Presentation…", key: "l", action: #selector(showLauncher))
        add("Reload Presentation", key: "r", action: #selector(reloadDeck))
        add("Restart Current Slide", action: #selector(navReplay))
        add("Copy Slide as PNG", action: #selector(navCopyPng))
        menu.addItem(NSMenuItem.separator())
        add("Laser Pointer", action: #selector(toggleStageLaser))
        add("Draw & Shapes", action: #selector(toggleStageDraw))
        add("Spotlight", action: #selector(toggleStageSpotlight))
        add("Black Screen", action: #selector(toggleStageCurtain))
        add("Clear Drawings", action: #selector(clearStageInk))
        if audienceOnEmbedSlide {
            menu.addItem(NSMenuItem.separator())
            add("Reset Embedded Page", action: #selector(navReloadEmbed))
            add("Open Embedded Page in Browser", action: #selector(navOpenEmbed))
        }
        menu.addItem(NSMenuItem.separator())
        add("Switch to Another App", action: #selector(enterExternalScene))
        add("Return to Slides", action: #selector(returnToSlides))
        menu.addItem(NSMenuItem.separator())
        add(stageModeActive ? "Exit Full Screen" : "Enter Full Screen", key: "f", mods: [.command, .shift], action: #selector(toggleStageMode))
        add("Move to Next Display", key: "d", action: #selector(moveToNextDisplay), enabled: NSScreen.screens.count > 1)
        add("Open in Browser", key: "o", action: #selector(openInBrowser), enabled: config.targetURL != nil)
        menu.addItem(NSMenuItem.separator())
        let quit = NSMenuItem(title: "Quit Cue", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        menu.addItem(quit)

        menu.popUp(positioning: nil, at: NSPoint(x: 0, y: sender.bounds.height + 4), in: sender)
    }

    // MARK: - WebView Factory

    private func makeWebView(isPresenter: Bool, frame: NSRect) -> WKWebView {
        let ucc = WKUserContentController()
        let bootstrap = isPresenter
            ? "window.__CUE__ = true; window.__CUE_PRESENTER__ = true; window.__DECKSTAGE__ = true; window.__DECKSTAGE_PRESENTER__ = true;"
            : "window.__CUE__ = true; window.__DECKSTAGE__ = true;"
        ucc.addUserScript(WKUserScript(source: bootstrap, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        ucc.add(self, name: "deckSync")

        let wkConfig = WKWebViewConfiguration()
        wkConfig.userContentController = ucc
        wkConfig.websiteDataStore = sharedDataStore
        wkConfig.mediaTypesRequiringUserActionForPlayback = []
        wkConfig.preferences.setValue(true, forKey: "developerExtrasEnabled")

        let wv = WKWebView(frame: frame, configuration: wkConfig)
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.autoresizingMask = [.width, .height]
        wv.setValue(false, forKey: "drawsBackground")
        return wv
    }

    private func loadDeck(into webView: WKWebView, isPresenter: Bool) {
        guard let targetURL = config.targetURL else { return }
        if config.isLocalFile, let dir = config.readAccessDir {
            webView.loadFileURL(targetURL, allowingReadAccessTo: dir)
            return
        }
        if isPresenter, var comps = URLComponents(url: targetURL, resolvingAgainstBaseURL: false) {
            var q = comps.queryItems ?? []
            if !q.contains(where: { $0.name == "presenter" }) {
                q.append(URLQueryItem(name: "presenter", value: "1"))
            }
            if !q.contains(where: { $0.name == "stage" }) {
                q.append(URLQueryItem(name: "stage", value: "native"))
            }
            comps.queryItems = q
            if let presenterURL = comps.url {
                webView.load(URLRequest(url: presenterURL))
                return
            }
        }
        webView.load(URLRequest(url: targetURL))
    }

    // MARK: - Windows

    private func createAudienceWindow() {
        let targetScreen = resolvedAudienceScreen()
        let frame = stageModeActive
            ? targetScreen.frame
            : NSRect(
                x: targetScreen.visibleFrame.midX - 640,
                y: targetScreen.visibleFrame.midY - 380,
                width: min(1280, targetScreen.visibleFrame.width - 40),
                height: min(760, targetScreen.visibleFrame.height - 40)
            )
        let style: NSWindow.StyleMask = stageModeActive
            ? [.borderless]
            : [.titled, .closable, .miniaturizable, .resizable]

        let win = StageWindow(contentRect: frame, styleMask: style, backing: .buffered, defer: false)
        win.title = "Cue"
        win.backgroundColor = NSColor(calibratedRed: 0.055, green: 0.075, blue: 0.063, alpha: 1.0)
        win.isOpaque = true
        win.hasShadow = !stageModeActive
        win.collectionBehavior = [.moveToActiveSpace, .fullScreenNone]

        let wv = makeWebView(isPresenter: false, frame: win.contentView!.bounds)
        win.contentView = wv
        audienceWindow = win
        audienceWebView = wv

        loadDeck(into: wv, isPresenter: false)
        win.makeKeyAndOrderFront(nil)
        win.makeFirstResponder(wv)
    }

    private func applyWindowChromeForStageMode() {
        guard let win = audienceWindow else { return }
        let targetScreen = resolvedAudienceScreen()
        if stageModeActive {
            win.styleMask = [.borderless]
            win.hasShadow = false
            win.setFrame(targetScreen.frame, display: true)
        } else {
            win.styleMask = [.titled, .closable, .miniaturizable, .resizable]
            win.title = "Cue"
            win.hasShadow = true
            let vf = targetScreen.visibleFrame
            win.setFrame(
                NSRect(
                    x: vf.midX - 640,
                    y: vf.midY - 380,
                    width: min(1280, vf.width - 40),
                    height: min(760, vf.height - 40)
                ),
                display: true
            )
        }
    }

    @objc private func openOrFocusPresenterWindow() {
        guard config.targetURL != nil else {
            showLauncher()
            return
        }
        if let existing = presenterWindow {
            existing.makeKeyAndOrderFront(nil)
            applyPresentationState(appIsActive: NSApp.isActive)
            return
        }
        let screens = NSScreen.screens
        let audID = resolvedAudienceScreen().displayID
        let hostScreen = screens.first(where: { $0.displayID != audID }) ?? screens.first ?? NSScreen.main!
        let vf = hostScreen.visibleFrame
        let rect = NSRect(
            x: vf.minX + 40,
            y: vf.minY + 40,
            width: min(1240, vf.width - 80),
            height: min(820, vf.height - 80)
        )
        let win = NSWindow(
            contentRect: rect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        win.title = "Cue Presenter"
        win.isReleasedWhenClosed = false
        NotificationCenter.default.addObserver(forName: NSWindow.willCloseNotification, object: win, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.presenterWindow = nil
                self?.presenterWebView = nil
                self?.audienceWaitingForDisplay = false
                self?.controlServer.updateMetadata(url: self?.config.targetURL?.absoluteString, presenterOpen: false)
                self?.applyPresentationState(appIsActive: NSApp.isActive)
            }
        }

        let wv = makeWebView(isPresenter: true, frame: win.contentView!.bounds)
        win.contentView = wv
        presenterWindow = win
        presenterWebView = wv

        loadDeck(into: wv, isPresenter: true)
        win.makeKeyAndOrderFront(nil)
        controlServer.updateMetadata(url: config.targetURL?.absoluteString, presenterOpen: true)
        applyPresentationState(appIsActive: NSApp.isActive)
    }

    // MARK: - Actions & Menu

    private func setupMenus() {
        let mainMenu = NSMenu()

        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Open Presentation…", action: #selector(showLauncher), keyEquivalent: "l")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Quit Cue", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        mainMenu.addItem(appItem)

        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu
        mainMenu.addItem(editItem)

        let slideItem = NSMenuItem()
        let slideMenu = NSMenu(title: "Slide")
        slideMenu.addItem(withTitle: "Next Slide", action: #selector(navNextSlide), keyEquivalent: "]")
        slideMenu.addItem(withTitle: "Previous Slide", action: #selector(navPrevSlide), keyEquivalent: "[")
        slideMenu.addItem(withTitle: "Slide Overview", action: #selector(navOverview), keyEquivalent: "")
        slideMenu.addItem(withTitle: "Restart Current Slide", action: #selector(navReplay), keyEquivalent: "")
        slideMenu.addItem(withTitle: "Speaker Notes", action: #selector(navNotes), keyEquivalent: "")
        slideMenu.addItem(NSMenuItem.separator())
        slideMenu.addItem(withTitle: "Copy Slide as PNG", action: #selector(navCopyPng), keyEquivalent: "")
        slideMenu.addItem(withTitle: "Reload Presentation", action: #selector(reloadDeck), keyEquivalent: "r")
        slideMenu.addItem(withTitle: "Open in Browser", action: #selector(openInBrowser), keyEquivalent: "o")
        slideItem.submenu = slideMenu
        mainMenu.addItem(slideItem)

        let annotateItem = NSMenuItem()
        let annotateMenu = NSMenu(title: "Annotate")
        annotateMenu.addItem(withTitle: "Laser Pointer", action: #selector(toggleStageLaser), keyEquivalent: "")
        annotateMenu.addItem(withTitle: "Draw & Shapes", action: #selector(toggleStageDraw), keyEquivalent: "")
        annotateMenu.addItem(withTitle: "Spotlight", action: #selector(toggleStageSpotlight), keyEquivalent: "")
        annotateMenu.addItem(withTitle: "Black Screen", action: #selector(toggleStageCurtain), keyEquivalent: "")
        annotateMenu.addItem(NSMenuItem.separator())
        annotateMenu.addItem(withTitle: "Clear Drawings", action: #selector(clearStageInk), keyEquivalent: "")
        annotateItem.submenu = annotateMenu
        mainMenu.addItem(annotateItem)

        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        let fsItem = NSMenuItem(
            title: stageModeActive ? "Exit Full Screen" : "Enter Full Screen",
            action: #selector(toggleStageMode),
            keyEquivalent: "f"
        )
        fsItem.keyEquivalentModifierMask = [.command, .shift]
        viewMenu.addItem(fsItem)
        fullScreenMenuItem = fsItem
        let tbItem = NSMenuItem(title: "Show Toolbar", action: #selector(toggleHudPinned), keyEquivalent: "k")
        viewMenu.addItem(tbItem)
        toolbarMenuItem = tbItem
        viewMenu.addItem(withTitle: "Presenter View", action: #selector(openOrFocusPresenterWindow), keyEquivalent: "p")
        viewMenu.addItem(withTitle: "Switch Dark / Light Theme", action: #selector(navTheme), keyEquivalent: "")
        viewMenu.addItem(withTitle: "Move to Next Display", action: #selector(moveToNextDisplay), keyEquivalent: "d")
        viewMenu.addItem(NSMenuItem.separator())
        viewMenu.addItem(withTitle: "Switch to Another App", action: #selector(enterExternalScene), keyEquivalent: "")
        viewMenu.addItem(withTitle: "Return to Slides", action: #selector(returnToSlides), keyEquivalent: "")
        viewItem.submenu = viewMenu
        mainMenu.addItem(viewItem)

        NSApp.mainMenu = mainMenu
    }

    private func sendDeckCommand(_ cmd: String, fallbackKey: String? = nil) {
        let targetWV = (presenterWindow?.isKeyWindow == true ? presenterWebView : audienceWebView) ?? audienceWebView
        guard let wv = targetWV else { return }
        let fallbackJS: String
        if let key = fallbackKey {
            fallbackJS = "else { document.dispatchEvent(new KeyboardEvent('keydown', { key: '\(key)', bubbles: true })); }"
        } else {
            fallbackJS = ""
        }
        let js = """
        (function() {
          window.focus();
          if (document.activeElement && document.activeElement.tagName === 'IFRAME') {
            document.activeElement.blur();
          }
          if (typeof window.__cueCommand === 'function') {
            window.__cueCommand('\(cmd)');
          } else if (typeof window.__deckstageCommand === 'function') {
            window.__deckstageCommand('\(cmd)');
          } else if (typeof window.__deckstageNav === 'function') {
            window.__deckstageNav('\(cmd)');
          } \(fallbackJS)
        })();
        """
        wv.evaluateJavaScript(js, completionHandler: nil)
    }

    @objc private func navPrevSlide() { sendDeckCommand("prev", fallbackKey: "ArrowLeft") }
    @objc private func navNextSlide() { sendDeckCommand("next", fallbackKey: "ArrowRight") }
    @objc private func navOverview() { sendDeckCommand("overview", fallbackKey: "o") }
    @objc private func navNotes() { sendDeckCommand("notes", fallbackKey: "s") }
    @objc private func navTheme() { sendDeckCommand("theme", fallbackKey: "t") }
    @objc private func navReplay() { sendDeckCommand("replay", fallbackKey: "r") }
    @objc private func navReloadEmbed() { sendDeckCommand("reloadEmbed") }
    @objc private func navOpenEmbed() { sendDeckCommand("openEmbed") }
    @objc private func navCopyPng() { sendDeckCommand("copyPng") }

    private func useNativeOverlayForAnnotations() -> Bool {
        scene.baseScene == .external || audienceWebView == nil || !audienceSupportsAnnotations || overlay.isVisible
    }

    @objc private func toggleStageLaser() {
        if useNativeOverlayForAnnotations() {
            overlay.toggle(tool: .laser, on: resolvedAudienceScreen())
        } else {
            sendDeckCommand("laser", fallbackKey: "l")
        }
    }

    @objc private func toggleStageDraw() {
        if useNativeOverlayForAnnotations() {
            overlay.toggle(tool: .draw, on: resolvedAudienceScreen())
        } else {
            sendDeckCommand("pen", fallbackKey: "d")
        }
    }

    @objc private func toggleStageSpotlight() {
        if useNativeOverlayForAnnotations() {
            overlay.toggle(tool: .spotlight, on: resolvedAudienceScreen())
        } else {
            sendDeckCommand("spotlight", fallbackKey: "i")
        }
    }

    @objc private func toggleStageCurtain() {
        if useNativeOverlayForAnnotations() {
            overlay.toggleCurtain(on: resolvedAudienceScreen())
            if overlay.curtainActive {
                if !scene.isCurtain { scene = .curtain(over: scene) }
            } else if case .curtain(let inner) = scene {
                scene = inner
            }
        } else {
            sendDeckCommand("curtain", fallbackKey: "b")
        }
    }

    @objc private func clearStageInk() {
        if useNativeOverlayForAnnotations() {
            overlay.clearInk()
        } else {
            sendDeckCommand("clearInk", fallbackKey: "x")
        }
    }

    @objc private func toggleStageMode() {
        guard let win = audienceWindow else { return }
        stageModeActive.toggle()
        if stageModeActive {
            // Hide menu bar & Dock BEFORE switching to borderless full-screen frame so macOS never clamps beneath the menu bar.
            NSApp.activate(ignoringOtherApps: true)
            applyPresentationState(appIsActive: true)
            applyWindowChromeForStageMode()
            applyPresentationState(appIsActive: true)
            win.makeKeyAndOrderFront(nil)
            win.orderFrontRegardless()
        } else {
            applyPresentationState(appIsActive: NSApp.isActive)
            applyWindowChromeForStageMode()
            win.makeKeyAndOrderFront(nil)
        }
        if let wv = audienceWebView {
            win.makeFirstResponder(wv)
        }
        syncFullScreenControls()
    }

    @objc private func moveToNextDisplay() {
        let screens = NSScreen.screens
        guard screens.count > 1 else { return }
        let currentID = resolvedAudienceScreen().displayID
        let idx = screens.firstIndex(where: { $0.displayID == currentID }) ?? 0
        let next = screens[(idx + 1) % screens.count]
        targetAudienceDisplayID = next.displayID
        preferredAudienceDisplayID = next.displayID
        audienceWaitingForDisplay = false
        overlay.updateScreen(next)
        applyPresentationState(appIsActive: NSApp.isActive)
    }

    @objc private func enterExternalScene() {
        scene = scene.isCurtain ? .curtain(over: .external) : .external
        setHudVisible(false, pinned: false)
        applyPresentationState(appIsActive: NSApp.isActive)
    }

    @objc private func returnToSlides() {
        overlay.dismissAll()
        scene = .deck
        NSApp.activate(ignoringOtherApps: true)
        if !audienceWaitingForDisplay {
            audienceWindow?.orderFrontRegardless()
        }
        if let presenterWindow {
            presenterWindow.makeKeyAndOrderFront(nil)
            if let pWV = presenterWebView { presenterWindow.makeFirstResponder(pWV) }
        } else {
            audienceWindow?.makeKeyAndOrderFront(nil)
            if let aWV = audienceWebView { audienceWindow?.makeFirstResponder(aWV) }
        }
        applyPresentationState(appIsActive: true)
    }

    @objc private func reloadDeck() {
        audienceSupportsAnnotations = false
        audienceOnEmbedSlide = false
        audienceWebView?.reload()
        presenterWebView?.reload()
    }

    @objc private func openInBrowser() {
        if let url = config.targetURL {
            NSWorkspace.shared.open(url)
        }
    }

    // MARK: - Native Cross-Window Sync Bridge (works for both https:// and file://)

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === audienceWebView {
            Task { @MainActor [weak self, weak webView] in
                guard let self, let webView else { return }
                let supported = (try? await webView.evaluateJavaScript("Boolean(window.__cueSupportsAnnotations)")) as? Bool ?? false
                self.audienceSupportsAnnotations = supported
                let onEmbed = (try? await webView.evaluateJavaScript("Boolean((window.__cueState || window.__deckstageState)?.()?.isEmbed)")) as? Bool ?? false
                self.audienceOnEmbedSlide = onEmbed
            }
        }
        if webView === presenterWebView {
            pushNativeStatusToPresenter()
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "deckSync" else { return }

        if let dict = message.body as? [String: Any], let type = dict["type"] as? String {
            if type == "state", let isEmbed = dict["isEmbed"] as? Bool {
                audienceOnEmbedSlide = isEmbed
            }
            if type == "focusAudience" {
                scene = .deck
                if !audienceWaitingForDisplay {
                    audienceWindow?.orderFrontRegardless()
                }
                applyPresentationState(appIsActive: NSApp.isActive)
                return
            }
            if type == "curtain", let on = dict["on"] as? Bool {
                if on {
                    if !scene.isCurtain { scene = .curtain(over: scene) }
                } else if case .curtain(let inner) = scene {
                    scene = inner
                }
                applyPresentationState(appIsActive: NSApp.isActive)
            }
        }

        guard JSONSerialization.isValidJSONObject(message.body),
              let data = try? JSONSerialization.data(withJSONObject: message.body),
              let json = String(data: data, encoding: .utf8)
        else { return }

        let target: WKWebView? = (message.webView === audienceWebView) ? presenterWebView : audienceWebView
        target?.evaluateJavaScript("window.__deckSyncReceive && window.__deckSyncReceive(\(json));", completionHandler: nil)
    }

    // MARK: - External Link Handoff (Main Frame Only — Embedded Iframes Navigate Normally)

    private func isSameDeckOrigin(_ url: URL) -> Bool {
        guard let targetURL = config.targetURL else { return true }
        if config.isLocalFile {
            return url.isFileURL
        }
        return url.scheme == targetURL.scheme
            && url.host == targetURL.host
            && url.port == targetURL.port
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            if url.query?.contains("presenter=") == true {
                openOrFocusPresenterWindow()
            } else {
                NSWorkspace.shared.open(url)
            }
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void
    ) {
        if navigationAction.targetFrame?.isMainFrame == true,
           navigationAction.navigationType == .linkActivated,
           let url = navigationAction.request.url,
           !isSameDeckOrigin(url) {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }
}

// MARK: - Entry Point

guard let config = parseArgs() else {
    exit(0)
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    app.setActivationPolicy(.regular)
    let delegate = CueApp(config: config)
    app.delegate = delegate
    app.run()
}
