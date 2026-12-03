package expo.modules.mediadownloader

import android.app.Activity
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.exception.CodedException
import java.io.File
import java.io.IOException
import java.util.Locale

internal object MediaStoreDownloads {
  private const val SUBDIRECTORY = "Super App"
  private val relativePath = "${Environment.DIRECTORY_DOWNLOADS}/$SUBDIRECTORY/"

  fun publish(context: Context, sourceUri: String, requestedName: String, mimeType: String): Map<String, Any> {
    val source = Uri.parse(sourceUri)
    if (source.scheme != "file" && source.scheme != "content") {
      throw CodedException("ERR_MEDIA_SOURCE", "The downloaded media file is unavailable.", null)
    }
    val name = sanitizeName(requestedName)
    val type = sanitizeMimeType(mimeType)

    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      publishToMediaStore(context, source, name, type)
    } else {
      publishToLegacyDownloads(context, source, name, type)
    }
  }

  fun getInfo(context: Context, fileUri: String): Map<String, Any> {
    val uri = Uri.parse(fileUri)
    if (uri.scheme == "file") {
      val file = File(uri.path ?: return missingInfo())
      if (!isLegacyDownload(file)) return missingInfo()
      return mapOf("exists" to file.isFile, "sizeBytes" to if (file.isFile) file.length() else 0L)
    }
    if (!isManagedContentUri(uri) || !isInManagedFolder(context, uri)) return missingInfo()

    context.contentResolver.query(
      uri,
      arrayOf(MediaStore.MediaColumns.SIZE),
      null,
      null,
      null
    )?.use { cursor ->
      if (cursor.moveToFirst()) {
        return mapOf(
          "exists" to true,
          "sizeBytes" to cursor.getLong(0).coerceAtLeast(0L)
        )
      }
    }
    return missingInfo()
  }

  fun delete(context: Context, fileUri: String): Boolean {
    val uri = Uri.parse(fileUri)
    if (uri.scheme == "file") {
      val file = File(uri.path ?: return false)
      if (!isLegacyDownload(file)) return false
      return !file.exists() || file.delete()
    }
    if (!isManagedContentUri(uri) || !isInManagedFolder(context, uri)) return false
    return context.contentResolver.delete(uri, null, null) > 0
  }

  fun rename(context: Context, fileUri: String, requestedName: String): Map<String, Any> {
    val uri = Uri.parse(fileUri)
    val name = sanitizeName(requestedName)
    if (uri.scheme == "file") {
      val source = File(uri.path ?: throw IOException("The downloaded media file is unavailable."))
      if (!isLegacyDownload(source)) throw IOException("This file is not in the app's Downloads folder.")
      if (!source.isFile) throw IOException("The downloaded media file is missing.")
      val destination = File(source.parentFile, availableName(name, source.parentFile, source.name))
      if (!source.renameTo(destination)) {
        throw IOException("The downloaded media file could not be renamed.")
      }
      return mapOf(
        "fileUri" to Uri.fromFile(destination).toString(),
        "filename" to destination.name,
        "sizeBytes" to destination.length()
      )
    }
    requireManagedContentUri(context, uri)
    val destinationName = availableMediaStoreName(context, name, uri)
    val updated = context.contentResolver.update(
      uri,
      ContentValues().apply { put(MediaStore.MediaColumns.DISPLAY_NAME, destinationName) },
      null,
      null
    )
    if (updated != 1) throw IOException("The downloaded media file could not be renamed.")
    val size = (getInfo(context, uri.toString())["sizeBytes"] as? Long) ?: 0L
    return mapOf("fileUri" to uri.toString(), "filename" to destinationName, "sizeBytes" to size)
  }

  fun share(activity: Activity, fileUri: String, filename: String, mimeType: String) {
    val uri = requireManagedContentUri(activity, Uri.parse(fileUri))
    val intent = Intent(Intent.ACTION_SEND).apply {
      type = sanitizeMimeType(mimeType)
      putExtra(Intent.EXTRA_STREAM, uri)
      clipData = android.content.ClipData.newUri(activity.contentResolver, filename, uri)
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    activity.startActivity(Intent.createChooser(intent, filename))
  }

  fun open(activity: Activity, fileUri: String, filename: String, mimeType: String) {
    val uri = requireManagedContentUri(activity, Uri.parse(fileUri))
    val intent = Intent(Intent.ACTION_VIEW).apply {
      setDataAndType(uri, sanitizeMimeType(mimeType))
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    activity.startActivity(Intent.createChooser(intent, filename))
  }

  private fun publishToMediaStore(
    context: Context,
    sourceUri: Uri,
    requestedName: String,
    mimeType: String
  ): Map<String, Any> {
    val name = availableMediaStoreName(context, requestedName, null)
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, name)
      put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
      put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
      ?: throw IOException("The Downloads folder could not be opened.")
    try {
      val copiedBytes = openInput(context, sourceUri).use { source ->
        val output = context.contentResolver.openOutputStream(uri, "w")
          ?: throw IOException("The Downloads file could not be created.")
        output.use { source.copyTo(it) }
      }
      if (copiedBytes <= 0L) throw IOException("The downloaded media file is empty.")
      val published = context.contentResolver.update(
        uri,
        ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) },
        null,
        null
      )
      if (published != 1) throw IOException("The downloaded media file could not be published.")
      return mapOf("fileUri" to uri.toString(), "filename" to name, "sizeBytes" to copiedBytes)
    } catch (error: Exception) {
      context.contentResolver.delete(uri, null, null)
      throw error
    }
  }

  private fun publishToLegacyDownloads(
    context: Context,
    sourceUri: Uri,
    requestedName: String,
    mimeType: String
  ): Map<String, Any> {
    val directory = File(
      Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
      SUBDIRECTORY
    )
    if (!directory.exists() && !directory.mkdirs()) {
      throw IOException("The Downloads folder could not be created.")
    }
    val name = availableName(requestedName, directory, null)
    val file = File(directory, name)
    try {
      val copiedBytes = openInput(context, sourceUri).use { source ->
        file.outputStream().use { source.copyTo(it) }
      }
      if (copiedBytes <= 0L) throw IOException("The downloaded media file is empty.")
      MediaScannerConnection.scanFile(context, arrayOf(file.absolutePath), arrayOf(mimeType), null)
      return mapOf(
        "fileUri" to Uri.fromFile(file).toString(),
        "filename" to file.name,
        "sizeBytes" to copiedBytes
      )
    } catch (error: Exception) {
      file.delete()
      throw error
    }
  }

  private fun availableMediaStoreName(context: Context, name: String, except: Uri?): String {
    val existing = mutableSetOf<String>()
    context.contentResolver.query(
      MediaStore.Downloads.EXTERNAL_CONTENT_URI,
      arrayOf(
        MediaStore.MediaColumns._ID,
        MediaStore.MediaColumns.DISPLAY_NAME,
        MediaStore.MediaColumns.RELATIVE_PATH
      ),
      "${MediaStore.MediaColumns.RELATIVE_PATH} = ?",
      arrayOf(relativePath),
      null
    )?.use { cursor ->
      val nameIndex = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME)
      val idIndex = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID)
      while (cursor.moveToNext()) {
        val currentName = cursor.getString(nameIndex)
        val currentUri = if (idIndex >= 0) {
          Uri.withAppendedPath(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cursor.getLong(idIndex).toString())
        } else {
          null
        }
        if (except == null || currentUri != except) existing.add(currentName.lowercase(Locale.ROOT))
      }
    }
    return availableName(name, existing, null)
  }

  private fun availableName(name: String, directory: File?, exceptName: String?): String {
    val existing = directory?.list()?.map { it.lowercase(Locale.ROOT) }?.toSet().orEmpty()
    return availableName(name, existing, exceptName?.lowercase(Locale.ROOT))
  }

  private fun availableName(name: String, existing: Set<String>, exceptName: String?): String {
    if (name.lowercase(Locale.ROOT) !in existing || name.lowercase(Locale.ROOT) == exceptName) {
      return name
    }
    val dot = name.lastIndexOf('.')
    val stem = if (dot > 0) name.substring(0, dot) else name
    val extension = if (dot > 0) name.substring(dot) else ""
    var suffix = 2
    while (true) {
      val candidate = "$stem ($suffix)$extension"
      if (candidate.lowercase(Locale.ROOT) !in existing) return candidate
      suffix++
    }
  }

  private fun openInput(context: Context, uri: Uri): java.io.InputStream =
    when (uri.scheme) {
      "file" -> File(uri.path ?: throw IOException("The downloaded media file is unavailable."))
        .inputStream()
      "content" -> context.contentResolver.openInputStream(uri)
        ?: throw IOException("The downloaded media file is unavailable.")
      else -> throw IOException("The downloaded media file is unavailable.")
    }

  private fun sanitizeName(input: String): String {
    val safe = input
      .replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_")
      .trim()
      .trim('.', ' ')
      .take(180)
    return safe.ifBlank { "media" }
  }

  private fun sanitizeMimeType(input: String): String =
    input.takeIf { it.matches(Regex("^[A-Za-z0-9!#$&^_.+-]+/[A-Za-z0-9!#$&^_.+-]+$")) }
      ?.lowercase(Locale.ROOT)
      ?: "application/octet-stream"

  private fun isManagedContentUri(uri: Uri): Boolean =
    uri.scheme == "content" && uri.authority == MediaStore.AUTHORITY

  private fun isLegacyDownload(file: File): Boolean {
    val downloads = File(
      Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
      SUBDIRECTORY
    ).canonicalFile
    return file.canonicalPath.startsWith(downloads.path + File.separator)
  }

  private fun requireManagedContentUri(context: Context, uri: Uri): Uri {
    if (!isManagedContentUri(uri) || !isInManagedFolder(context, uri)) {
      throw IOException("This file is not in the app's Downloads folder.")
    }
    return uri
  }

  private fun isInManagedFolder(context: Context, uri: Uri): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
    context.contentResolver.query(
      uri,
      arrayOf(MediaStore.MediaColumns.RELATIVE_PATH),
      null,
      null,
      null
    )?.use { cursor ->
      if (cursor.moveToFirst()) {
        return cursor.getString(0)?.startsWith(relativePath) == true
      }
    }
    return false
  }

  private fun missingInfo(): Map<String, Any> = mapOf("exists" to false, "sizeBytes" to 0L)
}
