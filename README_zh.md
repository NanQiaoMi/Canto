<div align="center">

<img src="./docs/assets/readme/canto-logo.svg" width="96" height="96" alt="Canto 徽标" />

# Canto

一个像唱片一样好看的音乐播放器，在浏览器里就能用。

[English](README.md) | **简体中文**

[看一看](#看一看) | [能做什么](#能做什么) | [可视化](#可视化) | [开始用](#开始用) | [快捷键](#快捷键) | [参与开发](#参与开发)

</div>

<img src="./docs/assets/readme/home.webp" width="100%" alt="首页：一张刻着封面图案的大唱片，旁边是歌名、进度和接着放的几首歌" />

底色是一张纸，颜色取自正在放的那首歌的封面：换一首歌，整个界面就换一种专色。封面会刻成一张唱片，播放时慢慢转起来。白天、夜间两种纸色，可以随时切换。

## 看一看

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/readme/player.webp" width="100%" alt="播放页" />
      <br /><b>播放页</b><br />唱片可以用手拨着快进、快退。歌词跟着唱，点哪句就从哪句放。
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/readme/lyrics.webp" width="100%" alt="全屏歌词" />
      <br /><b>全屏歌词</b><br />整屏铺满封面的颜色。可以选几句复制，或者做成海报。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="./docs/assets/readme/shelf.webp" width="100%" alt="唱片架" />
      <br /><b>唱片架</b><br />歌单排成一排书脊，抽出一张就能看、能放，也能按颜色或厚薄重新排。
    </td>
    <td valign="top">
      <img src="./docs/assets/readme/songs.webp" width="100%" alt="曲库" />
      <br /><b>曲库</b><br />把文件或文件夹拖进来，同名的 LRC 歌词会自动配上。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="./docs/assets/readme/equalizer.webp" width="100%" alt="均衡器" />
      <br /><b>均衡器</b><br />十个频段，背后是正在放的声音。调好的可以存下来。
    </td>
    <td valign="top">
      <img src="./docs/assets/readme/sound-looks.webp" width="100%" alt="音效" />
      <br /><b>音效</b><br />房间、现场、隔壁房间、老收音机、更宽、老磁带，深浅自己调。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="./docs/assets/readme/report.webp" width="100%" alt="听歌报告" />
      <br /><b>听歌报告</b><br />一本能翻页的小册子，只按真实的播放记录来写，可以存成长图。
    </td>
    <td valign="top">
      <img src="./docs/assets/readme/night.webp" width="100%" alt="夜间的播放页" />
      <br /><b>夜间</b><br />纸换成深褐灰，封面的颜色还在。
    </td>
  </tr>
</table>

<img src="./docs/assets/readme/phone.webp" width="100%" alt="手机宽度下的首页和播放页" />

手机浏览器里也能用，版面会跟着屏幕重新排。

> 截图都是实际运行时拍的。里面的歌名、歌手、封面、歌词和听歌记录是为拍照做的演示内容，不是真实作品。

## 能做什么

**听歌**

- 导入本地的 MP3、FLAC、WAV、AAC、OGG、M4A、OPUS 等文件，读出歌名、歌手和封面。
- 循环其中一段、调播放速度、睡眠定时，重新打开后接着上次的位置放。
- 让每首歌差不多响：太响的调轻，不把轻的硬推上去。
- 两首歌之间可以交叉淡入，重叠 1 到 20 秒。

**找歌和整理**

- 智能歌单：定好条件，合适的歌自己进来。
- 情绪矩阵：按心情把曲库摆开，圈一片就是一份歌单。位置由节拍、调式和歌词在本机估算。
- 每日推荐和智能混音，从你曲库里和音源里能放的歌中挑。
- 可以添加洛雪音源脚本，也可以登录网易云音乐、QQ 音乐、酷狗、酷我、汽水音乐账号来导入歌单。

**声音工具**

- 格式转换：MP3、FLAC、WAV、AAC、OGG 互相转。
- 整轨切割：按 CUE 分割表把整张专辑切成单曲。
- DSD 转换：把 DSF、DFF 转成 WAV。
- 交叉淡入：把两首歌接成一段，导出成文件。

**其他**

- 歌词海报，有多种样子可选。
- 隔空手势：对着摄像头挥手切歌、调音量，握拳停顿一下可以暂停。默认关闭，画面只在本机识别，不上传。
- AI 找歌和 AI 写的听歌点评，要先填好你自己的 AI 服务和密钥。不填也不影响其他功能。
- 备份恢复：歌单和设置存成一份文件，随时能找回来。

## 可视化

可视化是一个可选的拓展包，约 130 KB，在「发现」的「拓展」里添加。一共 14 种画面，会跟着正在放的声音动，也能把画面录下来。

<table width="100%">
  <tr>
    <td width="33%"><img src="./docs/assets/readme/visual-landscape.webp" width="100%" alt="千里江山" /><br />千里江山</td>
    <td width="33%"><img src="./docs/assets/readme/visual-silk.webp" width="100%" alt="流金丝绸" /><br />流金丝绸</td>
    <td width="33%"><img src="./docs/assets/readme/visual-aurora.webp" width="100%" alt="极光幻影" /><br />极光幻影</td>
  </tr>
  <tr>
    <td><img src="./docs/assets/readme/visual-particles.webp" width="100%" alt="粒子网" /><br />粒子网</td>
    <td><img src="./docs/assets/readme/visual-mesh.webp" width="100%" alt="流光幻境" /><br />流光幻境</td>
    <td><img src="./docs/assets/readme/visual-gravity.webp" width="100%" alt="重力场" /><br />重力场</td>
  </tr>
</table>

另外八种：温光浮字、青绿千里、生命流体、频谱奇点、星海漫游、唱片纹、赛博矩阵、棱镜脉冲。

## 开始用

需要 Node.js 20.9 或更高，项目的自动检查用的是 Node.js 24。

```bash
git clone https://github.com/NanQiaoMi/Canto.git
cd Canto
npm ci --legacy-peer-deps
npm run build
npm run start
```

然后打开 <http://localhost:3025>，把音乐拖进曲库就行。

要用 AI 功能，可以在应用的设置里填写服务地址和密钥；也可以把 `.env.example` 复制成 `.env.local` 再填。密钥不要提交到仓库。

桌面版用 Electron 打包，步骤见 [启动指南](STARTUP_GUIDE.md)。这一版界面还没有在桌面版上验收过，建议先用网页版。

**数据放在哪**：导入的歌、歌单、设置和听歌记录都存在你自己的浏览器里。清掉网站数据就会一起清掉，记得先备份。

**关于第三方音源**：音源脚本和音乐平台由各自的作者和公司提供，与本项目无关，随时可能失效。请只用你有权使用的内容，并遵守所在地的法律和平台条款。

## 快捷键

在「设置」的「键盘快捷键」里能看全，也能改成自己顺手的。

| 按键                                                           | 作用                       |
| :------------------------------------------------------------- | :------------------------- |
| <kbd>空格</kbd>                                                | 播放或暂停                 |
| <kbd>←</kbd> <kbd>→</kbd>                                      | 快退、快进 5 秒            |
| <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd>                   | 快退、快进 10 秒           |
| <kbd>↑</kbd> <kbd>↓</kbd>                                      | 调高、调低音量，每次 5%    |
| <kbd>Ctrl</kbd> + <kbd>N</kbd>，<kbd>Ctrl</kbd> + <kbd>P</kbd> | 下一首，上一首             |
| <kbd>Ctrl</kbd> + <kbd>M</kbd>                                 | 静音                       |
| <kbd>Ctrl</kbd> + <kbd>D</kbd>                                 | 喜欢这首歌                 |
| <kbd>Ctrl</kbd> + <kbd>K</kbd>                                 | 搜索                       |
| <kbd>Q</kbd>                                                   | 唱片架                     |
| <kbd>F</kbd>，<kbd>Ctrl</kbd> + <kbd>F</kbd>                   | 全屏，全屏歌词             |
| <kbd>-</kbd> <kbd>=</kbd>                                      | 放慢、放快，每次 0.25 倍   |
| <kbd>0</kbd> 到 <kbd>9</kbd>                                   | 跳到开头、10%，直到 90%    |
| <kbd>Esc</kbd>                                                 | 关掉面板，没有面板就回首页 |

有些浏览器自己占用了 <kbd>Ctrl</kbd> + <kbd>N</kbd> 这样的组合，按了没反应时换一个键就好。

## 参与开发

用 Next.js 16、React 19、TypeScript、Zustand 和 Web Audio API 写成，格式转换和 DSD 转换在后台线程里用 FFmpeg 完成。

```bash
npm run dev              # 开发服务器，端口 3025
npx tsc --noEmit         # 类型检查
npm run lint             # 代码规范
npm run verify:layers    # 架构分层
npm run test -- --run    # 测试
npm run build            # 打包
```

- 界面规则在 [设计文档](docs/nbl/DESIGN.md)，代码结构在 [架构文档](docs/nbl/ARCHITECTURE.md)。改界面前请先看设计文档。
- 从 `master` 新建分支，改完开 Pull Request。上面几项检查都要通过。
- 提交说明写成「类型: 说明」，例如 `fix: 修复歌词不同步`。

## 许可

[MIT](LICENSE)
