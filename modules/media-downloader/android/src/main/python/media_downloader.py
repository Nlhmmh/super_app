import importlib.metadata
import json
import os
import platform
import re
import yt_dlp


def _base_options(
    quickjs_path,
    ffmpeg_path,
    ffmpeg_library_directory,
    python_library_directory,
):
    library_paths = [
        ffmpeg_library_directory,
        python_library_directory,
        os.path.dirname(ffmpeg_path),
    ]
    library_paths.extend(
        path
        for path in os.environ.get("LD_LIBRARY_PATH", "").split(os.pathsep)
        if path and path not in library_paths
    )
    os.environ["LD_LIBRARY_PATH"] = os.pathsep.join(library_paths)
    return {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "socket_timeout": 20,
        "retries": 2,
        "fragment_retries": 2,
        "extractor_retries": 2,
        "file_access_retries": 1,
        "concurrent_fragment_downloads": 1,
        "sleep_interval_requests": 1,
        "js_runtimes": {"quickjs": {"path": quickjs_path}},
        "ffmpeg_location": ffmpeg_path,
    }


def _format(format_info):
    filesize = format_info.get("filesize")
    if not isinstance(filesize, int) or filesize <= 0:
        filesize = format_info.get("filesize_approx")
    if not isinstance(filesize, int) or filesize <= 0:
        filesize = None
    return {
        "formatId": str(format_info.get("format_id", "")),
        "ext": format_info.get("ext"),
        "height": format_info.get("height"),
        "width": format_info.get("width"),
        "fps": format_info.get("fps"),
        "videoCodec": format_info.get("vcodec"),
        "audioCodec": format_info.get("acodec"),
        "audioBitrate": format_info.get("abr"),
        "sizeBytes": filesize,
        "note": format_info.get("format_note"),
    }


def _video_info(info):
    if info.get("_type") in ("playlist", "multi_video"):
        raise yt_dlp.utils.DownloadError("Playlist downloads are disabled.")
    formats = [
        _format(item)
        for item in info.get("formats", [])
        if item.get("format_id") is not None
        and (item.get("vcodec") != "none" or item.get("acodec") != "none")
    ]
    return {
        "id": str(info.get("id", "")),
        "webpageUrl": info.get("webpage_url"),
        "title": info.get("title"),
        "channel": info.get("channel") or info.get("uploader"),
        "channelUrl": info.get("channel_url") or info.get("uploader_url"),
        "thumbnailUrl": info.get("thumbnail"),
        "durationSeconds": info.get("duration"),
        "uploadDate": info.get("upload_date"),
        "description": info.get("description"),
        "formats": formats,
    }


def _error_result(error):
    message = str(error).lower()
    if "private video" in message or "video is private" in message:
        code = "ERR_MEDIA_VIDEO_UNAVAILABLE"
        text = "This video is unavailable or private."
    elif any(
        phrase in message
        for phrase in (
            "confirm your age",
            "age-restricted",
            "age restricted",
            "members-only",
            "members only",
            "sign in to confirm",
            "login required",
        )
    ):
        code = "ERR_MEDIA_ACCESS_RESTRICTED"
        text = "This video has an access restriction and cannot be downloaded."
    elif "429" in message or "too many requests" in message:
        code = "ERR_MEDIA_HTTP_429"
        text = "YouTube is temporarily rate-limiting requests. Wait before trying again."
    elif "403" in message or "forbidden" in message:
        code = "ERR_MEDIA_HTTP_403"
        text = "YouTube refused this request. The media URL may have expired; analyze again."
    elif "requested format is not available" in message:
        code = "ERR_MEDIA_UNSUPPORTED_FORMAT"
        text = "The selected format is no longer available. Analyze the video again."
    elif "ffmpeg is not installed" in message or "ffmpeg not found" in message:
        code = "ERR_MEDIA_FFMPEG"
        text = "The FFmpeg engine is not available to process this download."
    elif "playlist downloads are disabled" in message:
        code = "ERR_MEDIA_PLAYLIST_DISABLED"
        text = "Playlist downloads are not supported."
    elif any(
        phrase in message
        for phrase in (
            "no address associated with hostname",
            "temporary failure in name resolution",
            "name or service not known",
            "network is unreachable",
            "connection reset",
            "timed out",
            "timeout",
        )
    ):
        code = "ERR_MEDIA_NETWORK"
        text = "A network connection to YouTube could not be established. Check your connection and retry."
    else:
        code = "ERR_MEDIA_EXTRACTION"
        text = "yt-dlp could not extract this video. Check the URL and try again later."
    return json.dumps({"error": {"code": code, "message": text}})


