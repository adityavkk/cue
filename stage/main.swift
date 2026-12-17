import AppKit
import Foundation
import WebKit

// MARK: - CLI Configuration

struct LaunchConfig {
    let targetURL: URL
    let isLocalFile: Bool
    let readAccessDir: URL?
    var screenIndex: Int?
    var presenterMode: Bool
    var allowMenuHover: Bool
    var startWindowed: Bool
}

func printUsage() {
    let msg = """
    deckstage - Native Keynote-grade macOS stage presenter for HTML slide decks

    Usage:
      deckstage <url-or-html-file> [options]

    Examples:
      deckstage https://adityavkk.github.io/fleacircus/deck.html
      deckstage slides/index.html
      deckstage slides/index.html --presenter
      deckstage https://adityavkk.github.io/fleacircus/deck.html --screen 1

    Options:
      --presenter         Open synced Presenter Console alongside Audience Stage
      --screen <index>    Target display index (0 = primary, 1 = external, ...)
      --allow-menu-hover  Auto-hide menu bar on hover instead of strict lock
      --windowed          Start in a regular window (toggle stage with Cmd+Shift+F)
      --list-screens      Print available displays and exit
      -h, --help          Show this help message

    Shortcuts while presenting:
      Arrow keys / Space  Advance / step back through slides
      Cmd+Shift+F         Toggle zero-chrome stage mode vs regular window
      Cmd+P               Open / focus synced Presenter Console
      Cmd+D               Move audience stage to next display
      Cmd+R               Reload deck
      Cmd+O               Open deck URL in default browser
      Cmd+Tab             Switch cleanly to another app (restores OS menu bar)
      Cmd+Q               Quit DeckStage
    """
    print(msg)
}

