// While the phone sleeps, its network connections die without a word. Android then keeps using them and every request hangs for minutes.
// So: start new connections when the app comes back to the screen, when the network changes, and when the app asks for one
// because an answer takes too long (header x-fresh-connection, which never leaves the phone). Busy ones are tested every 10 seconds.
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod, withMainApplication, AndroidConfig } = require('expo/config-plugins');

const code = (pkg) => `package ${pkg}

import android.app.Activity
import android.app.Application
import android.net.ConnectivityManager
import android.net.Network
import android.os.Bundle
import com.facebook.react.modules.network.OkHttpClientProvider
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import okhttp3.Call
import okhttp3.ConnectionPool
import okhttp3.EventListener
import okhttp3.OkHttpClient

/** Written by plugins/with-fresh-connections.js. */
object FreshConnections {
  private const val ASK = "x-fresh-connection"
  private lateinit var base: OkHttpClient
  @Volatile private var now: OkHttpClient? = null
  @Volatile private var since = 0L
  private val inner = ConcurrentHashMap<Call, Call>()

  /** Everything from here on uses a new connection. The old ones close when they are done. */
  @Synchronized
  private fun swap(gap: Long) {
    val t = System.nanoTime() / 1_000_000
    if (now != null && t - since < gap) return
    since = t
    val old = now
    now = base.newBuilder().connectionPool(ConnectionPool(5, 1, TimeUnit.MINUTES)).build()
    // Closing a connection talks to the network, which Android forbids on the main thread.
    if (old != null) thread { old.connectionPool.evictAll() }
  }

  fun install(app: Application) {
    base = OkHttpClientProvider.createClientBuilder(app)
      .connectTimeout(10, TimeUnit.SECONDS)
      .pingInterval(10, TimeUnit.SECONDS)
      .build()
    swap(0)
    OkHttpClientProvider.setOkHttpClientFactory {
      val client = base.newBuilder()
        // When the app gives up on a request, stop the real one too.
        .eventListener(object : EventListener() {
          override fun canceled(call: Call) {
            inner.remove(call)?.cancel()
          }
        })
        .addInterceptor { chain ->
          var request = chain.request()
          if (request.header(ASK) != null) {
            swap(1500)
            request = request.newBuilder().removeHeader(ASK).build()
          }
          val outer = chain.call()
          val call = now!!.newCall(request)
          inner[outer] = call
          if (outer.isCanceled()) call.cancel()
          try { call.execute() } finally { inner.remove(outer) }
        }
        .build()
      // A few stuck requests must not keep the others waiting in line.
      client.dispatcher.maxRequestsPerHost = 24
      client
    }
    app.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
      override fun onActivityStarted(activity: Activity) = swap(1500)
      override fun onActivityCreated(activity: Activity, state: Bundle?) {}
      override fun onActivityResumed(activity: Activity) {}
      override fun onActivityPaused(activity: Activity) {}
      override fun onActivityStopped(activity: Activity) {}
      override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
      override fun onActivityDestroyed(activity: Activity) {}
    })
    // From Wi-Fi to 5G or back: connections of the old network are dead.
    try {
      app.getSystemService(ConnectivityManager::class.java)?.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) = swap(0)
      })
    } catch (e: Exception) {
      // Without it, the app still notices by itself, a little later.
    }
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
