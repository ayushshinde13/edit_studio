"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  BookOpen,
  CheckCircle2,
  Disc,
  Eraser,
  FileAudio,
  FileText,
  Film,
  Flame,
  FolderArchive,
  Gauge,
  Grid,
  Layers,
  Maximize,
  Mic2,
  Minimize2,
  Music,
  RefreshCw,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Timer,
  Type,
  Video,
  Volume2,
  Wand2,
  Waves,
  Zap,
} from "lucide-react";
import { Card } from "@/design-system/primitives/card";
import { Badge } from "@/design-system/primitives/badge";
import { Button } from "@/design-system/primitives/button";
import { ScrollReveal } from "@/components/ScrollReveal";

export type SuiteManualKind = "audio" | "creative-photo" | "video-studio";

interface ManualToolDoc {
  id: string;
  name: string;
  route: string;
  badge: string;
  tagline: string;
  icon: React.ComponentType<{ className?: string }>;
  howToUse: string[];
  howItWorks: string;
  outputs: string;
}

interface ManualCategory {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  description: string;
  tools: ManualToolDoc[];
}

interface SuiteManualConfig {
  badgeLabel: string;
  titlePrefix: string;
  titleAccent: string;
  description: string;
  primaryCta: { label: string; href: string; icon: React.ComponentType<{ className?: string }> };
  secondaryCta: { label: string; href: string; icon: React.ComponentType<{ className?: string }> };
  sidebarPrivacyTitle: string;
  sidebarPrivacyDesc: string;
  footerTitle: string;
  footerDesc: string;
  footerCtaLabel: string;
  footerCtaHref: string;
  footerCtaIcon: React.ComponentType<{ className?: string }>;
  categories: ManualCategory[];
}