func parseArgs() -> LaunchConfig? {
    let args = Array(CommandLine.arguments.dropFirst())
    if args.isEmpty || args.contains("-h") || args.contains("--help") {
        printUsage()
        return nil
    }
    if args.contains("--list-screens") {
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

    guard let rawTarget = targetArg else {
        fputs("error: missing <url-or-html-file>\n", stderr)
        printUsage()
        exit(2)
    }

    if rawTarget.hasPrefix("http://") || rawTarget.hasPrefix("https://") {
        guard let url = URL(string: rawTarget) else {
            fputs("error: invalid URL '\(rawTarget)'\n", stderr)
            exit(2)
        }
        return LaunchConfig(
            targetURL: url,
            isLocalFile: false,
            readAccessDir: nil,
            screenIndex: screenIndex,
            presenterMode: presenterMode,
            allowMenuHover: allowMenuHover,
            startWindowed: startWindowed
        )
    }

    let expanded = (rawTarget as NSString).expandingTildeInPath
    let fileURL = URL(fileURLWithPath: expanded).standardizedFileURL
    var isDir: ObjCBool = false
    guard FileManager.default.fileExists(atPath: fileURL.path, isDirectory: &isDir) else {
        fputs("error: file not found: \(fileURL.path)\n", stderr)
        exit(2)
    }
    let resolvedFile = isDir.boolValue ? fileURL.appendingPathComponent("index.html") : fileURL
    guard FileManager.default.fileExists(atPath: resolvedFile.path) else {
        fputs("error: file not found: \(resolvedFile.path)\n", stderr)
        exit(2)
    }
    return LaunchConfig(
        targetURL: resolvedFile,
        isLocalFile: true,
        readAccessDir: resolvedFile.deletingLastPathComponent(),
        screenIndex: screenIndex,
        presenterMode: presenterMode,
        allowMenuHover: allowMenuHover,
        startWindowed: startWindowed
    )
}

// MARK: - Borderless Keynote-Grade Stage Window

final class StageWindow: NSWindow {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}

// MARK: - DeckStage Application Delegate

@MainActor
final class DeckStageApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private let config: LaunchConfig
    private var audienceWindow: NSWindow!
    private var audienceWebView: WKWebView!
    private var presenterWindow: NSWindow?
    private var presenterWebView: WKWebView?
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
        activeScreenIndex = resolveAudienceScreenIndex()
        createAudienceWindow()
        if config.presenterMode {
            openOrFocusPresenterWindow()
        }
        NSApp.activate(ignoringOtherApps: true)
        applyPresentationState(appIsActive: true)
    }

    func applicationDidBecomeActive(_ notification: Notification) {
        applyPresentationState(appIsActive: true)
    }

    func applicationDidResignActive(_ notification: Notification) {
        applyPresentationState(appIsActive: false)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    // MARK: - Display Resolution & Presentation Lock

    private func resolveAudienceScreenIndex() -> Int {
        let screens = NSScreen.screens
        guard !screens.isEmpty else { return 0 }
        if let requested = config.screenIndex, requested >= 0, requested < screens.count {
            return requested
        }
        // In presenter mode with 2+ displays, default Audience Stage to the external display.
        if config.presenterMode && screens.count > 1 {
            return 1
        }
        // Otherwise pick whichever screen currently holds the cursor.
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
        guard audienceWindow != nil else { return }
        if !stageModeActive || !appIsActive {
            NSApp.presentationOptions = []
            audienceWindow.level = .normal
            return
        }

        let targetScreen = screen(at: activeScreenIndex)
        audienceWindow.setFrame(targetScreen.frame, display: true)

        let multiScreenPresenter = (presenterWindow != nil && NSScreen.screens.count > 1)
        if multiScreenPresenter {
            // Keep presenter laptop bar usable while locking Audience Stage above the projector's menu bar.
            NSApp.presentationOptions = []
            audienceWindow.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.mainMenuWindow)) + 1)
        } else {
            // True Keynote 1-screen lock: hide OS menu bar & Dock unconditionally while DeckStage is active.
            NSApp.presentationOptions = config.allowMenuHover
                ? [.autoHideMenuBar, .autoHideDock]
                : [.hideMenuBar, .hideDock]
            audienceWindow.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.mainMenuWindow)) + 1)
        }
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
        if config.isLocalFile, let dir = config.readAccessDir {
            webView.loadFileURL(config.targetURL, allowingReadAccessTo: dir)
            return
        }
        if isPresenter, var comps = URLComponents(url: config.targetURL, resolvingAgainstBaseURL: false) {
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
        webView.load(URLRequest(url: config.targetURL))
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

    @objc private func openOrFocusPresenterWindow() {
        if let existing = presenterWindow {
            existing.makeKeyAndOrderFront(nil)
            applyPresentationState(appIsActive: NSApp.isActive)
            return
        }
        // Place presenter window on primary laptop screen if audience is on external screen.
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
        appMenu.addItem(withTitle: "Quit DeckStage", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        mainMenu.addItem(appItem)

        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "Stage")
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

    @objc private func toggleStageMode() {
        stageModeActive.toggle()
        let targetScreen = screen(at: activeScreenIndex)
        if stageModeActive {
            audienceWindow.styleMask = [.borderless]
            audienceWindow.hasShadow = false
            audienceWindow.setFrame(targetScreen.frame, display: true)
        } else {
            audienceWindow.styleMask = [.titled, .closable, .miniaturizable, .resizable]
            audienceWindow.title = "DeckStage"
            audienceWindow.hasShadow = true
            let vf = targetScreen.visibleFrame
            audienceWindow.setFrame(
                NSRect(
                    x: vf.midX - 640,
                    y: vf.midY - 380,
                    width: min(1280, vf.width - 40),
                    height: min(760, vf.height - 40)
                ),
                display: true
            )
        }
        audienceWindow.makeKeyAndOrderFront(nil)
        applyPresentationState(appIsActive: NSApp.isActive)
    }

    @objc private func moveToNextDisplay() {
        let count = NSScreen.screens.count
        guard count > 1 else { return }
        activeScreenIndex = (activeScreenIndex + 1) % count
        applyPresentationState(appIsActive: NSApp.isActive)
    }

    @objc private func reloadDeck() {
        audienceWebView.reload()
        presenterWebView?.reload()
    }

    @objc private func openInBrowser() {
        NSWorkspace.shared.open(config.targetURL)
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

    // MARK: - External Link Handoff to Default Browser (Brave / Safari)

    private func isSameDeckOrigin(_ url: URL) -> Bool {
        if config.isLocalFile {
            return url.isFileURL
        }
        return url.scheme == config.targetURL.scheme
            && url.host == config.targetURL.host
            && url.port == config.targetURL.port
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
        if navigationAction.navigationType == .linkActivated,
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
