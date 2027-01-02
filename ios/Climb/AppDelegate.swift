import UIKit
import WebKit
import ARKit
import AVFoundation

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Climb", sessionRole: session.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = ClimbViewController()
        window.overrideUserInterfaceStyle = .dark
        self.window = window
        window.makeKeyAndVisible()
    }
}

// A stable local origin allows WebKit storage to survive application restarts.
// Only the bundled Vite files are readable, never remote pages or user files.
final class AppAssets: NSObject, WKURLSchemeHandler {
    static let scheme = "climb"
    static func isLocal(_ url: URL?) -> Bool {
        url?.scheme == scheme && url?.host == "localhost" && url?.port == nil
    }

    private let types = [
        "html": "text/html", "css": "text/css", "js": "text/javascript",
        "png": "image/png", "jpg": "image/jpeg", "svg": "image/svg+xml",
        "webmanifest": "application/manifest+json", "woff2": "font/woff2", "woff": "font/woff"
    ]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, Self.isLocal(url),
              let web = Bundle.main.resourceURL?.appendingPathComponent("Web", isDirectory: true) else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        let path = url.path == "/" || url.path.isEmpty ? "index.html" : String(url.path.dropFirst())
        let file = web.appendingPathComponent(path).standardizedFileURL
        guard file.path.hasPrefix(web.path + "/"), let mime = types[file.pathExtension],
              let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let response = URLResponse(url: url, mimeType: mime, expectedContentLength: data.count,
                                   textEncodingName: mime.hasPrefix("text/") ? "utf-8" : nil)
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    // Small bundled assets are served synchronously. No task is left running.
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

final class ClimbViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(AppAssets(), forURLScheme: AppAssets.scheme)
        config.websiteDataStore = .default()
        #if CLIMB_HEALTHKIT
        HealthReader.register(in: config.userContentController)
        #endif
        if ARWorldTrackingConfiguration.isSupported,
           ARWorldTrackingConfiguration.supportsFrameSemantics(.sceneDepth) {
            let camera = CameraHandler()
            camera.presenter = self
            config.userContentController.addScriptMessageHandler(camera, contentWorld: .page, name: "climbDepth")
        }
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        view = web
        if let url = URL(string: "climb://localhost/index.html") {
            web.load(URLRequest(url: url))
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let local = AppAssets.isLocal(action.request.url) && action.targetFrame?.isMainFrame == true
        decisionHandler(local ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        let label = UILabel()
        label.text = "Climb could not load its bundled app.\nRebuild the web assets and reinstall."
        label.textAlignment = .center
        label.numberOfLines = 0
        label.textColor = .white
        label.frame = webView.bounds
        label.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.addSubview(label)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (Bool) -> Void) {
        guard presentedViewController == nil else { completionHandler(false); return }
        let alert = UIAlertController(title: "Climb", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Confirm", style: .destructive) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
}

@MainActor
private final class CameraHandler: NSObject, WKScriptMessageHandlerWithReply {
    weak var presenter: UIViewController?
    private var busy = false

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard !busy, message.frameInfo.isMainFrame, AppAssets.isLocal(message.frameInfo.request.url),
              let body = message.body as? [String: Any], let raw = body["mode"] as? String,
              let mode = ScanMode(rawValue: raw) else {
            replyHandler(nil, "Unable to start this capture.")
            return
        }
        let height = body["heightCm"] as? Double
        if mode == .full && !(50...260).contains(height ?? 0) {
            replyHandler(nil, "Enter your standing height first.")
            return
        }
        busy = true
        Task { @MainActor in
            let allowed = await AVCaptureDevice.requestAccess(for: .video)
            guard allowed else {
                busy = false
                replyHandler(nil, "Camera access is off. Enable Camera for Climb in Settings, or enter measurements manually.")
                return
            }
            guard let presenter, presenter.viewIfLoaded?.window != nil,
                  presenter.presentedViewController == nil, UIApplication.shared.applicationState == .active else {
                busy = false
                replyHandler(nil, "Return to Climb and try again.")
                return
            }
            let scanner = CameraViewController(mode: mode, heightCm: height) { [weak self] payload, error in
                self?.busy = false
                if let error { replyHandler(nil, error) }
                else if let payload { replyHandler(payload, nil) }
                else { replyHandler(NSNull(), nil) }
            }
            presenter.present(scanner, animated: true)
        }
    }
}