def _remove_partial_files(output_directory):
    for entry in os.scandir(output_directory):
        if entry.is_file():
            os.remove(entry.path)


def engine_info(
    quickjs_path,
    ffmpeg_path,
    ffmpeg_library_directory,
    python_library_directory,
):
    return json.dumps(
        {
            "ytDlpVersion": yt_dlp.version.__version__,
            "ytDlpEjsVersion": importlib.metadata.version("yt-dlp-ejs"),
            "pythonVersion": platform.python_version(),
            "quickJsAvailable": os.path.isfile(quickjs_path) and os.access(quickjs_path, os.X_OK),
            "ffmpegAvailable": (
                os.path.isfile(ffmpeg_path)
                and os.access(ffmpeg_path, os.X_OK)
                and os.path.isdir(ffmpeg_library_directory)
                and os.path.isdir(python_library_directory)
            ),
        }
    )


def analyze(
    url,
    quickjs_path,
    ffmpeg_path,
    ffmpeg_library_directory,
    python_library_directory,
):
    try:
        with yt_dlp.YoutubeDL(
            _base_options(
                quickjs_path,
                ffmpeg_path,
                ffmpeg_library_directory,
                python_library_directory,
            )
        ) as downloader:
            info = downloader.extract_info(url, download=False)
        if not info:
            raise yt_dlp.utils.DownloadError("No video information was returned.")
        return json.dumps(_video_info(info), ensure_ascii=False)
    except yt_dlp.utils.DownloadError as error:
        return _error_result(error)


