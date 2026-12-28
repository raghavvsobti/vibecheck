package expo.modules.pasteimages

import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import androidx.core.view.ViewCompat
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File
import java.util.UUID
import kotlin.concurrent.thread

/** Wraps a text field so it takes pictures, GIFs and stickers from the keyboard and the clipboard. */
class PasteImagesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PasteImages")
    View(PasteImagesView::class) {
      Events("onPasteImage")
    }
  }
}

class PasteImagesView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onPasteImage by EventDispatcher<Map<String, Any>>()
  private var field: EditText? = null

  override fun onViewAdded(child: View?) {
    super.onViewAdded(child)
    listen()
  }

  // React Native has already placed the field. The Android layout of this view would shrink it to its text, so it does not run.
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    listen()
  }

  private fun find(v: View): EditText? {
    if (v is EditText) return v
    if (v is ViewGroup) for (i in 0 until v.childCount) find(v.getChildAt(i))?.let { return it }
    return null
  }

  private fun listen() {
    val now = find(this) ?: return
    if (now === field) return
    field = now
    // Text goes on to the field as always. Only pictures come here.
    ViewCompat.setOnReceiveContentListener(now, arrayOf("image/*")) { _, payload ->
      val parts = payload.partition { it.uri != null }
      parts.first?.let { pictures ->
        val uris = (0 until pictures.clip.itemCount).mapNotNull { pictures.clip.getItemAt(it).uri }
        // The keyboard only lends the picture, so copy it while we still hold on to it.
        thread {
          uris.forEach { save(it) }
          pictures.flags // keeps the loan open until here
        }
      }
      parts.second
    }
  }

  private fun save(uri: Uri) {
    try {
      val type = context.contentResolver.getType(uri) ?: "image/png"
      if (!type.startsWith("image/")) return
      val file = File(context.cacheDir, "paste-${UUID.randomUUID()}")
      context.contentResolver.openInputStream(uri)?.use { from -> file.outputStream().use { from.copyTo(it) } } ?: return
      val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(file.path, size)
      if (size.outWidth <= 0) return
      val event = mapOf("uri" to Uri.fromFile(file).toString(), "width" to size.outWidth, "height" to size.outHeight)
      post { onPasteImage(event) }
    } catch (e: Exception) {
      // Not readable. Nothing to send.
    }
  }
}
