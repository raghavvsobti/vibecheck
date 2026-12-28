// While the phone sleeps, its network connections die without a word. Android then keeps using them and every request hangs for minutes.
// So: drop old connections when the app comes back to the screen, and test busy ones every 15 seconds.
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod, withMainApplication, AndroidConfig } = require('expo/config-plugins');

const code = (pkg) => `package ${pkg}

import android.app.Activity
import android.app.Application
import android.os.Bundle
import com.facebook.react.modules.network.OkHttpClientProvider
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import okhttp3.ConnectionPool

/** Written by plugins/with-fresh-connections.js. */
object FreshConnections {
  private val pool = ConnectionPool(5, 1, TimeUnit.MINUTES)

  fun install(app: Application) {
    OkHttpClientProvider.setOkHttpClientFactory {
      OkHttpClientProvider.createClientBuilder(app)
        .connectionPool(pool)
        .connectTimeout(15, TimeUnit.SECONDS)
        .pingInterval(15, TimeUnit.SECONDS)
        .build()
    }
    app.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
      // Closing a connection talks to the network, which Android forbids on the main thread.
      override fun onActivityStarted(activity: Activity) {
        thread { pool.evictAll() }
      }
      override fun onActivityCreated(activity: Activity, state: Bundle?) {}
      override fun onActivityResumed(activity: Activity) {}
      override fun onActivityPaused(activity: Activity) {}
      override fun onActivityStopped(activity: Activity) {}
      override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
      override fun onActivityDestroyed(activity: Activity) {}
    })
  }
}
`;

module.exports = function withFreshConnections(config) {
  config = withMainApplication(config, (cfg) => {
    const line = '    FreshConnections.install(this)\n';
    if (!cfg.modResults.contents.includes('FreshConnections')) {
      const before = '    loadReactNative(this)\n';
      if (!cfg.modResults.contents.includes(before)) throw new Error('with-fresh-connections: MainApplication looks different now. Update the plugin.');
      cfg.modResults.contents = cfg.modResults.contents.replace(before, line + before);
    }
    return cfg;
  });
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const pkg = AndroidConfig.Package.getPackage(cfg);
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/java', ...pkg.split('.'));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'FreshConnections.kt'), code(pkg));
      return cfg;
    },
  ]);
};