def download(
    url,
    quickjs_path,
    ffmpeg_path,
    ffmpeg_library_directory,
    python_library_directory,
    output_directory,
    format_id,
    progress_listener,
):
    os.makedirs(output_directory, exist_ok=True)
    options = _base_options(
        quickjs_path,
        ffmpeg_path,
        ffmpeg_library_directory,
        python_library_directory,
    )
    progress_by_file = {}

    def report_progress(progress):
        # Cooperative interruption: the native manager sets a control signal
        # (pause/cancel) that stops the transfer at the next progress tick while
        # preserving .part/fragment checkpoints for later continuation.
        try:
            control = progress_listener.controlState()
        except Exception:
            control = ""
        if control in ("pause", "cancel"):
            raise yt_dlp.utils.DownloadError(
                f"__SUPERAPP_INTERRUPT_{control.upper()}__"
            )
        if progress.get("status") not in ("downloading", "finished"):
            return
        info = progress.get("info_dict") or {}
        video_id = info.get("id")
        selected_format_id = info.get("format_id")
        key = (
            f"{video_id}:{selected_format_id}"
            if video_id is not None and selected_format_id is not None
            else progress.get("filename")
            or progress.get("tmpfilename")
            or "download"
        )
        previous = progress_by_file.get(key, {})
        downloaded_bytes = int(progress.get("downloaded_bytes") or 0)
        total_bytes = progress.get("total_bytes") or progress.get(
            "total_bytes_estimate"
        )
        if total_bytes is None:
            total_bytes = previous.get("total_bytes")
        else:
            total_bytes = int(total_bytes)
        if progress.get("status") == "finished" and total_bytes is None:
            total_bytes = downloaded_bytes
        progress_by_file[key] = {
            "downloaded_bytes": downloaded_bytes,
            "total_bytes": total_bytes,
        }
        expected_bytes = (
            sum(item["total_bytes"] for item in progress_by_file.values())
            if all(item["total_bytes"] is not None for item in progress_by_file.values())
            else None
        )
        progress_listener.onProgress(
            sum(item["downloaded_bytes"] for item in progress_by_file.values()),
            expected_bytes,
        )

    def report_postprocessor(postprocessor):
        # FFmpeg merging/processing is reported separately from downloading so
        # the UI and notifications never claim 100% while still processing.
        try:
            if postprocessor.get("status") == "started":
                progress_listener.onProcessing()
        except Exception:
            pass

    options.update(
        {
            "format": "bestvideo+bestaudio/best",
            "outtmpl": os.path.join(output_directory, "%(id)s.%(ext)s"),
            "merge_output_format": "mkv",
            "overwrites": False,
            "continuedl": True,
            "progress_hooks": [report_progress],
            "postprocessor_hooks": [report_postprocessor],
        }
    )
    try:
        with yt_dlp.YoutubeDL(options) as downloader:
            fresh_info = downloader.extract_info(url, download=False)
            if not fresh_info:
                raise yt_dlp.utils.DownloadError("No video information was returned.")
            if format_id:
                selected = next(
                    (
                        item
                        for item in fresh_info.get("formats", [])
                        if str(item.get("format_id")) == format_id
                    ),
                    None,
                )
                if selected is None:
                    return json.dumps(
                        {
                            "error": {
                                "code": "ERR_MEDIA_UNSUPPORTED_FORMAT",
                                "message": "The selected format is no longer available. Analyze the video again.",
                            }
                        }
                    )
                if not re.fullmatch(r"[A-Za-z0-9_.-]+", format_id):
                    return json.dumps(
                        {
                            "error": {
                                "code": "ERR_MEDIA_UNSUPPORTED_FORMAT",
                                "message": "The selected format identifier is invalid.",
                            }
                        }
                    )
                has_video = selected.get("vcodec") not in (None, "none")
                has_audio = selected.get("acodec") not in (None, "none")
                if has_video and not has_audio:
                    options["format"] = f"{format_id}+bestaudio/best"
                else:
                    options["format"] = format_id
            with yt_dlp.YoutubeDL(options) as downloader:
                downloaded = downloader.extract_info(url, download=True)
        if not downloaded:
            raise yt_dlp.utils.DownloadError("No downloaded media information was returned.")
        media_id = re.sub(r"[^A-Za-z0-9_.-]", "_", str(downloaded.get("id", "")))
        candidates = [
            os.path.join(output_directory, name)
            for name in os.listdir(output_directory)
            if name.startswith(media_id + ".") and not name.endswith((".part", ".ytdl"))
        ]
        candidates = [path for path in candidates if os.path.isfile(path) and os.path.getsize(path) > 0]
        if len(candidates) != 1:
            raise OSError("The completed media file could not be verified.")
        path = candidates[0]
        return json.dumps(
            {
                "id": media_id,
                "filePath": path,
                "filename": os.path.basename(path),
                "sizeBytes": os.path.getsize(path),
            }
        )
    except yt_dlp.utils.DownloadError as error:
        marker = "__SUPERAPP_INTERRUPT_PAUSE__"
        cancel_marker = "__SUPERAPP_INTERRUPT_CANCEL__"
        if marker in str(error):
            # Preserve .part/fragment files so the download can continue later.
            return json.dumps({"interrupted": "pause"})
        if cancel_marker in str(error):
            return json.dumps({"interrupted": "cancel"})
        _remove_partial_files(output_directory)
        return _error_result(error)
    except OSError:
        _remove_partial_files(output_directory)
        return json.dumps(
            {
                "error": {
                    "code": "ERR_MEDIA_STORAGE",
                    "message": "The media could not be saved to app storage.",
                }
            }
        )
