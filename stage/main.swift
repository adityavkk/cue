import AppKit
import Foundation
import UniformTypeIdentifiers
import WebKit

// MARK: - CLI Parsing

struct LaunchConfig {
    var targetURL: URL?
    var isLocalFile: Bool
    var readAccessDir: URL?
    var screenIndex: Int?
    var presenterMode: Bool
    var allowMenuHover: Bool
    var startWindowed: Bool
}

func printUsage() {
    let text = """
    DeckStage — Native macOS Keynote-grade stage presenter for HTML slide decks.

    Usage:
      deckstage [<url-or-html-file>] [options]
      (Run with no arguments or double-click DeckStage.app to open the GUI Launcher.)

    Options:
      --presenter         Open synced Presenter Console alongside Audience Stage
      --screen <index>    Place Audience Stage on a specific display (0, 1, ...)
      --allow-menu-hover  Allow macOS menu bar to appear on top-edge mouse hover
      --windowed          Start in a normal resizable window instead of Stage Lock
      --list-screens      Print available displays and exit
      --help, -h          Show this help

    Controls while presenting:
      Hover top-right / Cmd+K   Show floating Stage Bar (works even over iframes)
      Cmd+L                     Open Deck Launcher (pick URL, file, screen, mode)
      Cmd+[ / Cmd+]             Previous / Next slide (escapes embedded iframes)
      Cmd+P                     Open / focus Presenter Console
      Cmd+Shift+F               Toggle zero-chrome Stage Lock vs. Windowed
      Cmd+D                     Move Stage to next display
      Cmd+R                     Reload deck
      Cmd+O                     Open current deck in default browser
      Cmd+Q                     Quit DeckStage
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
    return (resolvedFile, true, resolvedFile.deletingLastPathComponent())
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
            print("[\(i)] \(name): \(Int(f.width))x\(Int(f.height)) at (\(Int(f.origin.x)), \(Int(f.origin.y)))\(primary)")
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

// MARK: - Borderless Keynote-Grade Stage Window & Non-Activating HUD Panel

final class StageWindow: NSWindow {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}

final class StageHudPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

// MARK: - Recent Decks Store

enum RecentDecks {
    private static let key = "DeckStage.recentDecks.v1"
    static let defaults: [String] = [
        "https://adityavkk.github.io/fleacircus/deck.html",
        "https://adityavkk.github.io/deckstage/kit/starter/",
        "https://adityavkk.github.io/deckstage/references/decks/diagrams/",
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

// MARK: - DeckStage Application Delegate

@MainActor
final class DeckStageApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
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
    private var hudVisible = false
    private var hudPinned = false
    private var hudHideTimer: Timer?
    private var mouseMonitor: Any?

    private var stageModeActive: Bool
    private var activeScreenIndex: Int = 0
    private let sharedDataStore = WKWebsiteDataStore.default()

    init(config: LaunchConfig) {
        self.config = config
        self.stageModeActive = !config.startWindowed
        super.init()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMenus()
        installMouseMonitor()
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

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    // MARK: - GUI Launcher Window

    @objc private func showLauncher() {
        setHudVisible(false, pinned: false)
        // Release Stage Lock so the Launcher window is comfortable and visible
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
        win.title = "DeckStage"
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

        // Heading
        let titleLabel = NSTextField(labelWithString: "DeckStage")
        titleLabel.font = NSFont.systemFont(ofSize: 22, weight: .semibold)
        let subLabel = NSTextField(labelWithString: "Open any HTML slide deck in Keynote-grade fullscreen with zero OS chrome.")
        subLabel.font = NSFont.systemFont(ofSize: 12.5)
        subLabel.textColor = .secondaryLabelColor
        root.addArrangedSubview(titleLabel)
        root.addArrangedSubview(subLabel)
        root.setCustomSpacing(4, after: titleLabel)

        // URL / File row
        let urlLabel = NSTextField(labelWithString: "Deck URL or local HTML file")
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

        // Error label (hidden unless needed)
        let errLabel = NSTextField(labelWithString: "")
        errLabel.font = NSFont.systemFont(ofSize: 11.5)
        errLabel.textColor = .systemRed
        errLabel.isHidden = true
        root.addArrangedSubview(errLabel)
        launcherErrorLabel = errLabel

        // Options row: Display picker + Checkboxes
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
        let presenterCheck = NSButton(checkboxWithTitle: "Open Presenter Console", target: nil, action: nil)
        let windowedCheck = NSButton(checkboxWithTitle: "Start windowed", target: nil, action: nil)
        checksRow.addArrangedSubview(presenterCheck)
        checksRow.addArrangedSubview(windowedCheck)
        root.addArrangedSubview(checksRow)
        launcherPresenterCheck = presenterCheck
        launcherWindowedCheck = windowedCheck

        // Recent decks section
        let recentLbl = NSTextField(labelWithString: "Quick open & recent decks")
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

        // Bottom hint + Present button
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
        let hint = NSTextField(labelWithString: "On stage: hover top-right (or Cmd+K) for controls · Cmd+[/] escapes iframes")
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
        panel.message = "Choose an HTML slide deck to present in DeckStage"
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
        activeScreenIndex = resolveAudienceScreenIndex()

        if let existingWin = audienceWindow, let existingWV = audienceWebView {
            loadDeck(into: existingWV, isPresenter: false)
            applyWindowChromeForStageMode()
            existingWin.makeKeyAndOrderFront(nil)
            if let pWV = presenterWebView {
                loadDeck(into: pWV, isPresenter: true)
            } else if config.presenterMode {
                openOrFocusPresenterWindow()
            }
        } else {
            createAudienceWindow()
            if config.presenterMode {
                openOrFocusPresenterWindow()
            }
        }

        ensureHudPanel()
        NSApp.activate(ignoringOtherApps: true)
        applyPresentationState(appIsActive: true)
    }

    // MARK: - Display Resolution & Presentation Lock

    private func resolveAudienceScreenIndex() -> Int {
        let screens = NSScreen.screens
        guard !screens.isEmpty else { return 0 }
        if let requested = config.screenIndex, requested >= 0, requested < screens.count {
            return requested
        }
        if config.presenterMode && screens.count > 1 {
            return 1
        }
        let mouse = NSEvent.mouseLocation
        if let hit = screens.firstIndex(where: { NSMouseInRect(mouse, $0.frame, false) }) {
            return hit
        }
        return 0
    }

    private func screen(at index: Int) -> NSScreen {
        let screens = NSScreen.screens
        guard !screens.isEmpty else { return NSScreen.main! }
        return screens[max(0, min(index, screens.count - 1))]
    }

    private func applyPresentationState(appIsActive: Bool) {
        guard let audienceWindow else { return }
        let launcherOpen = (launcherWindow?.isVisible == true)
        if !stageModeActive || !appIsActive || launcherOpen {
            NSApp.presentationOptions = []
            audienceWindow.level = .normal
            return
        }

        let targetScreen = screen(at: activeScreenIndex)
        audienceWindow.setFrame(targetScreen.frame, display: true)

        let multiScreenPresenter = (presenterWindow != nil && NSScreen.screens.count > 1)
        if multiScreenPresenter {
            NSApp.presentationOptions = []
            audienceWindow.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.mainMenuWindow)) + 1)
        } else {
            NSApp.presentationOptions = config.allowMenuHover
                ? [.autoHideMenuBar, .autoHideDock]
                : [.hideMenuBar, .hideDock]
            audienceWindow.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.mainMenuWindow)) + 1)
        }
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
        panel.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.mainMenuWindow)) + 2)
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

        stack.addArrangedSubview(hudButton("←", tip: "Previous slide (Cmd+[)", action: #selector(navPrevSlide)))
        stack.addArrangedSubview(hudButton("→", tip: "Next slide (Cmd+])", action: #selector(navNextSlide)))
        stack.addArrangedSubview(hudSep())
        stack.addArrangedSubview(hudButton("Overview", tip: "Slide overview (o)", action: #selector(navOverview)))
        stack.addArrangedSubview(hudButton("Presenter", tip: "Open Presenter Console (Cmd+P)", action: #selector(openOrFocusPresenterWindow)))
        stack.addArrangedSubview(hudButton("Notes", tip: "Toggle speaker notes (s)", action: #selector(navNotes)))
        stack.addArrangedSubview(hudButton("Theme", tip: "Toggle dark / light theme (t)", action: #selector(navTheme)))
        stack.addArrangedSubview(hudSep())

        let moreBtn = hudButton("Menu ▾", tip: "All stage options (Cmd+K)", action: #selector(showHudMenu(_:)))
        stack.addArrangedSubview(moreBtn)
        hudMoreButton = moreBtn

        panel.setContentSize(stack.fittingSize)
        hudPanel = panel
        repositionHudPanel()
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

        add("Open Deck Launcher…", key: "l", action: #selector(showLauncher))
        add("Reload Deck", key: "r", action: #selector(reloadDeck))
        add("Replay Current Slide", action: #selector(navReplay))
        menu.addItem(NSMenuItem.separator())
        add("Reload Embedded Page", action: #selector(navReloadEmbed))
        add("Open Embedded Page in Browser", action: #selector(navOpenEmbed))
        menu.addItem(NSMenuItem.separator())
        add(stageModeActive ? "Switch to Windowed Mode" : "Lock Zero-Chrome Stage", key: "f", mods: [.command, .shift], action: #selector(toggleStageMode))
        add("Move Stage to Next Display", key: "d", action: #selector(moveToNextDisplay), enabled: NSScreen.screens.count > 1)
        add("Open Deck in Default Browser", key: "o", action: #selector(openInBrowser), enabled: config.targetURL != nil)
        menu.addItem(NSMenuItem.separator())
        let quit = NSMenuItem(title: "Quit DeckStage", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        menu.addItem(quit)

        menu.popUp(positioning: nil, at: NSPoint(x: 0, y: sender.bounds.height + 4), in: sender)
    }

    // MARK: - WebView Factory

    private func makeWebView(isPresenter: Bool, frame: NSRect) -> WKWebView {
        let ucc = WKUserContentController()
        let bootstrap = isPresenter
            ? "window.__DECKSTAGE__ = true; window.__DECKSTAGE_PRESENTER__ = true;"
            : "window.__DECKSTAGE__ = true;"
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
        let targetScreen = screen(at: activeScreenIndex)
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
        win.title = "DeckStage"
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
    }

    private func applyWindowChromeForStageMode() {
        guard let win = audienceWindow else { return }
        let targetScreen = screen(at: activeScreenIndex)
        if stageModeActive {
            win.styleMask = [.borderless]
            win.hasShadow = false
            win.setFrame(targetScreen.frame, display: true)
        } else {
            win.styleMask = [.titled, .closable, .miniaturizable, .resizable]
            win.title = "DeckStage"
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
        let presenterScreenIndex = (screens.count > 1 && activeScreenIndex != 0) ? 0 : activeScreenIndex
        let hostScreen = screen(at: presenterScreenIndex)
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
        win.title = "DeckStage Presenter"
        win.isReleasedWhenClosed = false
        NotificationCenter.default.addObserver(forName: NSWindow.willCloseNotification, object: win, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.presenterWindow = nil
                self?.presenterWebView = nil
                self?.applyPresentationState(appIsActive: NSApp.isActive)
            }
        }

        let wv = makeWebView(isPresenter: true, frame: win.contentView!.bounds)
        win.contentView = wv
        presenterWindow = win
        presenterWebView = wv

        loadDeck(into: wv, isPresenter: true)
        win.makeKeyAndOrderFront(nil)
        applyPresentationState(appIsActive: NSApp.isActive)
    }

    // MARK: - Actions & Menu

    private func setupMenus() {
        let mainMenu = NSMenu()

        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Open Deck Launcher…", action: #selector(showLauncher), keyEquivalent: "l")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Quit DeckStage", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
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

        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "Stage")
        viewMenu.addItem(withTitle: "Toggle Stage Bar", action: #selector(toggleHudPinned), keyEquivalent: "k")
        viewMenu.addItem(NSMenuItem.separator())
        viewMenu.addItem(withTitle: "Previous Slide", action: #selector(navPrevSlide), keyEquivalent: "[")
        viewMenu.addItem(withTitle: "Next Slide", action: #selector(navNextSlide), keyEquivalent: "]")
        viewMenu.addItem(NSMenuItem.separator())
        let toggleItem = NSMenuItem(title: "Toggle Zero-Chrome Stage", action: #selector(toggleStageMode), keyEquivalent: "f")
        toggleItem.keyEquivalentModifierMask = [.command, .shift]
        viewMenu.addItem(toggleItem)
        viewMenu.addItem(withTitle: "Open Presenter Console", action: #selector(openOrFocusPresenterWindow), keyEquivalent: "p")
        viewMenu.addItem(withTitle: "Move Stage to Next Display", action: #selector(moveToNextDisplay), keyEquivalent: "d")
        viewMenu.addItem(NSMenuItem.separator())
        viewMenu.addItem(withTitle: "Reload Deck", action: #selector(reloadDeck), keyEquivalent: "r")
        viewMenu.addItem(withTitle: "Open in Default Browser", action: #selector(openInBrowser), keyEquivalent: "o")
        viewItem.submenu = viewMenu
        mainMenu.addItem(viewItem)

        NSApp.mainMenu = mainMenu
    }

    private func sendDeckCommand(_ cmd: String, fallbackKey: String? = nil) {
        guard let wv = audienceWebView else { return }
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
          if (typeof window.__deckstageNav === 'function') {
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

    @objc private func toggleStageMode() {
        guard let win = audienceWindow else { return }
        stageModeActive.toggle()
        applyWindowChromeForStageMode()
        win.makeKeyAndOrderFront(nil)
        applyPresentationState(appIsActive: NSApp.isActive)
    }

    @objc private func moveToNextDisplay() {
        let count = NSScreen.screens.count
        guard count > 1 else { return }
        activeScreenIndex = (activeScreenIndex + 1) % count
        applyPresentationState(appIsActive: NSApp.isActive)
    }

    @objc private func reloadDeck() {
        audienceWebView?.reload()
        presenterWebView?.reload()
    }

    @objc private func openInBrowser() {
        if let url = config.targetURL {
            NSWorkspace.shared.open(url)
        }
    }

    // MARK: - Native Cross-Window Sync Bridge (works for both https:// and file://)

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "deckSync",
              JSONSerialization.isValidJSONObject(message.body),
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
        // Only hand off main-frame external link clicks to the default browser;
        // links inside embedded <iframe> slides (e.g. fleacircus.dev) stay inside the frame.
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
    let delegate = DeckStageApp(config: config)
    app.delegate = delegate
    app.run()
}