const MANUAL_CONFIGS: Record<SuiteManualKind, SuiteManualConfig> = {
  audio: {
    badgeLabel: "AUDIO HUB USER MANUAL • 16 TOOLS & STUDIO FEATURES",
    titlePrefix: "Audio Hub",
    titleAccent: "User Manual & Guide",
    description:
      "Complete guide to every category inside EditsHub's Audio Engineering Suite — covering how to use each tool step by step, how the browser DSP & neural separation engines work under the hood, and supported export formats.",
    primaryCta: { label: "Open Audio Hub Toolbox", href: "/audio", icon: Waves },
    secondaryCta: { label: "Launch Stem Separator", href: "/stems", icon: AudioLines },
    sidebarPrivacyTitle: "100% Client-Side Audio",
    sidebarPrivacyDesc:
      "All audio stays in your browser memory. Close the tab to wipe temporary session data automatically.",
    footerTitle: "Ready to start editing in Audio Hub?",
    footerDesc:
      "All tools support instant client-side MP3 (128k / 192k / 320k), lossless 16-bit WAV, or bundled ZIP exports.",
    footerCtaLabel: "Go to Audio Hub",
    footerCtaHref: "/audio",
    footerCtaIcon: FileAudio,
    categories: [
      {
        id: "stems-vocals",
        number: "01",
        title: "Stem Separation & Vocal Extraction",
        subtitle: "Isolate Vocals, Instruments, Karaoke Tracks & Video Audio",
        description:
          "Separate singing voices from background music, practice along with live chords and lyrics, or pull clean soundtracks from any video.",
        tools: [
          {
            id: "stems",
            name: "Stem Separator",
            route: "/stems",
            badge: "2 & 4 Stems",
            tagline: "Split songs into Vocals, Drums, Bass & Other accompaniment tracks.",
            icon: AudioLines,
            howToUse: [
              "Upload your audio or video song and choose 2-Stem (Vocals & Music) or 4-Stem (Vocals, Drums, Bass, Other) mode.",
              "Once separated, adjust individual volume sliders or use Mute and Solo to focus on any instrument.",
              "Change Pitch (-12 to +12 semitones), adjust playback Tempo, follow Live Chords, or turn on the Smart Metronome.",
              "Download individual instrument stems or export your own custom mix.",
            ],
            howItWorks:
              "Separates vocals, drums, bass, and melodic instruments right inside your browser so you can remix, practice, or isolate any part privately.",
            outputs: "Saves individual Stems or Custom Mix in WAV / MP3.",
          },
          {
            id: "vocal-remover",
            name: "Vocal Remover & Karaoke",
            route: "/audio/vocal-remover",
            badge: "Karaoke",
            tagline: "Mute lead singing voices for karaoke or isolate clean acapella vocals.",
            icon: Mic2,
            howToUse: [
              "Drop any song into the Vocal Remover workspace.",
              "Click Run Separation to split vocals from the background music.",
              "Slide Vocal Volume down for a Karaoke backing track (or mute Music for Acapella vocals), and shift Pitch Key if needed.",
              "Click Download Karaoke to save your finished instrumental or vocal track.",
            ],
            howItWorks:
              "Cleanly removes center-stage singing voices while keeping kick drums, basslines, and background instruments crisp and full.",
            outputs: "Exports Karaoke Instrumental, Acapella Vocals, or Custom Mix (MP3 / WAV).",
          },
          {
            id: "video-to-audio",
            name: "Video to Audio Converter",
            route: "/audio/video-to-audio",
            badge: "Extractor",
            tagline: "Extract clean MP3 or WAV audio from MP4, WebM, MOV & MKV videos.",
            icon: Video,
            howToUse: [
              "Select or drag a video file into the Video to Audio workspace.",
              "Pick Stereo (2.0) or Mono (1.0) sound and apply optional Volume Boost (0 to +12 dB).",
              "Preview the extracted audio in the player, then click Extract & Download.",
            ],
            howItWorks:
              "Pulls the soundtrack directly from your video on your device with no waiting for file uploads.",
            outputs: "Downloads clean MP3 or WAV audio.",
          },
        ],
      },
      {
        id: "cutting-merging",
        number: "02",
        title: "Cutting, Splitting & Merging",
        subtitle: "Trim Songs, Split into Clips & Join Tracks with Crossfades",
        description:
          "Shorten tracks cleanly with fade effects, slice long recordings into separate clips, or join multiple songs together seamlessly.",
        tools: [
          {
            id: "cutter",
            name: "Audio Waveform Cutter",
            route: "/audio/cutter",
            badge: "Millisecond Trim",
            tagline: "Keep or remove song sections with interactive waveform, fades & instant crop.",
            icon: Scissors,
            howToUse: [
              "Upload your audio file to view its full interactive waveform.",
              "Drag the Start and End handles (or use Left/Right keyboard arrows and +/- buttons) to select your exact range.",
              "Pick KEEP to save only the highlighted part, or REMOVE to cut out the middle and join the rest smoothly.",
              "Turn on Fade In / Fade Out (0.5s to 5s), select MP3 or WAV format, and press Crop ».",
            ],
            howItWorks:
              "Cuts audio cleanly down to exact fractions of a second with smooth fade-in and fade-out transitions and zero harsh clicks.",
            outputs: "Exports trimmed MP3 or lossless WAV.",
          },
          {
            id: "split",
            name: "Split Audio",
            route: "/audio/split",
            badge: "MP3 / WAV / ZIP",
            tagline: "Split tracks with a movable Split Point, Equal Parts, or Silence Detection.",
            icon: Music,
            howToUse: [
              "Pick a mode: Split Point (drag the marker on the vinyl player), Equal Parts (2 to 16 parts), or Silence Detection.",
              "In Split Point mode, move the timestamp slider to divide the song into Audio 1 and Audio 2 and press Play on either clip to preview.",
              "Click MP3 or WAV beside any clip, choose Download All (MP3/WAV), or bundle all clips together with Download ZIP.",
            ],
            howItWorks:
              "Divides long songs, podcasts, or recordings into clean, ready-to-share audio clips without re-uploading anything.",
            outputs: "Individual MP3/WAV clips, batch Downloads, or a single ZIP file.",
          },
          {
            id: "merger",
            name: "Audio Merger",
            route: "/audio/merger",
            badge: "Multi-Track",
            tagline: "Combine multiple songs into one continuous track with smooth crossfades.",
            icon: Layers,
            howToUse: [
              "Click Add Track(s) to upload 2 or more songs and use the Up/Down arrows to set playback order.",
              "Choose your Crossfade Overlap Duration (0s to 6s) and review the combined timeline.",
              "Click Merge & Preview Audio Tracks to create the joined song.",
              "Listen and scrub anywhere on the Merged Audio Track waveform, pick MP3 or WAV, and click Download Merged MP3/WAV.",
            ],
            howItWorks:
              "Blends the ending of each song smoothly into the next so transitions feel natural with no sudden volume drops.",
            outputs: "Downloads one seamless continuous MP3 or WAV track.",
          },
        ],
      },
      {
        id: "mixing-utilities",
        number: "03",
        title: "Mixing, Conversion & Audio Utilities",
        subtitle: "Multi-Track Layering, Format Conversion, Compression, Speed & Volume",
        description:
          "Layer voiceovers over music, convert audio formats, reduce file size, change tempo, boost quiet recordings, or create silent tracks.",
        tools: [
          {
            id: "mix",
            name: "Mix Audio",
            route: "/audio/mix",
            badge: "Multi-Layer",
            tagline: "Overlay voice, background music, and sound effects with timing offsets.",
            icon: SlidersHorizontal,
            howToUse: [
              "Upload two or more audio tracks into separate layers.",
              "Set each track's Volume Level (0–150%), Time Offset delay in seconds, and Mute/Solo switches.",
              "Play the live mix to check balance, then click Export Master Mix.",
            ],
            howItWorks:
              "Plays and blends all active layers together cleanly so background music and voice tracks sit in balance.",
            outputs: "Exports blended MP3 or WAV master mix.",
          },
          {
            id: "converter",
            name: "Audio Converter",
            route: "/audio/converter",
            badge: "Transcode",
            tagline: "Convert audio files cleanly between MP3 and WAV with bitrate selection.",
            icon: RefreshCw,
            howToUse: [
              "Upload your audio file.",
              "Select your desired output format and audio quality bitrate.",
              "Click Export File to download your converted track instantly.",
            ],
            howItWorks:
              "Converts tracks safely inside your browser while preserving stereo clarity and clean playback compatibility.",
            outputs: "MP3 (128/192/320 kbps) or lossless WAV.",
          },
          {
            id: "compress",
            name: "Compress Audio",
            route: "/audio/compress",
            badge: "Bitrate Shrink",
            tagline: "Reduce audio file size for easy sharing via email, chat, or web.",
            icon: Minimize2,
            howToUse: [
              "Upload a large audio file.",
              "Select a smaller target bitrate (such as 64, 96, or 128 kbps) and compression ratio.",
              "Click Compress & Save to download the lighter MP3 file.",
            ],
            howItWorks:
              "Reduces file weight cleanly while keeping voices and music clear and easy to listen to.",
            outputs: "Compact, lightweight MP3 file.",
          },
          {
            id: "speed",
            name: "Audio Speed & Tempo",
            route: "/audio/speed",
            badge: "0.5x – 2.0x",
            tagline: "Slow down music to practice or speed up podcasts from 0.5x to 2.0x.",
            icon: Gauge,
            howToUse: [
              "Upload any song or voice recording.",
              "Slide the Speed control between 0.5x (slower) and 2.0x (faster) and preview live.",
              "Click Export File to download your tempo-adjusted audio.",
            ],
            howItWorks:
              "Smoothly adjusts playback speed in real time so you can audition the pace before saving.",
            outputs: "Speed-adjusted MP3 or WAV.",
          },
          {
            id: "volume",
            name: "Adjust Volume",
            route: "/audio/volume",
            badge: "DSP Normalizer",
            tagline: "Boost quiet audio up to +20 dB or soften overly loud recordings.",
            icon: Volume2,
            howToUse: [
              "Upload your audio track and slide Gain Adjustment from -20 dB to +20 dB.",
              "Enable Peak Normalization to prevent distortion, preview live, and click Export File.",
            ],
            howItWorks:
              "Safely boosts loudness across quiet recordings while protecting peaks from harsh clipping.",
            outputs: "Volume-balanced MP3 or WAV.",
          },
          {
            id: "blank",
            name: "Blank Audio Generator",
            route: "/audio/blank",
            badge: "Generator",
            tagline: "Create exact-length silent MP3 or WAV audio tracks for timing or padding.",
            icon: Disc,
            howToUse: [
              "Set the Silence Length slider from 1 second up to 180 seconds.",
              "Click Export File to generate and download your silent audio file immediately.",
            ],
            howItWorks:
              "Generates clean, zero-noise silent audio of exact duration for video spacing, playlists, or audio testing.",
            outputs: "Exact-duration silent MP3 or WAV.",
          },
        ],
      },
      {
        id: "studio-features",
        number: "04",
        title: "Studio Practice & Workspace Features",
        subtitle: "Metronome • Lead-In Count-In • Chords • Synced Lyrics • Local Projects",
        description:
          "Built-in rehearsal, musician practice, and project management features inside EditsHub's Stem Studio, Vocal Remover, and Local Projects workspace.",
        tools: [
          {
            id: "multitrack-metronome",
            name: "Multitrack Workspace, Smart Metronome & Lead-In Count-In",
            route: "/stems",
            badge: "1–4 Bar Count-In",
            tagline: "Practice in time with configurable BPM clicks and 1 to 4 bar lead-in count-ins.",
            icon: Timer,
            howToUse: [
              "Open Stem Separator and toggle Smart Metronome on at your song's BPM.",
              "Set Lead-In Count-In from 1 to 4 bars so you get a steady click cue before playback begins.",
              "Solo or mute Drums, Bass, Vocals, or Backing tracks inside the Multitrack Studio Workspace while rehearsing.",
            ],
            howItWorks:
              "Plays precision beat clicks synced cleanly to your track transport so musicians and singers stay locked in rhythm.",
            outputs: "Real-time rhythmic rehearsal accompaniment.",
          },
          {
            id: "chords-transpose",
            name: "Live Chord Detection & Pitch Transpose (-12 to +12 st)",
            route: "/stems",
            badge: "-12 to +12 st",
            tagline: "Follow detected chord progressions bar-by-bar and shift song key in real time.",
            icon: Music,
            howToUse: [
              "Open any song in Stem Separator or Vocal Remover and drag Pitch Transpose between -12 and +12 semitones.",
              "Watch the Live Chord Detection display update chords in real time as the song plays.",
              "Export your transposed karaoke or instrument mix at the new musical key.",
            ],
            howItWorks:
              "Analyzes harmonic frequencies across active bars and shifts musical pitch smoothly without leaving your browser.",
            outputs: "Live chord timeline + transposed audio export.",
          },
          {
            id: "lyrics-backing",
            name: "Song Notes, Synced Lyrics & 1-Click Backing Tracks",
            route: "/audio/vocal-remover",
            badge: "Lyrics & PDF",
            tagline: "Sing with auto-synced karaoke lyrics (Hinglish/Hindi), custom notes & 1-click backing tracks.",
            icon: FileText,
            howToUse: [
              "Upload a track in Vocal Remover or Stem Separator — EditsHub automatically fetches synced lyrics when available.",
              "Switch cleanly between Hinglish and Hindi script views, edit personal Song Notes, or export a formatted Lyrics PDF.",
              "Use 1-Click Backing Track presets to instantly mute lead singing and sing along.",
            ],
            howItWorks:
              "Synchronizes scrolled lyric lines directly with current playback timestamps while giving you instant vocal muting.",
            outputs: "Printable Lyrics PDF + 1-Click Karaoke Backing Track.",
          },
          {
            id: "local-projects",
            name: "Local Session Projects",
            route: "/studio",
            badge: "Auto-Save",
            tagline: "Continue your current audio or stem project across page refreshes privately.",
            icon: FolderArchive,
            howToUse: [
              "Upload and work on your track inside Stem Separator or any Audio Hub tool.",
              "If you accidentally refresh the page, open Local Projects (or reload) to resume your active session right where you left off.",
              "When you finish and close the web app, your temporary session data clears automatically for privacy.",
            ],
            howItWorks:
              "Stores only your active work-in-progress safely inside your own browser session without sending project files to any server.",
            outputs: "Private session recovery & automatic close cleanup.",
          },
        ],
      },
    ],
  },

  "creative-photo": {
    badgeLabel: "CREATIVE PHOTO MANUAL • 7 TOOLS & WORKFLOWS",
    titlePrefix: "Creative Photo",
    titleAccent: "User Manual & Guide",
    description:
      "Step-by-step documentation for every photo tool in EditsHub's Creative Studio — from subject background extraction and touch-up brushes to watermark inpainting, bulk Lanczos3 resizing, collages, shaders, and portrait retouch.",
    primaryCta: { label: "Open Creative Studio", href: "/creative", icon: Sparkles },
    secondaryCta: { label: "Launch BG Remover", href: "/creative/remove-background", icon: Wand2 },
    sidebarPrivacyTitle: "100% Client-Side Images",
    sidebarPrivacyDesc:
      "All photo inference and canvas rendering happen inside your browser GPU/CPU memory with zero cloud uploads.",
    footerTitle: "Ready to edit photos in Creative Studio?",
    footerDesc:
      "Export transparent PNGs, watermark-free photos, custom backdrops, and zipped batch image sets instantly.",
    footerCtaLabel: "Go to Creative Studio",
    footerCtaHref: "/creative",
    footerCtaIcon: Sparkles,
    categories: [
      {
        id: "cutout-inpaint",
        number: "01",
        title: "Background Cutout & Watermark Cleanup",
        subtitle: "Subject Isolation • Touch-Up Brush • Object Removal",
        description:
          "Extract people or products cleanly onto transparent PNGs or solid studio backdrops, and erase unwanted logos, dates, or objects seamlessly.",
        tools: [
          {
            id: "remove-bg",
            name: "Background Remover & Replacer",
            route: "/creative/remove-background",
            badge: "Smart Cutout",
            tagline: "Automatic subject extraction, transparent PNG & Restore/Erase touch-up brush.",
            icon: Sparkles,
            howToUse: [
              "Upload a portrait, product shot, or full-body photo — the scanner animates while your subject is isolated.",
              "Use Cutout Tolerance to trim edge halos or recover darker clothing areas without restarting.",
              "Use Restore Brush or Erase Brush (with adjustable brush size) for fine manual touch-ups, and hold 'Hold: Original' to compare.",
              "Pick None (Transparent PNG) or a solid studio background color, then click Export PNG.",
            ],
            howItWorks:
              "Isolates foreground subjects right in your browser while preserving crisp edge details and full original resolution on export.",
            outputs: "Transparent PNG cutout or colored studio PNG.",
          },
          {
            id: "remove-watermark",
            name: "Watermark & Object Remover",
            route: "/creative/remove-watermark",
            badge: "Smart Inpaint",
            tagline: "Erase logos, timestamps, text & unwanted objects smoothly.",
            icon: Eraser,
            howToUse: [
              "Upload the photo containing a watermark, text stamp, or unwanted object.",
              "Paint over the unwanted mark using Erase Brush (or switch to Clone Stamp to sample clean texture from nearby).",
              "Click Erase & Clean, compare with the interactive Before/After slider, and export.",
            ],
            howItWorks:
              "Blends surrounding clean textures seamlessly into masked regions so edited areas look natural without smudge marks.",
            outputs: "Clean restored PNG / JPEG photo.",
          },
        ],
      },
      {
        id: "resize-collage",
        number: "02",
        title: "Bulk Resizing & Collage Layout",
        subtitle: "Social Presets • Live Old/New Dimensions • Multi-Photo Grids",
        description:
          "Resize up to 50 photos at once for Instagram, YouTube, WhatsApp, and online stores, or arrange photos into custom grids.",
        tools: [
          {
            id: "resize-image",
            name: "Bulk Image Resizer & Converter",
            route: "/creative/resize-image",
            badge: "Up to 50 Files",
            tagline: "Batch-resize photos with live Old Size -> New Size previews & PNG/ZIP export.",
            icon: Maximize,
            howToUse: [
              "Select or drop up to 50 images into the batch queue.",
              "Pick Presets (Instagram, YouTube, Facebook, WhatsApp), Exact Px dimensions, or Scale % slider.",
              "Check live Old Size and New Size readouts on every image card.",
              "Download individual photos via each card's PNG button, the header Download PNG button, or Export ZIP for the whole batch.",
            ],
            howItWorks:
              "Processes sharp, high-quality image scaling and JPEG/PNG/WebP format conversion across your whole batch directly in your browser.",
            outputs: "Individual PNG/JPEG/WebP downloads & Batch ZIP archive.",
          },
          {
            id: "compress-image",
            name: "Image Compressor (Quality & Target KB)",
            route: "/creative/compress-image",
            badge: "Target KB",
            tagline: "Shrink JPG, PNG & WebP photos up to 85% with live KB comparison & batch ZIP.",
            icon: Minimize2,
            howToUse: [
              "Drop one or up to 50 photos into the Image Compressor.",
              "Choose Quality Slider mode or Target KB Size mode (20KB, 50KB, 100KB, 500KB or custom KB).",
              "Select output format (WebP, JPEG, PNG) and optional max dimension cap.",
              "Inspect live Before/After preview and download single files or all as ZIP.",
            ],
            howItWorks:
              "Binary-searches optimal encoder quality and applies smart downscaling or PNG palette quantization locally so every file meets your target weight.",
            outputs: "Compressed WebP/JPEG/PNG files or Batch ZIP archive.",
          },
          {
            id: "make-collage",
            name: "Photo Collage Maker",
            route: "/creative/make-collage",
            badge: "Grid Layout",
            tagline: "Assemble multi-photo grids with adjustable padding, corner radius & backgrounds.",
            icon: Grid,
            howToUse: [
              "Upload multiple photos and pick a collage layout template.",
              "Adjust inner spacing, corner rounding, and border color.",
              "Click Export Collage to save your high-resolution grid.",
            ],
            howItWorks:
              "Fits and frames all selected photos into a balanced, print-ready layout with clean spacing.",
            outputs: "Composite PNG collage.",
          },
        ],
      },
      {
        id: "canvas-retouch",
        number: "03",
        title: "Canvas Editing, Filters & Portrait Retouch",
        subtitle: "Crop, Draw, Text Overlays, Color Filters & Skin Smoothing",
        description:
          "Complete photo adjustment suite for cropping, annotations, stylized color looks, and natural portrait cleanup.",
        tools: [
          {
            id: "image-editor",
            name: "Photo Editor (Edit Image Text & Logo)",
            route: "/creative/image-editor",
            badge: "Edit Text & Logo",
            tagline: "Edit existing baked-in text in photos, bold or color specific words, overlay logos & export PNG/JPG/WebP.",
            icon: Type,
            howToUse: [
              "Upload a banner, card, or photo and drag a box over existing text using Edit Text in Photo mode.",
              "Background color, text color, and font size match automatically so you can type replacement text right in place.",
              "Highlight any specific word and click Bold Word or a Color swatch to style only that word, or add PNG/JPG logos.",
              "Export finished artwork directly as PNG, JPG, or WebP.",
            ],
            howItWorks:
              "Analyzes background and foreground pixels inside the selected region, applies solid color matching or smart inpainting, and renders crisp rich text & logo overlays.",
            outputs: "Edited PNG / JPEG / WebP image.",
          },
          {
            id: "photo-editor",
            name: "Photo Canvas Editor",
            route: "/creative/photo-editor",
            badge: "Canvas 2D",
            tagline: "Crop, rotate, color levels, freehand drawing & text overlays.",
            icon: Wand2,
            howToUse: [
              "Upload a photo into the interactive canvas editor.",
              "Crop, rotate/flip, tune Brightness/Contrast/Saturation sliders, draw freehand, or add styled text layers.",
              "Export the finished canvas directly to PNG.",
            ],
            howItWorks:
              "Updates edits live on screen with zero quality loss until you export your full-resolution file.",
            outputs: "Edited PNG image.",
          },
          {
            id: "apply-effects",
            name: "Aesthetic Effects & Filters",
            route: "/creative/apply-effects",
            badge: "Filters",
            tagline: "Apply Vintage 1980, Cyberpunk Neon, Vignette & RGB Glitch presets.",
            icon: Flame,
            howToUse: [
              "Open any photo in Aesthetic Effects & Filters.",
              "Try curated filter presets and adjust intensity sliders live.",
              "Download your stylized image in full resolution.",
            ],
            howItWorks:
              "Applies stylized color grades and visual effects instantaneously right on your device.",
            outputs: "Filtered PNG / JPEG output.",
          },
          {
            id: "retouch",
            name: "Face & Skin Retouch",
            route: "/creative/retouch",
            badge: "Portrait",
            tagline: "Smooth skin texture, soften blemishes & brighten portraits cleanly.",
            icon: Smile,
            howToUse: [
              "Upload a portrait or selfie into Face & Skin Retouch.",
              "Adjust smoothing, clarity, and brightening sliders while comparing on the live before/after split.",
              "Export the retouched portrait locally.",
            ],
            howItWorks:
              "Softens skin texture gently while keeping eyes, hair, and facial details sharp and natural.",
            outputs: "Retouched PNG portrait.",
          },
        ],
      },
    ],
  },

  "video-studio": {
    badgeLabel: "VIDEO SUITE MANUAL • 4 TOOLS & WORKFLOWS",
    titlePrefix: "Video Editing Suite",
    titleAccent: "User Manual & Guide",
    description:
      "Complete guide to EditsHub's browser-based Video Studio — covering logo & watermark delogo cloning, social aspect ratio resizing (9:16, 16:9, 1:1), clip trimming & speed control, and MP3/WAV audio extraction.",
    primaryCta: { label: "Open Video Studio", href: "/video", icon: Video },
    secondaryCta: { label: "Video Resizer", href: "/creative/resize-video", icon: Maximize },
    sidebarPrivacyTitle: "100% Client-Side Video",
    sidebarPrivacyDesc:
      "Large video clips stay locally in your browser without waiting for slow server uploads or third-party cloud queues.",
    footerTitle: "Ready to process videos locally?",
    footerDesc:
      "Export seekable social videos, clean watermark-free clips, custom aspect ratios, or crisp MP3/WAV audio tracks.",
    footerCtaLabel: "Go to Video Studio",
    footerCtaHref: "/video",
    footerCtaIcon: Video,
    categories: [
      {
        id: "video-watermark",
        number: "01",
        title: "Video Watermark & Logo Removal",
        subtitle: "Interactive Selection Boxes • Clean Background Texture Healing",
        description:
          "Remove corner watermarks, social media stamps, dates, and TV logos directly from your videos with original audio preserved.",
        tools: [
          {
            id: "remove-video-watermark",
            name: "Video Watermark & Logo Remover",
            route: "/creative/remove-video-watermark",
            badge: "Delogo",
            tagline: "Erase TikTok, Reels, CapCut stamps, timestamps & logos directly on video frames.",
            icon: Video,
            howToUse: [
              "Upload your video and click or drag directly on the video preview to place boxes over watermarks or logos.",
              "Move or resize any box cleanly, or use quick corner presets for TikTok, Reels, and timestamps.",
              "Select Clean Background (texture healing with 0% blur), Smart Inpaint, or Soft Blur.",
              "Click Process & Export Video to download your clean, fully seekable video with original sound.",
            ],
            howItWorks:
              "Heals watermarked regions frame by frame using surrounding background colors and textures while keeping full audio and video playback timing intact.",
            outputs: "Watermark-free seekable video file.",
          },
        ],
      },
      {
        id: "video-resize",
        number: "02",
        title: "Video Resizing & Aspect Ratio Conversion",
        subtitle: "9:16 Reels / Shorts • 16:9 YouTube • Blur or Solid Fill • Exact Pixels",
        description:
          "Reframe any clip cleanly for vertical Reels/TikTok, square feeds, widescreen YouTube, or exact custom pixel dimensions.",
        tools: [
          {
            id: "resize-video",
            name: "Video Resizer & Aspect Ratio Converter",
            route: "/creative/resize-video",
            badge: "9:16 • 16:9 • 1:1",
            tagline: "Resize videos using Presets, Exact Px (with Aspect Lock), or Scale % and custom framing.",
            icon: Maximize,
            howToUse: [
              "Drop an MP4, WebM, or MOV video into Video Resizer.",
              "Pick Presets (9:16 TikTok/Reels, 16:9 YouTube, 1:1 Square, 4:5 Instagram, 4:3 Classic), Exact Px width/height, or Scale %.",
              "Choose Framing Mode: Contain (blurred backdrop or custom solid color fill), Cover (crop to fill), or Stretch.",
              "Optionally mute audio, watch the live export progress, preview your clip, and click Export Video.",
            ],
            howItWorks:
              "Re-frames every video frame smoothly to match social media or custom dimensions while preserving audio sync and proper video scrubbing.",
            outputs: "Resized seekable video matching your target dimensions.",
          },
        ],
      },
      {
        id: "video-trim-audio",
        number: "03",
        title: "Clip Trimming, Speed & Audio Extraction",
        subtitle: "Start/End Trim • 0.25x–4x Playback Speed • Video to MP3/WAV",
        description:
          "Shorten clips, create slow-motion or fast-forward sequences, mute unwanted audio, or rip crisp soundtracks directly from any video.",
        tools: [
          {
            id: "video-studio",
            name: "Video Editor Studio",
            route: "/creative/video-studio",
            badge: "Pro Timeline",
            tagline: "Clipchamp-style timeline with clip split, zoom effects, color filters, styled text & music.",
            icon: Film,
            howToUse: [
              "Upload videos, photos, and audio tracks in the Media Library and append them to the multi-track timeline.",
              "Scrub the playhead and click Split to divide clips, reorder segments, adjust speed, or set fade in/out.",
              "Apply Zoom In, Zoom Out, Pan Left/Right, Beat Pulse motion effects, color filters, and custom text overlays with font & color controls.",
              "Click Export Video to render cleanly as MP4 or WebM inside your browser.",
            ],
            howItWorks:
              "Composites multi-clip video and image timelines with per-clip motion keyframes, CSS/canvas color grading, animated typography, and mixed background audio right in the browser.",
            outputs: "Edited multi-clip MP4 or WebM video with effects, text overlays, and music.",
          },
          {
            id: "video-editor",
            name: "Video Trimmer & Speed Editor",
            route: "/creative/video-editor",
            badge: "0.25x – 4x",
            tagline: "Trim unwanted start/end sections, adjust speed rate & mute audio.",
            icon: Scissors,
            howToUse: [
              "Upload a video file into Video Trimmer & Speed Editor.",
              "Set Start and End trim sliders to keep only the exact clip you want.",
              "Choose playback speed from 0.25x slow-motion up to 4x fast-forward and toggle Mute Audio if needed.",
              "Click Export Clip to render and download the trimmed video.",
            ],
            howItWorks:
              "Trims and adjusts clip pacing directly in your browser so you only export the exact moments you need.",
            outputs: "Trimmed, speed-adjusted video clip.",
          },
          {
            id: "video-to-audio",
            name: "Extract Audio from Video",
            route: "/creative/video-to-audio",
            badge: "Rip MP3 / WAV",
            tagline: "Convert MP4, WebM, MOV, AVI & MKV videos straight into MP3 or WAV audio.",
            icon: FileAudio,
            howToUse: [
              "Drop any video file into the Video to Audio Converter.",
              "Select Stereo (2.0) or Mono (1.0) and apply optional Volume Boost (0 to +12 dB).",
              "Click Extract & Download to save the extracted MP3 or WAV audio file immediately.",
            ],
            howItWorks:
              "Extracts clean stereo or mono audio directly from your video locally on your device in seconds.",
            outputs: "Extracted MP3 or lossless WAV soundtrack.",
          },
        ],
      },
    ],
  },
};

