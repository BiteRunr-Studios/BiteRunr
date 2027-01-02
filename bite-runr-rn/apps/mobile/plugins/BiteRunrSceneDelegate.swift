final class BiteRunrSceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?
  private var app: AppDelegate? { UIApplication.shared.delegate as? AppDelegate }

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
             options connectionOptions: UIScene.ConnectionOptions) {
    guard let scene = scene as? UIWindowScene, let app else { return }
    if let existing = app.window {
      existing.windowScene = scene
    } else {
      var options = app.pendingLaunchOptions
      app.pendingLaunchOptions = [:]
      if let url = connectionOptions.urlContexts.first?.url {
        options[.url] = url
      }
      if let activity = connectionOptions.userActivities.first {
        options[.userActivityDictionary] = ["UIApplicationLaunchOptionsUserActivityKey": activity]
      }
      _ = app.startApp(in: scene, launchOptions: options)
    }
    window = app.window
    window?.makeKeyAndVisible()
    self.scene(scene, openURLContexts: connectionOptions.urlContexts)
    for activity in connectionOptions.userActivities {
      self.scene(scene, continue: activity)
    }
  }

  func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
    for context in contexts {
      var options: [UIApplication.OpenURLOptionsKey: Any] = [:]
      options[.sourceApplication] = context.options.sourceApplication
      options[.openInPlace] = context.options.openInPlace
      options[.annotation] = context.options.annotation
      _ = app?.application(.shared, open: context.url, options: options)
    }
  }

  func scene(_ scene: UIScene, continue activity: NSUserActivity) {
    _ = app?.application(.shared, continue: activity, restorationHandler: { _ in })
  }

  func sceneDidBecomeActive(_ scene: UIScene) { app?.applicationDidBecomeActive(.shared) }
  func sceneWillResignActive(_ scene: UIScene) { app?.applicationWillResignActive(.shared) }
  func sceneDidEnterBackground(_ scene: UIScene) { app?.applicationDidEnterBackground(.shared) }
  func sceneWillEnterForeground(_ scene: UIScene) { app?.applicationWillEnterForeground(.shared) }
}
