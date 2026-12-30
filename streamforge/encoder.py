"""Offline HLS encoding, with publication only after both variants succeed."""
import json
import os
import shutil
import subprocess
from pathlib import Path

PROFILES = [(360, 640, 850_000, '650k'), (720, 1280, 2_500_000, '2000k')]
MAX_DURATION = 120

def run(args, timeout=180):
    try:
        result = subprocess.run(args, capture_output=True, text=True, timeout=timeout, check=True)
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("Encoding timed out.") from exc
    except subprocess.CalledProcessError as exc:
        raise RuntimeError((exc.stderr or 'Media processing failed')[-1200:]) from exc
    return result.stdout

def probe(source):
    data = json.loads(run(['ffprobe','-v','error','-protocol_whitelist','file,pipe','-f','mov','-show_format','-show_streams','-of','json',str(source)], 20))
    video = next((s for s in data.get('streams',[]) if s.get('codec_type')=='video'), None)
    if not video:
        raise ValueError("No video stream found.")
    duration = float(data.get('format', {}).get('duration', 0))
    if not 0 < duration <= MAX_DURATION:
        raise ValueError(f"Video duration must be between 0 and {MAX_DURATION} seconds.")
    if video.get('width',0)>3840 or video.get('height',0)>2160:
        raise ValueError("Maximum input dimensions: 3840 × 2160.")
    return duration

def validate_variant(folder):
    manifest = folder / 'index.m3u8'
    content = manifest.read_text()
    if '#EXT-X-ENDLIST' not in content:
        raise RuntimeError('Incomplete VOD manifest.')
    entries = [line.strip() for line in content.splitlines() if line and not line.startswith('#')]
    if not entries or any(Path(x).name != x or not (folder/x).is_file() or not (folder/x).stat().st_size for x in entries):
        raise RuntimeError('Missing media segment.')
    return manifest

def encode(source: Path, destination: Path):
    duration = probe(source)
    staging = destination.with_name(destination.name + '.staging')
    if destination.exists():
        raise FileExistsError('Output already published.')
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    master = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-INDEPENDENT-SEGMENTS']
    try:
        for height, width, bandwidth, rate in PROFILES:
            folder = staging / str(height)
            folder.mkdir()
            # Constant frame rate and two-second keyframes keep the variants aligned.
            vf = f'scale={width}:{height}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25'
            run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-protocol_whitelist','file,pipe','-f','mov','-i',str(source),
                 '-map','0:v:0','-map','0:a:0?','-vf',vf,'-c:v','libx264','-preset','veryfast',
                 '-profile:v','main','-pix_fmt','yuv420p','-threads','2','-b:v',rate,
                 '-maxrate',rate,'-bufsize',str(int(rate[:-1])*2)+'k',
                 '-g','50','-keyint_min','50','-sc_threshold','0','-force_key_frames','expr:gte(t,n_forced*2)',
                 '-c:a','aac','-b:a','96k','-ac','2','-ar','48000',
                 '-f','hls','-hls_time','2','-hls_playlist_type','vod','-hls_flags','independent_segments',
                 '-hls_segment_filename',str(folder/'segment_%04d.ts'), str(folder/'index.m3u8')])
            manifest = validate_variant(folder)
            peak = 0
            segment_duration = 0
            for line in manifest.read_text().splitlines():
                if line.startswith('#EXTINF:'):
                    segment_duration = float(line.partition(':')[2].split(',')[0])
                elif line and not line.startswith('#') and segment_duration:
                    peak = max(peak, (folder/line).stat().st_size * 8 / segment_duration)
            bandwidth = max(bandwidth, int(peak * 1.1) + 1)
            master.extend([f'#EXT-X-STREAM-INF:BANDWIDTH={bandwidth},RESOLUTION={width}x{height}',f'{height}/index.m3u8'])
        (staging/'master.m3u8').write_text('\n'.join(master)+'\n')
        os.replace(staging, destination)
        return duration
    finally:
        if staging.exists():
            shutil.rmtree(staging)

def generate_demo(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-f','lavfi','-i',
         'testsrc2=size=1280x720:rate=25:duration=12','-an','-c:v','libx264','-threads','2','-preset','veryfast','-pix_fmt','yuv420p',str(path)])