export function SuiteManualView({ suite }: { suite: SuiteManualKind }) {
  const config = MANUAL_CONFIGS[suite];
  const categories = config.categories;
  const PrimaryIcon = config.primaryCta.icon;
  const SecondaryIcon = config.secondaryCta.icon;
  const FooterIcon = config.footerCtaIcon;

  const [scrollProgress, setScrollProgress] = React.useState(0);
  const [activeSection, setActiveSection] = React.useState(categories[0].id);

  React.useEffect(() => {
    const handleScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.max(0, Math.min(100, (window.scrollY / maxScroll) * 100));
      setScrollProgress(pct);

      let current = categories[0].id;
      for (const cat of categories) {
        const el = document.getElementById(cat.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 160) {
            current = cat.id;
          }
        }
      }
      setActiveSection(current);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [categories]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 84;
      window.scrollTo({ top, behavior: "smooth" });
    }
  };

  return (
    <div className="relative w-full">
      {/* Top Scroll Reading Progress Bar */}
      <div className="fixed top-13 left-0 right-0 z-30 h-[2px] bg-transparent pointer-events-none">
        <div
          className="h-full bg-[var(--accent-btn)] transition-[width] duration-100"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      <div className="w-full max-w-7xl mx-auto px-4 py-8 md:py-12 space-y-10">
        {/* Manual Hero Header */}
        <section className="relative overflow-hidden rounded-[12px] glass-card p-6 sm:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden dark:block"
            style={{
              background:
                "radial-gradient(ellipse at top right, rgba(116, 21, 34, 0.24) 0%, transparent 50%), radial-gradient(ellipse at bottom left, rgba(74, 16, 24, 0.18) 0%, transparent 45%)",
            }}
          />

          <div className="relative space-y-4">
            <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/overview"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a] dark:hover:text-[var(--accent-hover)] transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Overview</span>
              </Link>

              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] border border-[#e5e7eb] dark:border-[var(--border)] bg-white dark:bg-[var(--bg-elevated)] text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                <BookOpen className="h-3.5 w-3.5 text-[#fb6b6a] dark:text-[var(--accent-text)]" />
                <span>{config.badgeLabel}</span>
              </div>
            </div>

            <h1 className="animate-fade-up animate-delay-1 text-2xl sm:text-4xl font-extrabold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
              {config.titlePrefix}{" "}
              <span className="text-[#fb6b6a] dark:text-[var(--accent-text)]">{config.titleAccent}</span>
            </h1>

            <p className="animate-fade-up animate-delay-2 text-xs sm:text-sm text-[#6b7280] dark:text-[var(--text-muted)] max-w-3xl leading-relaxed">
              {config.description}
            </p>

            <div className="animate-fade-up animate-delay-3 flex flex-wrap items-center gap-2.5 pt-1">
              <Link href={config.primaryCta.href}>
                <Button className="h-9 px-4 text-xs font-semibold bg-[#fb6b6a] hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white">
                  <PrimaryIcon className="h-3.5 w-3.5 mr-1.5" />
                  <span>{config.primaryCta.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                </Button>
              </Link>
              <Link href={config.secondaryCta.href}>
                <Button
                  variant="outline"
                  className="h-9 px-4 text-xs font-semibold border-[#e5e7eb] dark:border-[var(--border)] dark:bg-[var(--bg-elevated)] hover:border-[#fb6b6a] dark:hover:border-[var(--bg-maroon)]"
                >
                  <SecondaryIcon className="h-3.5 w-3.5 mr-1.5 text-[#fb6b6a] dark:text-[var(--accent-text)]" />
                  <span>{config.secondaryCta.label}</span>
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* Two-Column Manual Body: Sticky Table of Contents + Scroll-Animated Chapters */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-3 lg:sticky lg:top-20 space-y-4">
            <Card className="p-4 glass-sidebar space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-[#111827] dark:text-[var(--text-primary)]">
                <span>Manual Chapters</span>
                <span className="font-mono text-[10px] text-[#fb6b6a] dark:text-[var(--accent-text)]">
                  {Math.round(scrollProgress)}%
                </span>
              </div>
              <nav className="space-y-1">
                {categories.map((cat) => {
                  const isCurrent = activeSection === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => scrollToSection(cat.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-[6px] text-xs transition-all flex items-center gap-2 ${
                        isCurrent
                          ? "bg-[#fb6b6a]/10 text-[#fb6b6a] dark:bg-[var(--bg-burgundy)] dark:text-[var(--accent-text)] font-semibold"
                          : "text-[#6b7280] dark:text-[var(--text-muted)] hover:bg-[#f4f4f5] dark:hover:bg-[var(--bg-elevated)] hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <span className="font-mono text-[10px] shrink-0">{cat.number}</span>
                      <span className="truncate">{cat.title}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="pt-3 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#10b981]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{config.sidebarPrivacyTitle}</span>
                </div>
                <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] leading-relaxed">
                  {config.sidebarPrivacyDesc}
                </p>
              </div>
            </Card>
          </aside>

          {/* Detailed Chapters */}
          <div className="lg:col-span-9 space-y-12">
            {categories.map((category) => (
              <section key={category.id} id={category.id} className="space-y-5 scroll-mt-24">
                <ScrollReveal direction="left">
                  <div className="pb-3 border-b border-[#e5e7eb] dark:border-[var(--border)] space-y-1.5">
                    <div className="inline-flex items-center gap-2 text-[11px] font-mono text-[#fb6b6a] dark:text-[var(--accent-text)]">
                      <span className="px-1.5 py-0.5 rounded bg-[#fb6b6a]/10 dark:bg-[var(--bg-burgundy)] font-bold">
                        CHAPTER {category.number}
                      </span>
                      <span>{category.subtitle}</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
                      {category.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#6b7280] dark:text-[var(--text-muted)] leading-relaxed">
                      {category.description}
                    </p>
                  </div>
                </ScrollReveal>

                <div className="space-y-4">
                  {category.tools.map((tool, idx) => {
                    const Icon = tool.icon;
                    return (
                      <ScrollReveal key={tool.id} delayMs={Math.min(idx * 75, 225)} direction="up">
                        <Card className="group p-5 glass-card-hover hover:-translate-y-1 space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start sm:items-center gap-3">
                              <div className="h-9 w-9 rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] flex items-center justify-center text-[#fb6b6a] dark:text-[var(--accent-text)] group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300 shrink-0">
                                <Icon className="h-4.5 w-4.5" />
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-sm sm:text-base font-bold text-[#111827] dark:text-[var(--text-primary)]">
                                    {tool.name}
                                  </h3>
                                  <Badge variant="outline" className="text-[10px] font-mono">
                                    {tool.badge}
                                  </Badge>
                                </div>
                                <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5">
                                  {tool.tagline}
                                </p>
                              </div>
                            </div>

                            <Link href={tool.route} className="shrink-0">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 px-3 text-xs border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a] dark:hover:border-[var(--bg-maroon)] hover:text-[#fb6b6a] dark:hover:text-[var(--accent-hover)]"
                              >
                                <span>Open Tool</span>
                                <ArrowRight className="h-3.5 w-3.5 ml-1" />
                              </Button>
                            </Link>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                            <div className="md:col-span-7 space-y-2">
                              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#fb6b6a] dark:text-[var(--accent-text)] block">
                                How to Use
                              </span>
                              <ol className="space-y-1.5">
                                {tool.howToUse.map((step, sIdx) => (
                                  <li
                                    key={step}
                                    className="group/step flex items-start gap-2 text-xs text-[#111827] dark:text-[var(--text-primary)] leading-relaxed"
                                  >
                                    <span className="font-mono text-[10px] font-bold text-[#fb6b6a] dark:text-[var(--accent-text)] bg-[#fb6b6a]/10 dark:bg-[var(--bg-burgundy)] group-hover/step:bg-[#fb6b6a] dark:group-hover/step:bg-[var(--accent-btn)] group-hover/step:text-white px-1.5 py-0.5 rounded shrink-0 mt-0.5 transition-colors">
                                      {sIdx + 1}
                                    </span>
                                    <span>{step}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>

                            <div className="md:col-span-5 flex flex-col justify-between gap-3 p-3.5 rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)]">
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                                  <Zap className="h-3.5 w-3.5 text-[#fb6b6a] dark:text-[var(--accent-text)]" />
                                  <span>How It Works</span>
                                </div>
                                <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] leading-relaxed">
                                  {tool.howItWorks}
                                </p>
                              </div>

                              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] flex items-start gap-1.5 text-[11px] text-[#10b981]">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                <span>{tool.outputs}</span>
                              </div>
                            </div>
                          </div>
                        </Card>
                      </ScrollReveal>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* Quick Footer CTA */}
            <ScrollReveal>
              <Card className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#111827] dark:text-[var(--text-primary)]">
                    <FolderArchive className="h-4 w-4 text-[#fb6b6a] dark:text-[var(--accent-text)]" />
                    <span>{config.footerTitle}</span>
                  </div>
                  <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                    {config.footerDesc}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link href={config.footerCtaHref}>
                    <Button size="sm" className="h-8 px-4 text-xs bg-[#fb6b6a] hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white">
                      <FooterIcon className="h-3.5 w-3.5 mr-1.5" />
                      <span>{config.footerCtaLabel}</span>
                    </Button>
                  </Link>
                </div>
              </Card>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
