<div align="center">

<img src="./docs/assets/readme/canto-logo.svg" width="96" height="96" alt="Canto logo" />

# Canto

A music player that looks like the record it is playing. Runs in your browser.

**English** | [简体中文](README_zh.md)

[A look around](#a-look-around) | [What it does](#what-it-does) | [Visuals](#visuals) | [Getting started](#getting-started) | [Shortcuts](#shortcuts) | [Contributing](#contributing)

</div>

<img src="./docs/assets/readme/home.webp" width="100%" alt="Home: a large record engraved with the cover art, next to the song title, progress bar and the next few songs" />

The background is paper, and the one accent colour comes from the cover of the song that is playing. Change the song and the whole interface changes ink. The cover is engraved into a record that turns while the music plays. There is a day paper and a night paper, and you can switch at any time.

The interface is in Chinese only for now.

## A look around

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/readme/player.webp" width="100%" alt="Player" />
      <br /><b>Player</b><br />Drag the record to scrub. Lyrics follow along, and clicking a line plays from there.
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/readme/lyrics.webp" width="100%" alt="Full-screen lyrics" />
      <br /><b>Full-screen lyrics</b><br />The cover colour fills the screen. Pick a few lines to copy or turn into a poster.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="./docs/assets/readme/shelf.webp" width="100%" alt="Record shelf" />
      <br /><b>Record shelf</b><br />Playlists stand as a row of spines. Pull one out to browse and play it, or sort the shelf by colour or thickness.
    </td>
    <td valign="top">
      <img src="./docs/assets/readme/songs.webp" width="100%" alt="Library" />
      <br /><b>Library</b><br />Drop in files or a folder. LRC lyrics with a matching file name are attached for you.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="./docs/assets/readme/equalizer.webp" width="100%" alt="Equalizer" />
      <br /><b>Equalizer</b><br />Ten bands drawn over the sound that is playing. Save the settings you like.
    </td>
    <td valign="top">
      <img src="./docs/assets/readme/sound-looks.webp" width="100%" alt="Sound effects" />
      <br /><b>Sound effects</b><br />Room, live, next door, old radio, wider and old tape, each with its own depth.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="./docs/assets/readme/report.webp" width="100%" alt="Listening report" />
      <br /><b>Listening report</b><br />A booklet you can page through, written only from what you actually played. Save it as one long image.
    </td>
    <td valign="top">
      <img src="./docs/assets/readme/night.webp" width="100%" alt="Player at night" />
      <br /><b>Night</b><br />The paper turns a deep warm grey. The cover colour stays.
    </td>
  </tr>
</table>

<img src="./docs/assets/readme/phone.webp" width="100%" alt="Home and player at phone width" />

It works in a phone browser too, with a layout made for the smaller screen.

> Every screenshot is from the running app. The songs, artists, covers, lyrics and listening history in them were made up for these pictures and are not real releases.

## What it does

**Listening**

- Import local MP3, FLAC, WAV, AAC, OGG, M4A, OPUS and similar files, with title, artist and cover read from the tags.
- Loop a section, change the speed, set a sleep timer, and pick up where you left off after reopening.
- Keep songs at a similar loudness. Loud ones are turned down; quiet ones are never pushed up.
- Crossfade between songs with an overlap of 1 to 20 seconds.

**Finding and organising**

- Smart playlists: set the rules and matching songs add themselves.
- Mood map: your library laid out by mood. Circle an area to get a playlist. Positions are estimated on your device from tempo, mode and lyrics.
- Daily picks and smart mixes, chosen from songs in your library and sources that can actually be played.
- Add LX Music source scripts, or sign in to NetEase Cloud Music, QQ Music, KuGou, Kuwo or Qishui to import your playlists.

**Audio tools**

- Convert between MP3, FLAC, WAV, AAC and OGG.
- Split a whole-album file into tracks using its CUE sheet.
- Turn DSD files (DSF, DFF) into WAV.
- Join two songs with a crossfade and export the result.

**And also**

- Lyric posters in a range of styles.
- Air gestures: wave at the camera to change songs or volume, hold a fist to pause. Off by default. Video is processed on your device and never uploaded.
- AI song search and AI-written listening notes, once you add your own AI service and key. Everything else works without them.
- Backup and restore: keep playlists and settings in one file.

## Visuals

Visuals are an optional extension of about 130 KB. Add them under 发现 (Discover), 拓展 (Extensions). There are 14 scenes that move with the sound, and you can record them.

<table width="100%">
  <tr>
    <td width="33%"><img src="./docs/assets/readme/visual-landscape.webp" width="100%" alt="Landscape" /><br />Landscape (千里江山)</td>
    <td width="33%"><img src="./docs/assets/readme/visual-silk.webp" width="100%" alt="Golden silk" /><br />Golden silk (流金丝绸)</td>
    <td width="33%"><img src="./docs/assets/readme/visual-aurora.webp" width="100%" alt="Aurora" /><br />Aurora (极光幻影)</td>
  </tr>
  <tr>
    <td><img src="./docs/assets/readme/visual-particles.webp" width="100%" alt="Particle web" /><br />Particle web (粒子网)</td>
    <td><img src="./docs/assets/readme/visual-mesh.webp" width="100%" alt="Flowing light" /><br />Flowing light (流光幻境)</td>
    <td><img src="./docs/assets/readme/visual-gravity.webp" width="100%" alt="Gravity field" /><br />Gravity field (重力场)</td>
  </tr>
</table>

The other eight are 温光浮字, 青绿千里, 生命流体, 频谱奇点, 星海漫游, 唱片纹, 赛博矩阵 and 棱镜脉冲.

## Getting started

You need Node.js 20.9 or later. The project's automated checks run on Node.js 24.

```bash
git clone https://github.com/NanQiaoMi/Canto.git
cd Canto
npm ci --legacy-peer-deps
npm run build
npm run start
```

Open <http://localhost:3025> and drop your music into the library.

For the AI features, enter a service address and key in the app's settings, or copy `.env.example` to `.env.local` and fill it in. Never commit your keys.

The desktop app is packaged with Electron; see the [startup guide](STARTUP_GUIDE.md) (in Chinese). This version of the interface has not been checked in the desktop app yet, so start with the web version.

**Where your data lives**: imported songs, playlists, settings and listening history stay in your own browser. Clearing the site's data removes them, so make a backup first.

**Third-party sources**: source scripts and music platforms belong to their own authors and companies. They are not part of this project and can stop working at any time. Only use content you have the right to use, and follow your local law and each platform's terms.

## Shortcuts

The full list is under 设置 (Settings), 键盘快捷键 (Keyboard shortcuts), where you can also change them.

| Keys                                                           | Action                            |
| :------------------------------------------------------------- | :-------------------------------- |
| <kbd>Space</kbd>                                               | Play or pause                     |
| <kbd>←</kbd> <kbd>→</kbd>                                      | Back or forward 5 seconds         |
| <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd>                   | Back or forward 10 seconds        |
| <kbd>↑</kbd> <kbd>↓</kbd>                                      | Volume up or down by 5%           |
| <kbd>Ctrl</kbd> + <kbd>N</kbd>, <kbd>Ctrl</kbd> + <kbd>P</kbd> | Next song, previous song          |
| <kbd>Ctrl</kbd> + <kbd>M</kbd>                                 | Mute                              |
| <kbd>Ctrl</kbd> + <kbd>D</kbd>                                 | Like this song                    |
| <kbd>Ctrl</kbd> + <kbd>K</kbd>                                 | Search                            |
| <kbd>Q</kbd>                                                   | Record shelf                      |
| <kbd>F</kbd>, <kbd>Ctrl</kbd> + <kbd>F</kbd>                   | Full screen, full-screen lyrics   |
| <kbd>-</kbd> <kbd>=</kbd>                                      | Slower or faster by 0.25x         |
| <kbd>0</kbd> to <kbd>9</kbd>                                   | Jump to the start, 10%, up to 90% |
| <kbd>Esc</kbd>                                                 | Close the panel, or go home       |

Some browsers keep combinations such as <kbd>Ctrl</kbd> + <kbd>N</kbd> for themselves. If one does nothing, pick another key.

## Contributing

Canto is written with Next.js 16, React 19, TypeScript, Zustand and the Web Audio API. Format and DSD conversion run FFmpeg in a background worker.

```bash
npm run dev              # development server on port 3025
npx tsc --noEmit         # type check
npm run lint             # lint
npm run verify:layers    # architecture layers
npm run test -- --run    # tests
npm run build            # production build
```

- Interface rules are in the [design document](docs/nbl/DESIGN.md) and the code structure is in the [architecture document](docs/nbl/ARCHITECTURE.md), both in Chinese. Please read the design document before changing the interface.
- Branch from `master` and open a pull request. All of the checks above need to pass.
- Write commit messages as `type: description`, for example `fix: lyrics out of sync`.

## License

[MIT](LICENSE)
