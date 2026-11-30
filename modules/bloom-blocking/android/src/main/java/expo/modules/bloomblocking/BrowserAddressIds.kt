package expo.modules.bloomblocking

/** Browser packages whose foreground windows can be checked by the accessibility service. */
internal object BrowserAddressIds {
  data class Browser(val name: String, val viewId: String)

  enum class DecisionKind { NONE, BLOCK_WEBSITE, BLOCK_UNREADABLE_BROWSER }
  data class Decision(val kind: DecisionKind, val host: String? = null, val browserName: String? = null)

  private val browsers = mapOf(
    "com.android.chrome" to "Chrome",
    "com.chrome.beta" to "Chrome Beta",
    "com.chrome.dev" to "Chrome Dev",
    "com.chrome.canary" to "Chrome Canary",
    "com.brave.browser" to "Brave",
    "com.brave.browser.beta" to "Brave Beta",
    "com.brave.browser_beta" to "Brave Beta",
    "com.brave.browser_nightly" to "Brave Nightly",
    "com.microsoft.emmx" to "Microsoft Edge",
    "com.microsoft.emmx.beta" to "Microsoft Edge Beta",
    "org.mozilla.firefox" to "Firefox",
    "org.mozilla.firefox_beta" to "Firefox Beta",
    "org.mozilla.focus" to "Firefox Focus",
    "org.mozilla.fenix" to "Firefox Nightly",
    "com.sec.android.app.sbrowser" to "Samsung Internet",
    "com.opera.browser" to "Opera",
    "com.opera.gx" to "Opera GX",
    "com.opera.mini.native" to "Opera Mini",
    "com.vivaldi.browser" to "Vivaldi",
    "com.duckduckgo.mobile.android" to "DuckDuckGo",
    "com.kiwibrowser.browser" to "Kiwi Browser",
    "com.ecosia.android" to "Ecosia",
  )

  fun viewIds(packageName: String): List<String> {
    if (!browsers.containsKey(packageName)) return emptyList()
    val resources = when (packageName) {
      "org.mozilla.firefox", "org.mozilla.firefox_beta", "org.mozilla.focus", "org.mozilla.fenix" ->
        listOf("mozac_browser_toolbar_url_view", "url_bar_title", "mozac_browser_toolbar_edit_url_view")
      "com.sec.android.app.sbrowser" ->
        listOf("location_bar_edit_text", "url_bar_text")
      "com.opera.browser", "com.opera.gx", "com.opera.mini.native" ->
        listOf("url_field", "url_bar")
      "com.duckduckgo.mobile.android" ->
        listOf("omnibarTextInput", "omnibar_text_input")
      else ->
        listOf("url_bar", "location_bar_status", "omnibox_text_field")
    }
    return resources.map { "$packageName:id/$it" }
  }

  fun browser(packageName: String): Browser? {
    val name = browsers[packageName] ?: return null
    val primary = viewIds(packageName).firstOrNull() ?: return null
    return Browser(name, primary)
  }

  fun viewId(packageName: String): String? = viewIds(packageName).firstOrNull()

  /** Unknown or hidden address bars are a browser-wide target while website rules are active. */
  fun decide(packageName: String, address: String?, blockedDomains: Set<String>): Decision {
    if (blockedDomains.isEmpty()) return Decision(DecisionKind.NONE)
    val browser = browser(packageName) ?: return Decision(DecisionKind.NONE)
    val host = address?.let(WebsiteDomains::host)
    if (host == null) return Decision(DecisionKind.BLOCK_UNREADABLE_BROWSER, browserName = browser.name)
    if (WebsiteDomains.matches(host, blockedDomains)) return Decision(DecisionKind.BLOCK_WEBSITE, host, browser.name)
    return Decision(DecisionKind.NONE)
  }

  val supportedNames: List<String>
    get() = browsers.values.distinct()
}
