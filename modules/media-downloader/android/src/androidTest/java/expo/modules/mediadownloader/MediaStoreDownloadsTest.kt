package expo.modules.mediadownloader

import android.net.Uri
import android.provider.MediaStore
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class MediaStoreDownloadsTest {
  @Test
  fun publishesStreamsRenamesAndDeletesFilesInPublicDownloads() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val source = File(context.cacheDir, "media-store-test.mp4")
    val bytes = byteArrayOf(0, 1, 2, 3, 4)
    source.writeBytes(bytes)
    var storedUri: String? = null
    try {
      val published = MediaStoreDownloads.publish(
        context,
        Uri.fromFile(source).toString(),
        "storage-proof.mp4",
        "video/mp4"
      )
      storedUri = published["fileUri"] as String
      val publishedUri = Uri.parse(storedUri)
      assertEquals("content", publishedUri.scheme)
      assertEquals("storage-proof.mp4", published["filename"])
      assertEquals(bytes.size.toLong(), (published["sizeBytes"] as Number).toLong())
      val storedBytes = context.contentResolver.openInputStream(publishedUri)
        ?.use { it.readBytes() }
      assertArrayEquals(bytes, storedBytes)

      context.contentResolver.query(
        publishedUri,
        arrayOf(MediaStore.MediaColumns.RELATIVE_PATH),
        null,
        null,
        null
      )?.use { cursor ->
        assertTrue(cursor.moveToFirst())
        assertEquals("Download/Super App/", cursor.getString(0))
      } ?: error("The MediaStore file was not queryable.")

      val renamed = MediaStoreDownloads.rename(context, storedUri, "renamed.mp4")
      storedUri = renamed["fileUri"] as String
      assertEquals("renamed.mp4", renamed["filename"])
      assertEquals(bytes.size.toLong(), (renamed["sizeBytes"] as Number).toLong())
      assertTrue(MediaStoreDownloads.getInfo(context, storedUri)["exists"] as Boolean)
      assertTrue(MediaStoreDownloads.delete(context, storedUri))
      storedUri = null
      assertFalse(MediaStoreDownloads.getInfo(context, renamed["fileUri"] as String)["exists"] as Boolean)
    } finally {
      storedUri?.let { MediaStoreDownloads.delete(context, it) }
      source.delete()
    }
  }
}
