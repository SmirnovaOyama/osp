# Oyama Osp

本站是一个操作系统课程的学习网站。它收录了 162 道单选题，每道题都附有完整的解析；它还提供课文、可以亲手操作的实验，以及需要读者自己撰写和计算的习题。

## 运行

    npm install
    npm run dev      开发
    npm run check    核对题目、课文和记录的导出导入
    npm run build    类型检查、核对、打包

打包命令只生成一个文件 `dist/index.html`，浏览器可以直接打开它，不需要服务器。浏览器在本机保存做题记录和学习进度；读者可以在「设置 → 数据」中用文件或二维码把它们转移到另一台设备。导入操作只增加记录，不覆盖已有的记录。

## 目录

- `src/data`：题目和解析，每章一个文件，格式见 `types.ts`
- `src/learn/ch1` 到 `ch12`：课文（`lessons.ts`）、实验（`labs.ts` 和 `labs/`，其中 `*.guide.ts` 是每一关的引导，`*.key.ts` 是答案与解析）、习题（`exercises.ts`）、快速分类（`rush.ts`），格式见 `src/learn/types.ts`
- `src/learn/kit`：实验所用的组件，包括代码编辑区、积木、接线板、指令卡片、命令行、甘特图、内存图、关系图、步进播放器和滑杆
- `src/learn/lang`：实验所用的小型语言。它解析并执行读者编写的代码，也能逐一尝试多个进程的执行次序；`pieces.ts` 使代码与积木相互转换，`phrases.ts` 规定积木上的文字，`unix.ts` 模拟命令行和文件系统
- `src/learn/blocks`：课文中的题目和练习
- `src/pages`：开始、总览、答题、学习、列表、搜索、设置和导入等页面
- `src/lib/records.ts`：记录的格式、合并与文件读写；`pack.ts` 把记录压缩成二维码，`qr.ts` 从图像中识别二维码
- `src/lib/sound.ts`：实验的音效，全部由程序合成，不使用音频文件
- `src/components/Rich.tsx`：题目中的表格、甘特图、磁头路线、页框表、地址结构
- `src/motion`：动效
- `src/styles`：设计系统（`oyama-tokens.css`、`app.css`、`motion.css`）和本站自己的样式（`quiz.css`、`learn.css`）
- `scripts/check.ts`：核对答案，并重算 39 道计算题
- `scripts/learn.ts`：核对课文、实验、引导和习题，并运行每一章的 `check.ts`
- `scripts/carry.ts`：核对记录在导出和导入之后保持完整，并识别倾斜、模糊的二维码图像
